package hooks

import (
	"context"
	"database/sql"
	"errors"
	"sync"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// ErrAdminHoldsGrants refuses the admin role to a person holding a grant on a kid: the admin never sees a kid.
var ErrAdminHoldsGrants = errors.New("hooks: the person holds a grant on a kid; the admin holds none")

// roles is roles.yaml's role set, which acl.ActiveHolders reads holder roles and conflicts from.
var roles = sync.OnceValues(func() (acl.RoleSet, error) { return acl.LoadRoles(aclfiles.FS, "roles.yaml") })

// PreChange is the pre-change hook (spec 2026-12-09 §6.9, G19): the place for the tenant's own checks on a change to
// a person's access, such as a rule that every resource keeps a holder (acl.ActiveHolders). The kit calls it first,
// inside the change's transaction tx and before writing anything, with what is about to change; it commits tx only when
// the hook and the change succeed. An error aborts the change and rolls back everything, the hook's writes included.
// Write through tx only.
//
// It runs before:
//   - acl.OpDisable: a user is disabled (then the role-loss hook runs, in the same transaction);
//   - acl.OpAssign and acl.OpRevoke: a role is assigned to or revoked from a user (c.Role);
//   - acl.OpGrant and acl.OpUngrant: a grant of c.Role on c.ResourceType's c.ResourceID is given or removed, from the
//     admin CLI's grant and ungrant or the tenant's own calls of the kit's user operations;
//   - acl.OpUnlink: a user's last single sign-on or directory identity is unlinked (then the role-loss hook runs).
//
// happybabytracker refuses, with store.ErrLastGuardian, a disable, last-identity unlink, parent revoke or guardian
// ungrant that leaves a kid without an active guardian, and, with ErrAdminHoldsGrants, admin for a grant holder.
func PreChange(ctx context.Context, tx *sql.Tx, c acl.Change) error {
	switch {
	case c.Op == acl.OpDisable, c.Op == acl.OpUnlink, c.Op == acl.OpRevoke && c.Role == store.RoleParent:
		rs, err := roles()
		if err != nil {
			return err
		}
		return store.RefuseLastGuardianTx(ctx, tx, rs, c.UserID, time.Now())
	case c.Op == acl.OpUngrant && c.ResourceType == "kid" && c.Role == string(model.RoleGuardian):
		rs, err := roles()
		if err != nil {
			return err
		}
		return store.RefuseLastGuardianOfTx(ctx, tx, rs, c.ResourceID, c.UserID, time.Now())
	case c.Op == acl.OpAssign && c.Role == store.RoleAdmin:
		holds, err := store.HoldsGrantTx(ctx, tx, c.UserID)
		if err != nil {
			return err
		}
		if holds {
			return ErrAdminHoldsGrants
		}
	}
	return nil
}
