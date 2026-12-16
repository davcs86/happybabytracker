package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// IssueToken stores the hash of a one-time token, replacing the parent's unused tokens of that kind.
func (s *Store) IssueToken(ctx context.Context, kind, parentID string, hash []byte, expires time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error { return issueToken(ctx, tx, kind, parentID, hash, expires) })
}

func issueToken(ctx context.Context, tx *sql.Tx, kind, parentID string, hash []byte, expires time.Time) error {
	if _, err := tx.ExecContext(ctx,
		`DELETE FROM one_time_tokens WHERE parent_id = ? AND kind = ? AND used_at IS NULL`, parentID, kind); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx,
		`INSERT INTO one_time_tokens(token_hash, kind, parent_id, expires_at) VALUES (?, ?, ?, ?)`,
		hash, kind, parentID, expires.Unix())
	return err
}

// PendingLinks maps each parent to the unused token that expires last.
func (s *Store) PendingLinks(ctx context.Context) (map[string]model.PendingLink, error) {
	rows, err := s.r.QueryContext(ctx, `SELECT parent_id, kind, expires_at FROM one_time_tokens WHERE used_at IS NULL ORDER BY expires_at`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]model.PendingLink{}
	for rows.Next() {
		var (
			id      string
			link    model.PendingLink
			expires int64
		)
		if err := rows.Scan(&id, &link.Kind, &expires); err != nil {
			return nil, err
		}
		link.ExpiresAt = time.Unix(expires, 0).UTC()
		out[id] = link
	}
	return out, rows.Err()
}

// PeekToken returns ErrNotFound for an unknown, used or expired token and for a disabled parent.
func (s *Store) PeekToken(ctx context.Context, hash []byte, now time.Time) (kind, username string, err error) {
	err = s.r.QueryRowContext(ctx,
		`SELECT t.kind, u.username FROM one_time_tokens t JOIN users u ON u.id = t.parent_id
		 WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at > ? AND u.disabled = 0`,
		hash, now.Unix()).Scan(&kind, &username)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", ErrNotFound
	}
	return kind, username, err
}

// RedeemToken spends the token, sets the parent's password and ends all their sessions in one transaction.
// A refusal (ErrNotFound) leaves the token unspent.
func (s *Store) RedeemToken(ctx context.Context, hash []byte, secretHash string, now time.Time) (parentID string, err error) {
	err = s.inTx(ctx, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx,
			`UPDATE one_time_tokens SET used_at = ?
			 WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
			   AND parent_id IN (SELECT id FROM users WHERE disabled = 0)`,
			now.Unix(), hash, now.Unix())
		if err != nil {
			return err
		}
		if n, err := res.RowsAffected(); err != nil {
			return err
		} else if n == 0 {
			return ErrNotFound
		}
		if err := tx.QueryRowContext(ctx, `SELECT parent_id FROM one_time_tokens WHERE token_hash = ?`, hash).Scan(&parentID); err != nil {
			return err
		}
		return setLocalSecret(ctx, tx, parentID, secretHash, "", now)
	})
	if err != nil {
		return "", err
	}
	return parentID, nil
}

// SpendTokenTx marks, inside tx, the unused, unexpired token of an enabled parent spent at now and returns the parent;
// kind "" spends either kind. ErrNotFound for any other token; the spend holds only if the caller commits.
func SpendTokenTx(ctx context.Context, tx *sql.Tx, hash []byte, kind string, now time.Time) (parentID string, err error) {
	err = tx.QueryRowContext(ctx,
		`UPDATE one_time_tokens SET used_at = ?
		 WHERE token_hash = ? AND (? = '' OR kind = ?) AND used_at IS NULL AND expires_at > ?
		   AND parent_id IN (SELECT id FROM users WHERE disabled = 0)
		 RETURNING parent_id`,
		now.Unix(), hash, kind, kind, now.Unix()).Scan(&parentID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return parentID, err
}

// AddLocalIdentityTx gives userID, inside tx, a kit local identity without a password when they hold none, so the
// kit's local.SetPasswordTx can set one: an invited parent has no identity yet.
func AddLocalIdentityTx(ctx context.Context, tx *sql.Tx, userID string) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO identities(user_id, issuer, subject) VALUES (?, ?, ?)
		ON CONFLICT DO NOTHING`, userID, providerLocal, userID)
	return err
}
