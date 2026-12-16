package service_test

import (
	"context"
	"testing"
	"time"

	"connectrpc.com/connect"

	"github.com/davcs86/happybabytracker/api/internal/model"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

func (e env) kidsWithoutActiveGuardian(t *testing.T, admin string) uint32 {
	t.Helper()
	res, err := e.client.CountKidsWithoutActiveGuardian(context.Background(), as(admin, &apiv1.CountKidsWithoutActiveGuardianRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	return res.Msg.GetCount()
}

// TestCountKidsWithoutActiveGuardian: the admin's disable of a kid's last guardian is refused (TestDisableEndsSessionsAndChannels),
// so the orphaned states are built as LLDAP removal leaves them: a guardian whose single sign-on was last confirmed past
// the 24-hour bound, and a guardian disabled directly in the database.
func TestCountKidsWithoutActiveGuardian(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	if n := e.kidsWithoutActiveGuardian(t, admin); n != 0 {
		t.Fatalf("no kids: count %d, want 0", n)
	}
	ana, _ := e.asParent(t, "ana")
	bob, _ := e.asParent(t, "bob")
	cid, _ := e.asParent(t, "cid")
	e.mustKid(t, ana)
	e.mustKid(t, ana)
	e.mustKid(t, bob)
	shared := e.mustKid(t, cid)
	if err := e.rt.Store.SetAccess(ctx, shared, cid, "ana", model.RoleGuardian, t0); err != nil {
		t.Fatal(err)
	}
	if n := e.kidsWithoutActiveGuardian(t, admin); n != 0 {
		t.Fatalf("every kid guarded: count %d, want 0", n)
	}

	// ana's single sign-on was last confirmed two days before now: her two kids of her own lose their active guardian,
	// the kid she shares with cid keeps cid.
	if err := e.rt.Store.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: ana}, "https://sso.example.test", "sub-ana",
		t0.Add(-48*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if n := e.kidsWithoutActiveGuardian(t, admin); n != 2 {
		t.Fatalf("a guardian past the bound: count %d, want 2", n)
	}

	// bob disabled outside Guarded, as no admin path allows.
	if _, err := e.db.Writer().Exec(`UPDATE users SET disabled = TRUE WHERE id = ?`, bob); err != nil {
		t.Fatal(err)
	}
	if n := e.kidsWithoutActiveGuardian(t, admin); n != 3 {
		t.Fatalf("a disabled guardian too: count %d, want 3", n)
	}
	// Within the bound again, ana counts as active.
	e.clock.set(t0.Add(-47 * time.Hour))
	if n := e.kidsWithoutActiveGuardian(t, admin); n != 1 {
		t.Fatalf("ana within the bound: count %d, want 1", n)
	}
}

func TestCountKidsWithoutActiveGuardianRefusesParents(t *testing.T) {
	e := newEnv(t)
	_, parent := e.asParent(t, "ana")
	_, none := e.signIn(t, "nobody")
	for _, token := range []string{parent, none} {
		_, err := e.client.CountKidsWithoutActiveGuardian(context.Background(), as(token, &apiv1.CountKidsWithoutActiveGuardianRequest{}))
		wantCode(t, "CountKidsWithoutActiveGuardian", err, connect.CodePermissionDenied)
	}
}

// TestCountKidsWithoutActiveGuardianCarriesNoKid: the response is the count alone; the admin never sees a kid.
func TestCountKidsWithoutActiveGuardianCarriesNoKid(t *testing.T) {
	fields := (&apiv1.CountKidsWithoutActiveGuardianResponse{}).ProtoReflect().Descriptor().Fields()
	if fields.Len() != 1 || fields.Get(0).Name() != "count" || fields.Get(0).Kind().String() != "uint32" {
		t.Fatalf("response fields %v, want only count (uint32)", fields)
	}
}
