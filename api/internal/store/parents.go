package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/identity"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// The kit's local issuer, and the roles.yaml names the store writes.
const (
	providerLocal = identity.LocalIssuer
	RoleParent    = "parent"
	RoleAdmin     = "admin"
	resourceKid   = "kid"
)

// A parent is a kit user with a profiles row; the kit's users hold the username, disabled and created_at.
const parentSelect = `SELECT u.id, u.username, p.display_name, u.disabled, p.unit_weight, p.unit_length, p.unit_volume, p.unit_temp, u.created_at, i.secret_hash,
	EXISTS (SELECT 1 FROM identities o WHERE o.user_id = u.id AND o.issuer <> '` + providerLocal + `')
	FROM users u JOIN profiles p ON p.user_id = u.id LEFT JOIN identities i ON i.user_id = u.id AND i.issuer = '` + providerLocal + `' `

type rowScanner interface{ Scan(dest ...any) error }

// scanParent leaves PasswordChangedAt nil: the kit keeps no password change time (plan 6 OQ-8).
func scanParent(row rowScanner) (model.Parent, string, error) {
	var (
		p       model.Parent
		hash    sql.NullString
		created int64
	)
	err := row.Scan(&p.ID, &p.Username, &p.DisplayName, &p.Disabled,
		&p.Units.Weight, &p.Units.Length, &p.Units.Volume, &p.Units.Temp, &created, &hash, &p.SSOLinked)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Parent{}, "", ErrNotFound
	}
	if err != nil {
		return model.Parent{}, "", err
	}
	p.CreatedAt = time.Unix(created, 0).UTC()
	p.HasPassword = hash.String != ""
	return p, hash.String, nil
}

// ParentByUsername returns the parent and its local password hash, empty when no password is set.
func (s *Store) ParentByUsername(ctx context.Context, username string) (model.Parent, string, error) {
	return scanParent(s.r.QueryRowContext(ctx, parentSelect+`WHERE u.username = ?`, username))
}

func (s *Store) ParentByID(ctx context.Context, id string) (model.Parent, error) {
	p, _, err := scanParent(s.r.QueryRowContext(ctx, parentSelect+`WHERE u.id = ?`, id))
	return p, err
}

// CreateParent returns ErrConflict when any user holds the username; the caller passes it normalised. The kit user
// holds the parent role by assignment until an SSO identity is linked (plan 6 OQ-7).
func (s *Store) CreateParent(ctx context.Context, username, displayName string, now time.Time) (model.Parent, error) {
	var id string
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		var err error
		if id, err = createUser(ctx, tx, username, RoleParent, now); err != nil {
			return err
		}
		return setProfileName(ctx, tx, id, displayName, now)
	})
	if err != nil {
		return model.Parent{}, err
	}
	return s.ParentByID(ctx, id)
}

// CreateParentInvited adds, in one transaction, a parent as CreateParent does, roles.yaml's rules for the parent role
// applied first, and their invite, stored by inviteHash; ErrConflict when any user holds the username.
func (s *Store) CreateParentInvited(ctx context.Context, username, displayName string, inviteHash []byte, inviteExpires, now time.Time) (model.Parent, error) {
	if err := s.roles.CheckRoles([]string{RoleParent}); err != nil {
		return model.Parent{}, err
	}
	var id string
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		var err error
		if id, err = createUser(ctx, tx, username, RoleParent, now); err != nil {
			return err
		}
		if err = setProfileName(ctx, tx, id, displayName, now); err != nil {
			return err
		}
		return issueToken(ctx, tx, model.TokenInvite, id, inviteHash, inviteExpires)
	})
	if err != nil {
		return model.Parent{}, err
	}
	return s.ParentByID(ctx, id)
}

// CreateProfileTx makes userID a parent, inside tx, with a profile of displayName at now; a profile already there is kept.
func CreateProfileTx(ctx context.Context, tx *sql.Tx, userID, displayName string, now time.Time) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO profiles(user_id, display_name, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(user_id) DO NOTHING`, userID, displayName, now.Unix())
	return err
}

// setProfileName gives the new parent userID a profile of displayName at now, over the one the user-created hook made.
func setProfileName(ctx context.Context, tx *sql.Tx, userID, displayName string, now time.Time) error {
	_, err := tx.ExecContext(ctx, `INSERT INTO profiles(user_id, display_name, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(user_id) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at`,
		userID, displayName, now.Unix())
	return err
}

// createUser adds the kit user with role through the kit, its created_at and updated_at at now; ErrConflict when the
// username is taken.
func createUser(ctx context.Context, tx *sql.Tx, username, role string, now time.Time) (string, error) {
	id, err := identity.CreateUserTx(ctx, tx, username, role)
	if errors.Is(err, identity.ErrUsernameTaken) {
		return "", ErrConflict
	}
	if err != nil {
		return "", err
	}
	_, err = tx.ExecContext(ctx, `UPDATE users SET created_at = ?, updated_at = ? WHERE id = ?`, now.Unix(), now.Unix(), id)
	return id, err
}

// ListParents returns every parent, by username; never nil.
func (s *Store) ListParents(ctx context.Context) ([]model.Parent, error) {
	rows, err := s.r.QueryContext(ctx, parentSelect+`ORDER BY u.username`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Parent{}
	for rows.Next() {
		p, _, err := scanParent(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

// LocalSecret returns the parent's local password hash; ErrNotFound when none is set.
func (s *Store) LocalSecret(ctx context.Context, parentID string) (string, error) {
	var hash sql.NullString
	err := s.r.QueryRowContext(ctx, `SELECT secret_hash FROM identities WHERE user_id = ? AND issuer = ?`, parentID, providerLocal).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && hash.String == "") {
		return "", ErrNotFound
	}
	return hash.String, err
}

// UpdateParentProfile replaces the display name and units; the caller validates them.
func (s *Store) UpdateParentProfile(ctx context.Context, id, displayName string, u model.Units, now time.Time) error {
	res, err := s.w.ExecContext(ctx,
		`UPDATE profiles SET display_name = ?, unit_weight = ?, unit_length = ?, unit_volume = ?, unit_temp = ?, updated_at = ? WHERE user_id = ?`,
		displayName, u.Weight, u.Length, u.Volume, u.Temp, now.Unix(), id)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrNotFound
	}
	return nil
}

// SetPassword upserts the parent's local identity and deletes their sessions except keepSessionID ("" keeps none).
func (s *Store) SetPassword(ctx context.Context, parentID, secretHash, keepSessionID string, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if err := isParent(ctx, tx, parentID); err != nil {
			return err
		}
		return setLocalSecret(ctx, tx, parentID, secretHash, keepSessionID, now)
	})
}

// IsParentTx is ErrNotFound, inside tx, unless userID has a profile.
func IsParentTx(ctx context.Context, tx *sql.Tx, userID string) error {
	return isParent(ctx, tx, userID)
}

// isParent is ErrNotFound unless userID has a profile.
func isParent(ctx context.Context, tx *sql.Tx, userID string) error {
	err := tx.QueryRowContext(ctx, `SELECT 1 FROM profiles WHERE user_id = ?`, userID).Scan(new(int))
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

// setLocalSecret upserts the user's kit local identity (its subject is the user id), records the change at now and ends
// the user's access tokens and sessions except keepSessionID, as the kit's own password change does.
func setLocalSecret(ctx context.Context, tx *sql.Tx, userID, secretHash, keepSessionID string, now time.Time) error {
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO identities(user_id, issuer, subject, secret_hash) VALUES (?, ?, ?, ?)
		 ON CONFLICT(issuer, subject) DO UPDATE SET secret_hash = excluded.secret_hash`,
		userID, providerLocal, userID, secretHash); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE users SET updated_at = ? WHERE id = ?`, now.Unix(), userID); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM access_tokens WHERE user_id = ?`, userID); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ? AND id <> ?`, userID, keepSessionID)
	return err
}

// SetParentDisabled flips the flag; disabling also deletes the parent's sessions, push devices and ntfy topic, and
// is ErrLastGuardian when it would leave any kid without an active guardian.
func (s *Store) SetParentDisabled(ctx context.Context, id string, disabled bool, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if err := isParent(ctx, tx, id); err != nil {
			return err
		}
		if disabled {
			if err := RefuseLastGuardianTx(ctx, tx, s.roles, id, now); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx, `UPDATE users SET disabled = ?, updated_at = ? WHERE id = ?`, disabled, now.Unix(), id); err != nil {
			return err
		}
		if !disabled {
			return nil
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM access_tokens WHERE user_id = ?`, id); err != nil {
			return err
		}
		return EndParentAccessTx(ctx, tx, id)
	})
}

// EndParentAccessTx deletes, inside tx, what a person keeps only while they are a parent: their sessions, push devices
// and ntfy topic. Their grants stay (spec decision 16).
func EndParentAccessTx(ctx context.Context, tx *sql.Tx, userID string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM sessions WHERE user_id = ?`, userID); err != nil {
		return err
	}
	return deleteChannels(ctx, tx, userID)
}

// inTx runs f in one write transaction and commits only when f returns nil.
func (s *Store) inTx(ctx context.Context, f func(*sql.Tx) error) error {
	tx, err := s.w.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := f(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// inReadTx runs f on one snapshot of the read pool, so reads that belong together never straddle a write.
func (s *Store) inReadTx(ctx context.Context, f func(q querier) error) error {
	tx, err := s.r.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	return f(tx)
}
