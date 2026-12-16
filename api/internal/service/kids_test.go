package service_test

import (
	"context"
	"testing"

	"connectrpc.com/connect"

	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// TestServiceServesTheKidRPCs: Open wires the kid RPCs (service/kidapi, whose tests cover each) over the runtime's store.
func TestServiceServesTheKidRPCs(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	created, err := e.client.CreateKid(ctx, as(ana, &apiv1.CreateKidRequest{Name: ptrTo("Nova"), BirthDate: ptrTo("2026-01-02"),
		Sex: ptrTo("female"), TimeZone: ptrTo("Europe/Madrid")}))
	if err != nil {
		t.Fatal(err)
	}
	kid := created.Msg.GetKid()
	if kid.GetRole() != "guardian" {
		t.Errorf("the creator's role = %q, want guardian", kid.GetRole())
	}
	listed, err := e.client.ListKids(ctx, as(ana, &apiv1.ListKidsRequest{}))
	if err != nil || len(listed.Msg.GetKids()) != 1 || listed.Msg.GetKids()[0].GetId() != kid.GetId() {
		t.Fatalf("kids = %v, %v", listed, err)
	}
	_, bob := e.asParent(t, "bob")
	if _, err := e.client.GetKid(ctx, as(bob, &apiv1.GetKidRequest{KidId: kid.GetId()})); connect.CodeOf(err) != connect.CodeNotFound {
		t.Errorf("another parent: %v, want not_found", err)
	}
}

func ptrTo[T any](v T) *T { return &v }
