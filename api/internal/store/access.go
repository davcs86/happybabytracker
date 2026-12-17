package store

import (
	"context"
	"database/sql"
	"errors"
	"slices"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// RoleFor returns ErrNotFound alike for an unknown kid and for a kid the parent holds no grant on.
func (s *Store) RoleFor(ctx context.Context, kidID, parentID string) (model.Role, error) {
	var role model.Role
	err := s.r.QueryRowContext(ctx, `SELECT role FROM grants WHERE resource_type = ? AND resource_id = ? AND user_id = ?`,
		resourceKid, kidID, parentID).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return role, err
}

// AccessList returns the kid's grants, guardians first, then by username; never nil.
func (s *Store) AccessList(ctx context.Context, kidID string) ([]model.Grant, error) {
	rows, err := s.r.QueryContext(ctx,
		`SELECT u.id, u.username, p.display_name, a.role, u.disabled FROM grants a
		 JOIN users u ON u.id = a.user_id JOIN profiles p ON p.user_id = a.user_id
		 WHERE a.resource_type = ? AND a.resource_id = ? ORDER BY CASE a.role WHEN ? THEN 0 ELSE 1 END, u.username`,
		resourceKid, kidID, model.RoleGuardian)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.Grant{}
	for rows.Next() {
		var g model.Grant
		if err := rows.Scan(&g.ParentID, &g.Username, &g.DisplayName, &g.Role, &g.Disabled); err != nil {
			return nil, err
		}
		out = append(out, g)
	}
	return out, rows.Err()
}

// SetAccess grants or changes a role. actorID must be a guardian (ErrNotFound without a grant, ErrForbidden as
// a caregiver); ErrParentNotFound for an unknown, disabled or non-parent target; ErrLastGuardian on a downgrade.
func (s *Store) SetAccess(ctx context.Context, kidID, actorID, username string, role model.Role, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if err := actorIsGuardian(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		var parentID string
		err := tx.QueryRowContext(ctx, `SELECT id FROM users WHERE username = ? AND disabled = 0`, username).Scan(&parentID)
		if errors.Is(err, sql.ErrNoRows) {
			return ErrParentNotFound
		}
		if err != nil {
			return err
		}
		held, err := grantedRole(ctx, tx, kidID, parentID)
		if err != nil && !errors.Is(err, ErrNotFound) {
			return err
		}
		if held == role {
			return keepsActiveGuardian(ctx, tx, s.roles, kidID, now)
		}
		if held != "" {
			if err := acl.UngrantTx(ctx, tx, parentID, resourceKid, kidID, string(held)); err != nil {
				return err
			}
		}
		// The kit refuses a target holding no parent role, the admin among them, as it refuses an unknown one.
		err = acl.GrantTx(ctx, tx, s.roles, parentID, resourceKid, kidID, string(role))
		if errors.Is(err, acl.ErrNoTarget) {
			return ErrParentNotFound
		}
		if err != nil {
			return err
		}
		return keepsActiveGuardian(ctx, tx, s.roles, kidID, now)
	})
}

// RemoveAccess needs an active grant for actorID (ErrNotFound) and, to remove someone else, the
// guardian role (ErrForbidden); a target without a grant is ErrNotFound. The target's push and ntfy opt-ins for the kid go too.
func (s *Store) RemoveAccess(ctx context.Context, kidID, actorID, parentID string, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		role, err := actorRole(ctx, tx, kidID, actorID)
		if err != nil {
			return err
		}
		if actorID != parentID && role != model.RoleGuardian {
			return ErrForbidden
		}
		held, err := grantedRole(ctx, tx, kidID, parentID)
		if err != nil {
			return err
		}
		if err := acl.UngrantTx(ctx, tx, parentID, resourceKid, kidID, string(held)); err != nil {
			return err
		}
		if err := deletePushOptins(ctx, tx, kidID, parentID); err != nil {
			return err
		}
		if err := deleteNtfyOptin(ctx, tx, kidID, parentID); err != nil {
			return err
		}
		return keepsActiveGuardian(ctx, tx, s.roles, kidID, now)
	})
}

// grantedRole is userID's role on kidID read through tx, whether or not the user is enabled; ErrNotFound without one.
func grantedRole(ctx context.Context, tx *sql.Tx, kidID, userID string) (model.Role, error) {
	var role model.Role
	err := tx.QueryRowContext(ctx, `SELECT role FROM grants WHERE resource_type = ? AND resource_id = ? AND user_id = ?`,
		resourceKid, kidID, userID).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return role, err
}

// actorRole re-asserts on tx what the middleware checked on the read pool, which may be stale by now.
// A disabled actor keeps the grant row but counts as having none: ErrNotFound.
func actorRole(ctx context.Context, tx *sql.Tx, kidID, actorID string) (model.Role, error) {
	var role model.Role
	err := tx.QueryRowContext(ctx,
		`SELECT a.role FROM grants a JOIN users u ON u.id = a.user_id
		 WHERE a.resource_type = ? AND a.resource_id = ? AND a.user_id = ? AND u.disabled = 0`, resourceKid, kidID, actorID).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return role, err
}

func actorIsGuardian(ctx context.Context, tx *sql.Tx, kidID, actorID string) error {
	role, err := actorRole(ctx, tx, kidID, actorID)
	if err != nil {
		return err
	}
	if role != model.RoleGuardian {
		return ErrForbidden
	}
	return nil
}

// keepsActiveGuardian must read through tx: a count on the read pool would let two writers both pass.
func keepsActiveGuardian(ctx context.Context, tx *sql.Tx, roles acl.RoleSet, kidID string, now time.Time) error {
	holders, err := acl.ActiveHolders(ctx, tx, roles, resourceKid, kidID, string(model.RoleGuardian), now)
	if err != nil {
		return err
	}
	if len(holders) == 0 {
		return ErrLastGuardian
	}
	return nil
}

// RefuseLastGuardianTx is ErrLastGuardian, read through tx, when some kid userID is a guardian of has no active
// guardian but userID (acl.ActiveHolders at now): the check before a change that ends userID's parent role.
func RefuseLastGuardianTx(ctx context.Context, tx *sql.Tx, roles acl.RoleSet, userID string, now time.Time) error {
	rows, err := tx.QueryContext(ctx, `SELECT resource_id FROM grants WHERE user_id = ? AND resource_type = ? AND role = ?`,
		userID, resourceKid, model.RoleGuardian)
	if err != nil {
		return err
	}
	var kids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		kids = append(kids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	for _, kid := range kids {
		if err := RefuseLastGuardianOfTx(ctx, tx, roles, kid, userID, now); err != nil {
			return err
		}
	}
	return nil
}

// RefuseLastGuardianOfTx is ErrLastGuardian, read through tx, when kidID has no active guardian but userID: the check
// before removing userID's guardian grant on it.
func RefuseLastGuardianOfTx(ctx context.Context, tx *sql.Tx, roles acl.RoleSet, kidID, userID string, now time.Time) error {
	holders, err := acl.ActiveHolders(ctx, tx, roles, resourceKid, kidID, string(model.RoleGuardian), now)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(holders, func(h string) bool { return h != userID }) {
		return ErrLastGuardian
	}
	return nil
}

// HoldsGrantTx reports, read through tx, whether userID holds any grant on a kid.
func HoldsGrantTx(ctx context.Context, tx *sql.Tx, userID string) (bool, error) {
	var holds bool
	err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM grants WHERE user_id = ? AND resource_type = ?)`,
		userID, resourceKid).Scan(&holds)
	return holds, err
}

// KidsWithoutActiveGuardian counts, on one read-only snapshot, the kids no active guardian holds (acl.ActiveHolders at
// now): only a loss in the directory leaves one.
func (s *Store) KidsWithoutActiveGuardian(ctx context.Context, now time.Time) (int, error) {
	tx, err := s.r.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	rows, err := tx.QueryContext(ctx, `SELECT id FROM kids`)
	if err != nil {
		return 0, err
	}
	var kids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return 0, err
		}
		kids = append(kids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, err
	}
	n := 0
	for _, kid := range kids {
		holders, err := acl.ActiveHolders(ctx, tx, s.roles, resourceKid, kid, string(model.RoleGuardian), now)
		if err != nil {
			return 0, err
		}
		if len(holders) == 0 {
			n++
		}
	}
	return n, nil
}
