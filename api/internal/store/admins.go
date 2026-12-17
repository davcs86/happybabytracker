package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// ErrAdminExists is CreateFirstAdmin when an admin is stored.
var ErrAdminExists = errors.New("store: admin exists")

// holdsAdmin is true for the user u holding the admin role as the kit reads roles (acl.UserRoles): assigned while u
// has no SSO identity, else from the directory.
const holdsAdmin = `(EXISTS (SELECT 1 FROM assignments r WHERE r.user_id = u.id AND r.role = '` + RoleAdmin + `'
		AND NOT EXISTS (SELECT 1 FROM identities x WHERE x.user_id = u.id AND x.issuer <> '` + providerLocal + `'))
	OR EXISTS (SELECT 1 FROM directory_roles r WHERE r.user_id = u.id AND r.role = '` + RoleAdmin + `'
		AND EXISTS (SELECT 1 FROM identities x WHERE x.user_id = u.id AND x.issuer <> '` + providerLocal + `')))`

const adminSelect = `SELECT u.id, u.username, u.created_at, i.secret_hash,
	EXISTS (SELECT 1 FROM identities o WHERE o.user_id = u.id AND o.issuer <> '` + providerLocal + `')
	FROM users u LEFT JOIN identities i ON i.user_id = u.id AND i.issuer = '` + providerLocal + `' WHERE ` + holdsAdmin + ` `

func scanAdmin(row rowScanner) (model.Admin, string, error) {
	var (
		a       model.Admin
		created int64
		hash    sql.NullString
	)
	err := row.Scan(&a.ID, &a.Username, &created, &hash, &a.SSOLinked)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Admin{}, "", ErrNotFound
	}
	if err != nil {
		return model.Admin{}, "", err
	}
	a.CreatedAt = time.Unix(created, 0).UTC()
	a.HasPassword = hash.String != ""
	return a, hash.String, nil
}

func (s *Store) HasAdmin(ctx context.Context) (bool, error) {
	var ok bool
	err := s.r.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM users u WHERE `+holdsAdmin+`)`).Scan(&ok)
	return ok, err
}

// CreateFirstAdmin is ErrAdminExists when an admin is stored and ErrConflict when any user holds the username.
func (s *Store) CreateFirstAdmin(ctx context.Context, username, secretHash string, now time.Time) (model.Admin, error) {
	var id string
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		var exists bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM users u WHERE `+holdsAdmin+`)`).Scan(&exists); err != nil {
			return err
		}
		if exists {
			return ErrAdminExists
		}
		var err error
		if id, err = createUser(ctx, tx, username, RoleAdmin, now); err != nil {
			return err
		}
		return setLocalSecret(ctx, tx, id, secretHash, "", now)
	})
	if err != nil {
		return model.Admin{}, err
	}
	a, _, err := s.AdminByID(ctx, id)
	return a, err
}

// AdminByUsername returns the admin and its local password hash, empty when none is set.
func (s *Store) AdminByUsername(ctx context.Context, username string) (model.Admin, string, error) {
	return scanAdmin(s.r.QueryRowContext(ctx, adminSelect+`AND u.username = ?`, username))
}

// AdminByID returns the admin and its local password hash, empty when none is set.
func (s *Store) AdminByID(ctx context.Context, id string) (model.Admin, string, error) {
	return scanAdmin(s.r.QueryRowContext(ctx, adminSelect+`AND u.id = ?`, id))
}

// SetAdminPassword upserts the admin's local identity and deletes all of its sessions.
func (s *Store) SetAdminPassword(ctx context.Context, username, secretHash string, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		id, err := adminID(ctx, tx, username)
		if err != nil {
			return err
		}
		return setLocalSecret(ctx, tx, id, secretHash, "", now)
	})
}

// UnlinkAdminSSO deletes the admin's non-local identities and all of its sessions.
func (s *Store) UnlinkAdminSSO(ctx context.Context, username string) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		id, err := adminID(ctx, tx, username)
		if err != nil {
			return err
		}
		return unlinkSSO(ctx, tx, id)
	})
}

func adminID(ctx context.Context, tx *sql.Tx, username string) (string, error) {
	var id string
	err := tx.QueryRowContext(ctx, `SELECT u.id FROM users u WHERE u.username = ? AND `+holdsAdmin, username).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return id, err
}
