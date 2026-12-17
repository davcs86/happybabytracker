package hooks_test

import (
	"database/sql"
	"strings"
	"testing"

	"github.com/davcs86/homelab-tenant-kit/go/identity"
	"github.com/davcs86/homelab-tenant-kit/go/useradmin"

	"github.com/davcs86/happybabytracker/api/internal/hooks"
)

// groupPrefix is serve's: a provider group happybabytracker-<role> gives the role.
const groupPrefix = "happybabytracker-"

// profile is userID's display name and whether a profiles row holds it.
func (f *fixture) profile(userID string) (string, bool) {
	f.t.Helper()
	var name string
	err := f.s.DB().Writer().QueryRow(`SELECT display_name FROM profiles WHERE user_id = ?`, userID).Scan(&name)
	if err == sql.ErrNoRows {
		return "", false
	}
	if err != nil {
		f.t.Fatal(err)
	}
	return name, true
}

// TestCreateUserWithTheParentRoleMakesAParent (kit v1.4.2, owner decision "Both"): the user operations' CreateUser, the
// one the admin CLI's create and the CreateUser RPC run, gives a new holder of the parent role a profile, so they are a
// parent from their first sign-in.
func TestCreateUserWithTheParentRoleMakesAParent(t *testing.T) {
	f := newFixture(t)
	id, err := f.admin.CreateUser(ctx, useradmin.HostOperator, "ana", strings.Repeat("p", 16), "parent")
	if err != nil {
		t.Fatal(err)
	}
	if name, ok := f.profile(id); !ok || name != "ana" {
		t.Fatalf("profile %q, %v; want ana's", name, ok)
	}
	if _, err := f.s.ParentByID(ctx, id); err != nil {
		t.Fatalf("the new user is not a parent: %v", err)
	}
}

// TestFirstSignInWithTheParentGroupMakesAParent: a first sign-in through the provider that creates its user from the
// happybabytracker-parent group gives them a profile in the same transaction.
func TestFirstSignInWithTheParentGroupMakesAParent(t *testing.T) {
	f := newFixture(t)
	adm, err := f.admin.Admit(ctx, identity.Result{Issuer: issuer, Subject: "sub-bo", Username: "Bo",
		Groups: []string{groupPrefix + "parent"}}, groupPrefix, identity.ProvisionAccounts, true)
	if err != nil {
		t.Fatal(err)
	}
	if !adm.Created {
		t.Fatal("the first sign-in did not create its user")
	}
	if name, ok := f.profile(adm.ID); !ok || name != "bo" {
		t.Fatalf("profile %q, %v; want bo's", name, ok)
	}
}

// TestAnAdminGetsNoProfile: a user created holding only admin is no parent.
func TestAnAdminGetsNoProfile(t *testing.T) {
	f := newFixture(t)
	id, err := f.admin.CreateUser(ctx, useradmin.HostOperator, "root", strings.Repeat("p", 16), "admin")
	if err != nil {
		t.Fatal(err)
	}
	adm, err := f.admin.Admit(ctx, identity.Result{Issuer: issuer, Subject: "sub-cy", Username: "cy",
		Groups: []string{groupPrefix + "admin"}}, groupPrefix, identity.ProvisionAccounts, true)
	if err != nil {
		t.Fatal(err)
	}
	for _, u := range []string{id, adm.ID} {
		if _, ok := f.profile(u); ok {
			t.Errorf("admin %s has a profile", u)
		}
	}
}

// TestUserCreatedIsIdempotent: a second run for the same user keeps the one profile, and the soak's CreateParent, whose
// creation runs the hook first, keeps the display name it was given.
func TestUserCreatedIsIdempotent(t *testing.T) {
	f := newFixture(t)
	p := f.parent("di")
	if name, ok := f.profile(p.ID); !ok || name != "Name di" || p.DisplayName != "Name di" {
		t.Fatalf("CreateParent's profile %q, %v (%q); want Name di", name, ok, p.DisplayName)
	}
	tx, err := f.s.DB().Writer().BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if err := hooks.UserCreated(ctx, tx, identity.CreatedUser{ID: p.ID, Username: "di", Roles: []string{"parent"}}); err != nil {
		t.Fatalf("a second run: %v", err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if name, _ := f.profile(p.ID); name != "Name di" || f.count("profiles", "user_id", p.ID) != 1 {
		t.Fatalf("after a second run: %q, %d rows; want Name di, 1", name, f.count("profiles", "user_id", p.ID))
	}
}
