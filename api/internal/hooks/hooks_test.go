package hooks_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/identity"
	"github.com/davcs86/homelab-tenant-kit/go/useradmin"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/hooks"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

const issuer = "https://issuer.example"

var ctx = context.Background()

// fixture is a store with the kit's user operations and user creation wired to happybabytracker's hooks, as serve
// wires them.
type fixture struct {
	t     *testing.T
	s     *store.Store
	admin *useradmin.Admin
	now   time.Time
}

func newFixture(t *testing.T) *fixture {
	t.Helper()
	s, err := store.OpenMemory()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { s.Close() })
	admin := useradmin.New(s.DB(), s.Roles(), slog.New(slog.NewTextHandler(io.Discard, nil)),
		useradmin.WithRoleLossHook(hooks.RoleLoss), useradmin.WithPreChangeHook(hooks.PreChange))
	identity.SetUserCreatedHook(hooks.UserCreated)
	t.Cleanup(func() { identity.SetUserCreatedHook(nil) })
	// The hooks read acl.ActiveHolders at the wall clock: a directory user counts for 24 hours after a sign-in.
	return &fixture{t: t, s: s, admin: admin, now: time.Now().UTC().Truncate(time.Second)}
}

func (f *fixture) parent(username string) model.Parent {
	f.t.Helper()
	p, err := f.s.CreateParent(ctx, username, "Name "+username, f.now)
	if err != nil {
		f.t.Fatal(err)
	}
	return p
}

func (f *fixture) kid(creator string) model.Kid {
	f.t.Helper()
	k, err := f.s.CreateKid(ctx, model.Kid{Name: "Kid", BirthDate: "2026-01-02", Sex: "female", TimeZone: "Europe/Madrid",
		GrowthSource: "who", ReminderOverdueMinutes: constants.DefaultReminderOverdueMinutes,
		TummyGoalMinutes: constants.DefaultTummyGoalMinutes}, creator, f.now)
	if err != nil {
		f.t.Fatal(err)
	}
	return k
}

// channels gives the parent a session, a push device opted in for kidID and an ntfy topic opted in for it.
func (f *fixture) channels(p model.Parent, kidID string) {
	f.t.Helper()
	_, hash, err := auth.NewToken()
	if err == nil {
		_, err = f.s.CreateSession(ctx, "parent", p.ID, hash, f.now, f.now.Add(time.Hour), "")
	}
	var d model.PushDevice
	if err == nil {
		d, _, err = f.s.UpsertDevice(ctx, p.ID, "https://push.example/"+p.Username, "k", "a", "Phone", f.now)
	}
	if err == nil {
		err = f.s.SetPushOptin(ctx, kidID, p.ID, d.ID)
	}
	if err == nil {
		_, _, err = f.s.SetNtfyTopic(ctx, p.ID, "hbt-test", false, f.now)
	}
	if err == nil {
		err = f.s.SetNtfyOptin(ctx, kidID, p.ID)
	}
	if err != nil {
		f.t.Fatal(err)
	}
}

// count is the number of userID's rows in table, read on the writer.
func (f *fixture) count(table, column, userID string) int {
	f.t.Helper()
	var n int
	if err := f.s.DB().Writer().QueryRow(`SELECT COUNT(*) FROM `+table+` WHERE `+column+` = ?`, userID).Scan(&n); err != nil {
		f.t.Fatal(err)
	}
	return n
}

func (f *fixture) role(kidID, userID string) model.Role {
	f.t.Helper()
	r, err := f.s.RoleFor(ctx, kidID, userID)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		f.t.Fatal(err)
	}
	return r
}

func (f *fixture) disabled(userID string) bool {
	f.t.Helper()
	var d bool
	if err := f.s.DB().Writer().QueryRow(`SELECT disabled FROM users WHERE id = ?`, userID).Scan(&d); err != nil {
		f.t.Fatal(err)
	}
	return d
}

// TestAdminDisableOfTheLastGuardianIsRefused: the admin's disable of a kid's only active guardian is refused inside
// the disable's transaction, changing nothing; with a second guardian it goes through.
func TestAdminDisableOfTheLastGuardianIsRefused(t *testing.T) {
	f := newFixture(t)
	ana, bo := f.parent("ana"), f.parent("bo")
	k := f.kid(ana.ID)
	f.channels(ana, k.ID)
	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleCaregiver, f.now); err != nil {
		t.Fatal(err)
	}

	if err := f.admin.SetDisabled(ctx, useradmin.HostOperator, ana.ID, true); !errors.Is(err, store.ErrLastGuardian) {
		t.Fatalf("disable of the last guardian: %v, want store.ErrLastGuardian", err)
	}
	if f.disabled(ana.ID) || f.role(k.ID, ana.ID) != model.RoleGuardian {
		t.Fatal("the refused disable changed the guardian")
	}
	for _, c := range [][2]string{{"sessions", "user_id"}, {"push_subscriptions", "parent_id"}, {"ntfy_topics", "parent_id"}} {
		if n := f.count(c[0], c[1], ana.ID); n != 1 {
			t.Errorf("after the refused disable: %s = %d, want 1", c[0], n)
		}
	}

	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleGuardian, f.now); err != nil {
		t.Fatal(err)
	}
	if err := f.admin.SetDisabled(ctx, useradmin.HostOperator, ana.ID, true); err != nil {
		t.Fatalf("disable with a second guardian: %v", err)
	}
	if !f.disabled(ana.ID) || f.disabled(bo.ID) {
		t.Error("the disable reached the wrong parent")
	}
}

// TestDisabledThenEnabledParentKeepsTheirKids: a disable ends the parent's sessions, push devices and ntfy topic and
// keeps their grants (decision 16), so an enable gives them their kids back.
func TestDisabledThenEnabledParentKeepsTheirKids(t *testing.T) {
	f := newFixture(t)
	ana, bo := f.parent("ana"), f.parent("bo")
	k := f.kid(bo.ID)
	if err := f.s.SetAccess(ctx, k.ID, bo.ID, "ana", model.RoleGuardian, f.now); err != nil {
		t.Fatal(err)
	}
	f.channels(ana, k.ID)

	if err := f.admin.SetDisabled(ctx, useradmin.HostOperator, ana.ID, true); err != nil {
		t.Fatal(err)
	}
	for _, c := range [][2]string{{"sessions", "user_id"}, {"push_subscriptions", "parent_id"}, {"ntfy_topics", "parent_id"},
		{"ntfy_kid_optins", "parent_id"}} {
		if n := f.count(c[0], c[1], ana.ID); n != 0 {
			t.Errorf("after the disable: %s = %d, want 0", c[0], n)
		}
	}
	if r := f.role(k.ID, ana.ID); r != model.RoleGuardian {
		t.Fatalf("grant after the disable = %q, want guardian", r)
	}

	if err := f.admin.SetDisabled(ctx, useradmin.HostOperator, ana.ID, false); err != nil {
		t.Fatal(err)
	}
	kids, err := f.s.KidsFor(ctx, ana.ID)
	if err != nil || len(kids) != 1 || kids[0].ID != k.ID || kids[0].Role != model.RoleGuardian {
		t.Fatalf("kids after the enable = %+v, %v; want the kid as guardian", kids, err)
	}
	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleCaregiver, f.now); err != nil {
		t.Errorf("the re-enabled guardian acts as one: %v", err)
	}
}

// TestAdminLastIdentityUnlinkOfTheLastGuardianIsRefused: unlinking a guardian's last SSO identity takes their parent
// role (the kit clears their roles), so for a kid's only active guardian it is refused and changes nothing (§4.3.16).
func TestAdminLastIdentityUnlinkOfTheLastGuardianIsRefused(t *testing.T) {
	f := newFixture(t)
	ana, bo := f.parent("ana"), f.parent("bo")
	k := f.kid(ana.ID)
	if err := f.s.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: ana.ID}, issuer, "sub-ana", f.now); err != nil {
		t.Fatal(err)
	}
	f.channels(ana, k.ID)

	if err := f.admin.Unlink(ctx, useradmin.HostOperator, ana.ID, issuer); !errors.Is(err, store.ErrLastGuardian) {
		t.Fatalf("unlink of the last guardian: %v, want store.ErrLastGuardian", err)
	}
	if n := f.count("identities", "user_id", ana.ID); n != 1 {
		t.Errorf("identities after the refused unlink = %d, want 1", n)
	}
	if n := f.count("sessions", "user_id", ana.ID); n != 1 {
		t.Errorf("sessions after the refused unlink = %d, want 1", n)
	}

	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleGuardian, f.now); err != nil {
		t.Fatal(err)
	}
	if err := f.admin.Unlink(ctx, useradmin.HostOperator, ana.ID, issuer); err != nil {
		t.Fatalf("unlink with a second guardian: %v", err)
	}
	for _, c := range [][2]string{{"identities", "user_id"}, {"push_subscriptions", "parent_id"}, {"ntfy_topics", "parent_id"}} {
		if n := f.count(c[0], c[1], ana.ID); n != 0 {
			t.Errorf("after the unlink: %s = %d, want 0", c[0], n)
		}
	}
	if r := f.role(k.ID, ana.ID); r != model.RoleGuardian {
		t.Errorf("grant after the unlink = %q, want it kept", r)
	}
	if r := f.role(k.ID, bo.ID); r != model.RoleGuardian {
		t.Errorf("the other guardian's grant = %q", r)
	}
}

// TestAdminRoleIsRefusedToAGrantHolder: the admin never sees a kid, so the admin role is refused to anyone holding a
// grant; a person without one may receive it.
func TestAdminRoleIsRefusedToAGrantHolder(t *testing.T) {
	f := newFixture(t)
	ana := f.parent("ana")
	f.kid(ana.ID)
	if err := f.admin.AssignRole(ctx, useradmin.HostOperator, ana.ID, store.RoleAdmin); !errors.Is(err, hooks.ErrAdminHoldsGrants) {
		t.Fatalf("admin for a guardian: %v, want hooks.ErrAdminHoldsGrants", err)
	}
	if n := f.count("assignments", "user_id", ana.ID); n != 1 {
		t.Errorf("assignments after the refusal = %d, want only parent", n)
	}
	id, err := f.admin.CreateUser(ctx, useradmin.HostOperator, "operator", "operator password 0123")
	if err != nil {
		t.Fatal(err)
	}
	if err := f.admin.AssignRole(ctx, useradmin.HostOperator, id, store.RoleAdmin); err != nil {
		t.Errorf("admin for a person without a grant: %v", err)
	}
}

// TestUngrantOfTheLastGuardianIsRefused: the admin CLI's ungrant of a kid's only active guardian grant is refused and
// changes nothing; with a second guardian it goes through.
func TestUngrantOfTheLastGuardianIsRefused(t *testing.T) {
	f := newFixture(t)
	ana, bo := f.parent("ana"), f.parent("bo")
	k := f.kid(ana.ID)
	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleCaregiver, f.now); err != nil {
		t.Fatal(err)
	}
	ungrant := func() error {
		return f.admin.Ungrant(ctx, useradmin.HostOperator, ana.ID, "kid", k.ID, string(model.RoleGuardian))
	}
	if err := ungrant(); !errors.Is(err, store.ErrLastGuardian) {
		t.Fatalf("ungrant of the last guardian: %v, want store.ErrLastGuardian", err)
	}
	if r := f.role(k.ID, ana.ID); r != model.RoleGuardian {
		t.Fatalf("grant after the refused ungrant = %q, want guardian", r)
	}
	if err := f.admin.Ungrant(ctx, useradmin.HostOperator, bo.ID, "kid", k.ID, string(model.RoleCaregiver)); err != nil {
		t.Errorf("ungrant of a caregiver: %v", err)
	}

	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleGuardian, f.now); err != nil {
		t.Fatal(err)
	}
	if err := ungrant(); err != nil {
		t.Fatalf("ungrant with a second guardian: %v", err)
	}
	if r := f.role(k.ID, ana.ID); r != "" {
		t.Errorf("grant after the ungrant = %q, want none", r)
	}
}

// TestParentRevokeOfTheLastGuardianIsRefused: revoking parent takes a guardian's holder role, so for a kid's only
// active guardian it is refused and changes nothing; with a second guardian it goes through.
func TestParentRevokeOfTheLastGuardianIsRefused(t *testing.T) {
	f := newFixture(t)
	ana, bo := f.parent("ana"), f.parent("bo")
	k := f.kid(ana.ID)
	revoke := func() error { return f.admin.RevokeRole(ctx, useradmin.HostOperator, ana.ID, store.RoleParent) }
	if err := revoke(); !errors.Is(err, store.ErrLastGuardian) {
		t.Fatalf("parent revoke of the last guardian: %v, want store.ErrLastGuardian", err)
	}
	if n := f.count("assignments", "user_id", ana.ID); n != 1 {
		t.Fatalf("assignments after the refused revoke = %d, want 1", n)
	}

	if err := f.s.SetAccess(ctx, k.ID, ana.ID, "bo", model.RoleGuardian, f.now); err != nil {
		t.Fatal(err)
	}
	if err := revoke(); err != nil {
		t.Fatalf("parent revoke with a second guardian: %v", err)
	}
	if n := f.count("assignments", "user_id", ana.ID); n != 0 {
		t.Errorf("assignments after the revoke = %d, want 0", n)
	}
	if r := f.role(k.ID, bo.ID); r != model.RoleGuardian {
		t.Errorf("the other guardian's grant = %q", r)
	}
}
