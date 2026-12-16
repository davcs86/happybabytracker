package hooks

import (
	"context"
	"database/sql"
	"slices"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/identity"

	"github.com/davcs86/happybabytracker/api/internal/store"
)

// UserCreated is the user-created hook (kit v1.4.2): the place for the tenant's own rows that every user needs, such
// as a profile. The kit calls it once for each user it creates, last, inside the creating transaction tx; it commits
// tx only when the hook and the creation succeed. An error fails the creation and rolls back everything, the user
// included. Write through tx only.
//
// It runs when a user is created by:
//   - the admin CLI's create (u.Roles: the --role values) and create-external (no roles: the person's roles come
//     from their groups when they first sign in);
//   - the CreateUser admin RPC (u.Roles: the roles it gives);
//   - identity.CreateUserTx, from the kit or from the tenant's own code (u.Roles: the roles it assigns);
//   - a first sign-in that creates its user under external_accounts: provision (u.Roles: the roles its groups give).
//
// Assigning a role to an existing user, or a sign-in of an existing user, is not a creation and does not call it.
//
// happybabytracker makes a new holder of the parent role a parent (owner decision "Both"): it gives them a profile, its
// display name the username, so the admin CLI, the CreateUser RPC and a first sign-in from the parent group each make a
// parent. A profile already there is kept, so CreateParent's display name stands and a second run changes nothing.
func UserCreated(ctx context.Context, tx *sql.Tx, u identity.CreatedUser) error {
	if !slices.Contains(u.Roles, store.RoleParent) {
		return nil
	}
	return store.CreateProfileTx(ctx, tx, u.ID, u.Username, time.Now())
}
