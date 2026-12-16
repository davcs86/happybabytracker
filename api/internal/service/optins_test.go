package service_test

import (
	"context"
	"slices"
	"testing"

	"connectrpc.com/connect"

	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// The kids' reminder opt-ins, moved from httpapi's push_test.go and ntfy_test.go: they join a parent's channels
// with a kid grant, so they run against the whole service.

const unknownKidID = "0190a1b2-0000-7000-8000-000000000000"

// trackerKid creates ana's kid with bob as its caregiver and returns the kid and both sessions.
func (e env) trackerKid(t *testing.T) (kid, ana, bob string) {
	t.Helper()
	anaID, ana := e.asParent(t, "ana")
	_, bob = e.asParent(t, "bob")
	kid = e.mustKid(t, anaID)
	e.grant(t, ana, kid, "bob", "caregiver")
	return kid, ana, bob
}

func (e env) grant(t *testing.T, token, kid, username, role string) {
	t.Helper()
	if _, err := e.client.SetAccess(context.Background(), as(token, &apiv1.SetAccessRequest{KidId: kid, Username: username, Role: role})); err != nil {
		t.Fatalf("grant %s %s: %v", username, role, err)
	}
}

func (e env) userID(t *testing.T, username string) string {
	t.Helper()
	var id string
	if err := e.db.Reader().QueryRowContext(context.Background(), `SELECT id FROM users WHERE username = ?`, username).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func (e env) setPushOptin(token, kid, device string) error {
	_, err := e.client.SetPushOptin(context.Background(), as(token, &apiv1.SetPushOptinRequest{KidId: kid, DeviceId: device}))
	return err
}

func (e env) clearPushOptin(token, kid, device string) error {
	_, err := e.client.ClearPushOptin(context.Background(), as(token, &apiv1.ClearPushOptinRequest{KidId: kid, DeviceId: device}))
	return err
}

func (e env) setNtfyOptin(token, kid string) error {
	_, err := e.client.SetNtfyOptin(context.Background(), as(token, &apiv1.SetNtfyOptinRequest{KidId: kid}))
	return err
}

func (e env) clearNtfyOptin(token, kid string) error {
	_, err := e.client.ClearNtfyOptin(context.Background(), as(token, &apiv1.ClearNtfyOptinRequest{KidId: kid}))
	return err
}

func (e env) removeAccess(token, kid, parentID string) error {
	_, err := e.client.RemoveAccess(context.Background(), as(token, &apiv1.RemoveAccessRequest{KidId: kid, ParentId: parentID}))
	return err
}

func (e env) leaveKid(token, kid string) error {
	_, err := e.client.LeaveKid(context.Background(), as(token, &apiv1.LeaveKidRequest{KidId: kid}))
	return err
}

func (e env) optedKids(t *testing.T, token string) []string {
	t.Helper()
	list := e.deviceList(t, token)
	if len(list) == 0 {
		t.Fatal("no device")
	}
	return list[0].GetKids()
}

func TestOptins(t *testing.T) {
	e := newEnv(t)
	kid, ana, bob := e.trackerKid(t)
	cidID, _ := e.asParent(t, "cid")
	other := e.mustKid(t, cidID)
	id := e.mustDevice(t, ana, testEndpoint)
	bobDev := e.mustDevice(t, bob, "https://push.example.com/bob")

	unknownKid := e.setPushOptin(ana, unknownKidID, id)
	wantCode(t, "unknown kid", unknownKid, connect.CodeNotFound)
	for name, err := range map[string]error{
		"kid without a grant":       e.setPushOptin(ana, other, id),
		"clear kid without a grant": e.clearPushOptin(ana, other, id),
		"another parent's device":   e.setPushOptin(ana, kid, bobDev),
		"clear another parent's":    e.clearPushOptin(ana, kid, bobDev),
		"missing device":            e.setPushOptin(ana, kid, "0190a1b2-0000-7000-8000-000000000001"),
		"clear a missing device":    e.clearPushOptin(ana, kid, "nope"),
		"unknown kid, clear":        e.clearPushOptin(ana, unknownKidID, id),
	} {
		sameError(t, name, err, unknownKid)
	}

	if err := e.setPushOptin(ana, kid, id); err != nil {
		t.Fatalf("opt in: %v", err)
	}
	if err := e.setPushOptin(bob, kid, bobDev); err != nil {
		t.Fatalf("caregiver opt in: %v", err)
	}
	if kids := e.optedKids(t, ana); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("kids = %v", kids)
	}
	for range 2 {
		if err := e.clearPushOptin(ana, kid, id); err != nil {
			t.Fatalf("opt out: %v", err)
		}
	}
	if kids := e.optedKids(t, ana); len(kids) != 0 {
		t.Fatalf("after opt out kids = %v", kids)
	}
}

func TestRevokeRemovesOptinsHTTP(t *testing.T) {
	e := newEnv(t)
	kid, ana, bob := e.trackerKid(t)
	dev := e.mustDevice(t, bob, testEndpoint)
	if err := e.setPushOptin(bob, kid, dev); err != nil {
		t.Fatalf("opt in: %v", err)
	}
	if err := e.removeAccess(ana, kid, e.userID(t, "bob")); err != nil {
		t.Fatalf("revoke: %v", err)
	}
	if kids := e.optedKids(t, bob); len(kids) != 0 {
		t.Fatalf("after revoke kids = %v", kids)
	}
	e.grant(t, ana, kid, "bob", "caregiver")
	if kids := e.optedKids(t, bob); len(kids) != 0 {
		t.Fatalf("a re-grant restored the opt-in: %v", kids)
	}
}

func TestLeaveRemovesOptinsHTTP(t *testing.T) {
	e := newEnv(t)
	kid, _, bob := e.trackerKid(t)
	dev := e.mustDevice(t, bob, testEndpoint)
	if err := e.setPushOptin(bob, kid, dev); err != nil {
		t.Fatalf("opt in: %v", err)
	}
	if err := e.leaveKid(bob, kid); err != nil {
		t.Fatalf("leave: %v", err)
	}
	if kids := e.optedKids(t, bob); len(kids) != 0 {
		t.Fatalf("after leave kids = %v", kids)
	}
}

func TestNtfyOptins(t *testing.T) {
	e := newEnv(t)
	kid, ana, bob := e.trackerKid(t)
	cidID, _ := e.asParent(t, "cid")
	other := e.mustKid(t, cidID)
	e.mustNtfy(t, ana)

	unknownKid := e.setNtfyOptin(ana, unknownKidID)
	wantCode(t, "unknown kid", unknownKid, connect.CodeNotFound)
	for name, err := range map[string]error{
		"kid without a grant":       e.setNtfyOptin(ana, other),
		"clear kid without a grant": e.clearNtfyOptin(ana, other),
		"unknown kid, clear":        e.clearNtfyOptin(ana, unknownKidID),
		"grant but no topic":        e.setNtfyOptin(bob, kid),
		"clear, grant but no topic": e.clearNtfyOptin(bob, kid),
	} {
		sameError(t, name, err, unknownKid)
	}
	for range 2 {
		if err := e.setNtfyOptin(ana, kid); err != nil {
			t.Fatalf("opt in: %v", err)
		}
	}
	e.mustNtfy(t, bob)
	if err := e.setNtfyOptin(bob, kid); err != nil {
		t.Fatalf("caregiver opt in: %v", err)
	}
	if kids := e.ntfyState(t, ana).GetKids(); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("kids = %v", kids)
	}
	for range 2 {
		if err := e.clearNtfyOptin(ana, kid); err != nil {
			t.Fatalf("opt out: %v", err)
		}
	}
	if kids := e.ntfyState(t, ana).GetKids(); len(kids) != 0 {
		t.Fatalf("after opt out kids = %v", kids)
	}
	if kids := e.ntfyState(t, bob).GetKids(); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("ana's opt-out touched bob's: %v", kids)
	}
}

func TestRevokeAndLeaveRemoveOnlyThatKidsNtfyOptin(t *testing.T) {
	e := newEnv(t)
	kid, ana, bob := e.trackerKid(t)
	second := e.mustKid(t, e.userID(t, "ana"))
	e.grant(t, ana, second, "bob", "caregiver")
	topic := e.mustNtfy(t, bob)
	for _, id := range []string{kid, second} {
		if err := e.setNtfyOptin(bob, id); err != nil {
			t.Fatalf("opt in: %v", err)
		}
	}
	if err := e.removeAccess(ana, kid, e.userID(t, "bob")); err != nil {
		t.Fatalf("revoke: %v", err)
	}
	got := e.ntfyState(t, bob)
	if got.GetTopic() != topic || !slices.Equal(got.GetKids(), []string{second}) {
		t.Fatalf("after revoke: %v", got)
	}
	e.grant(t, ana, kid, "bob", "caregiver")
	if kids := e.ntfyState(t, bob).GetKids(); !slices.Equal(kids, []string{second}) {
		t.Fatalf("a re-grant restored the opt-in: %v", kids)
	}
	if err := e.leaveKid(bob, second); err != nil {
		t.Fatalf("leave: %v", err)
	}
	got = e.ntfyState(t, bob)
	if got.GetTopic() != topic || len(got.GetKids()) != 0 {
		t.Fatalf("after leave: %v", got)
	}
}
