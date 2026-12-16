package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// OIDCLogin issues the session of the parent or admin holding (iss, sub); a parent session keeps deviceLabel.
// A disabled linked parent's sessions, push devices and ntfy topic are purged and committed before ErrNotLinked.
func (s *Store) OIDCLogin(ctx context.Context, iss, sub string, tokenHash []byte, now, parentExpires, adminExpires time.Time, deviceLabel string) (kind string, expires time.Time, err error) {
	tx, err := s.w.BeginTx(ctx, nil)
	if err != nil {
		return "", time.Time{}, err
	}
	defer tx.Rollback()

	var (
		principalID             string
		disabled, parent, admin bool
	)
	err = tx.QueryRowContext(ctx,
		`SELECT u.id, u.disabled, EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id), `+holdsAdmin+`
		 FROM identities i JOIN users u ON u.id = i.user_id
		 WHERE i.issuer = ? AND i.issuer <> ? AND i.subject = ?`, iss, providerLocal, sub).Scan(&principalID, &disabled, &parent, &admin)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return "", time.Time{}, ErrNotLinked
	case err != nil:
		return "", time.Time{}, err
	case disabled && parent:
		if err := EndParentAccessTx(ctx, tx, principalID); err != nil {
			return "", time.Time{}, err
		}
		if err := tx.Commit(); err != nil {
			return "", time.Time{}, err
		}
		return "", time.Time{}, ErrNotLinked
	case disabled:
		return "", time.Time{}, ErrNotLinked
	case parent:
		kind, expires = "parent", parentExpires
	case admin:
		kind, expires, deviceLabel = "admin", adminExpires, ""
	default:
		return "", time.Time{}, ErrNotLinked
	}
	if err := recordSignIn(ctx, tx, principalID, now); err != nil {
		return "", time.Time{}, err
	}
	if _, err := insertSession(ctx, tx, iss, principalID, tokenHash, now, expires, deviceLabel); err != nil {
		return "", time.Time{}, err
	}
	if err := tx.Commit(); err != nil {
		return "", time.Time{}, err
	}
	return kind, expires, nil
}

// RedeemInviteOIDC spends an invite, links (iss, sub) to its parent, ends their sessions and stores the new one.
// Any refusal rolls back, so the token stays usable.
func (s *Store) RedeemInviteOIDC(ctx context.Context, tokenHash []byte, iss, sub string, sessionHash []byte, now, expires time.Time, deviceLabel string) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx,
			`UPDATE one_time_tokens SET used_at = ?
			 WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?
			   AND parent_id IN (SELECT id FROM users WHERE disabled = 0)`,
			now.Unix(), tokenHash, model.TokenInvite, now.Unix())
		if err := oneRow(res, err); err != nil {
			return err
		}
		var parentID string
		if err := tx.QueryRowContext(ctx, `SELECT parent_id FROM one_time_tokens WHERE token_hash = ?`, tokenHash).Scan(&parentID); err != nil {
			return err
		}
		if err := linkSSO(ctx, tx, parentID, iss, sub, now); err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, parentID); err != nil {
			return err
		}
		_, err = insertSession(ctx, tx, iss, parentID, sessionHash, now, expires, deviceLabel)
		return err
	})
}

// LinkIdentity adds (iss, sub), which the provider proved at now, to the principal, a parent or the admin by p.Kind.
// ErrAlreadyLinked when anyone holds the pair or the principal already has an identity for iss.
func (s *Store) LinkIdentity(ctx context.Context, p model.Principal, iss, sub string, now time.Time) error {
	principalID := p.ParentID
	if p.Kind == "admin" {
		principalID = p.AdminID
	}
	return s.inTx(ctx, func(tx *sql.Tx) error { return linkSSO(ctx, tx, principalID, iss, sub, now) })
}

// linkSSO gives userID the identity (iss, sub) the provider proved at now, a sign-in, and, as their roles now come from the
// directory (acl.UserRoles), records their assigned roles as their directory roles: this API has no directory to read.
func linkSSO(ctx context.Context, tx *sql.Tx, userID, iss, sub string, now time.Time) error {
	taken, err := pairTaken(ctx, tx, iss, sub)
	if err != nil {
		return err
	}
	var hasIssuer bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM identities WHERE user_id = ? AND issuer = ? AND issuer <> ?)`,
		userID, iss, providerLocal).Scan(&hasIssuer); err != nil {
		return err
	}
	if taken || hasIssuer {
		return ErrAlreadyLinked
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO identities(user_id, issuer, subject) VALUES (?, ?, ?)`, userID, iss, sub); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO directory_roles(user_id, role) SELECT user_id, role FROM assignments WHERE user_id = ?
		ON CONFLICT DO NOTHING`, userID); err != nil {
		return err
	}
	return recordSignIn(ctx, tx, userID, now)
}

// pairTaken reports whether any user holds the non-local (iss, sub).
func pairTaken(ctx context.Context, tx *sql.Tx, iss, sub string) (bool, error) {
	var taken bool
	err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM identities WHERE issuer = ? AND issuer <> ? AND subject = ?)`,
		iss, providerLocal, sub).Scan(&taken)
	return taken, err
}

// recordSignIn records a sign-in through the provider at now, which the kit's 24-hour bound on directory roles counts.
func recordSignIn(ctx context.Context, tx *sql.Tx, userID string, now time.Time) error {
	_, err := tx.ExecContext(ctx, `UPDATE users SET signed_in_at = ? WHERE id = ?`, now.Unix(), userID)
	return err
}

// unlinkSSO removes userID's non-local identities, the directory roles they gave, and every session.
func unlinkSSO(ctx context.Context, tx *sql.Tx, userID string) error {
	for _, q := range []string{
		`DELETE FROM identities WHERE user_id = ? AND issuer <> '` + providerLocal + `'`,
		`DELETE FROM directory_roles WHERE user_id = ?`,
		`DELETE FROM sessions WHERE user_id = ?`,
	} {
		if _, err := tx.ExecContext(ctx, q, userID); err != nil {
			return err
		}
	}
	return nil
}

// NonLocalIssuersTx lists, inside tx, the issuers of userID's single sign-on and directory identities.
func NonLocalIssuersTx(ctx context.Context, tx *sql.Tx, userID string) ([]string, error) {
	rows, err := tx.QueryContext(ctx, `SELECT issuer FROM identities WHERE user_id = ? AND issuer <> ? ORDER BY issuer`, userID, providerLocal)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var iss string
		if err := rows.Scan(&iss); err != nil {
			return nil, err
		}
		out = append(out, iss)
	}
	return out, rows.Err()
}

// UnlinkParentSSO removes the parent's non-local identities and ends their sessions, push devices and ntfy topic,
// even when none was linked; ErrNotFound for an unknown parent.
func (s *Store) UnlinkParentSSO(ctx context.Context, parentID string) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if err := isParent(ctx, tx, parentID); err != nil {
			return err
		}
		if err := unlinkSSO(ctx, tx, parentID); err != nil {
			return err
		}
		return deleteChannels(ctx, tx, parentID)
	})
}
