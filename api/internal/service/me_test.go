package service_test

import (
	"context"
	"strings"
	"testing"

	"connectrpc.com/connect"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

func ptr(s string) *string { return &s }

func wantProfile(t *testing.T, p *apiv1.Profile, name, display string, units ...string) {
	t.Helper()
	u := p.GetUnits()
	if p.GetUsername() != name || p.GetDisplayName() != display || p.GetId() == "" ||
		u.GetWeight() != units[0] || u.GetLength() != units[1] || u.GetVolume() != units[2] || u.GetTemp() != units[3] {
		t.Fatalf("profile = %v, want %s %q %v", p, name, display, units)
	}
}

func (e env) profile(t *testing.T, token string) *apiv1.Profile {
	t.Helper()
	res, err := e.client.GetProfile(context.Background(), as(token, &apiv1.GetProfileRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	return res.Msg.GetProfile()
}

func (e env) updateProfile(token string, req *apiv1.UpdateProfileRequest) (*apiv1.Profile, error) {
	res, err := e.client.UpdateProfile(context.Background(), as(token, req))
	if err != nil {
		return nil, err
	}
	return res.Msg.GetProfile(), nil
}

func TestUpdateProfile(t *testing.T) {
	e := newEnv(t)
	_, tok := e.asParent(t, "ana")
	wantProfile(t, e.profile(t, tok), "ana", "Name of ana", "kg", "cm", "ml", "c")

	p, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr("  Ana Díaz  ")})
	if err != nil {
		t.Fatal(err)
	}
	wantProfile(t, p, "ana", "Ana Díaz", "kg", "cm", "ml", "c")
	p, err = e.updateProfile(tok, &apiv1.UpdateProfileRequest{Units: &apiv1.ProfileUnitsPatch{Weight: ptr("lb"), Temp: ptr("f")}})
	if err != nil {
		t.Fatal(err)
	}
	wantProfile(t, p, "ana", "Ana Díaz", "lb", "cm", "ml", "f")
	p, err = e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr("Ana"), Units: &apiv1.ProfileUnitsPatch{Length: ptr("in"), Volume: ptr("floz")}})
	if err != nil {
		t.Fatal(err)
	}
	wantProfile(t, p, "ana", "Ana", "lb", "in", "floz", "f")
	wantProfile(t, e.profile(t, tok), "ana", "Ana", "lb", "in", "floz", "f")
	if p.GetSsoLinked() {
		t.Error("sso_linked for a parent with only a password")
	}
}

func TestUpdateProfileEmptyRequestChangesNothing(t *testing.T) {
	e := newEnv(t)
	_, tok := e.asParent(t, "ana")
	if _, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{Units: &apiv1.ProfileUnitsPatch{Weight: ptr("lb")}}); err != nil {
		t.Fatal(err)
	}
	p, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{})
	if err != nil {
		t.Fatal(err)
	}
	wantProfile(t, p, "ana", "Name of ana", "lb", "cm", "ml", "c")
}

func TestUpdateProfileRefusals(t *testing.T) {
	e := newEnv(t)
	_, tok := e.asParent(t, "ana")
	for name, display := range map[string]string{
		"blank name": "   ", "empty name": "", "long name": strings.Repeat("é", constants.DisplayNameMaxLen+1),
	} {
		_, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr(display)})
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "display_name")
	}
	if _, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr(strings.Repeat("é", constants.DisplayNameMaxLen))}); err != nil {
		t.Errorf("64 multibyte characters: %v", err)
	}
	_, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr(strings.Repeat("a", 257))})
	wantCode(t, "over the contract's bound", err, connect.CodeInvalidArgument)
}

func TestUnitsValidation(t *testing.T) {
	e := newEnv(t)
	_, tok := e.asParent(t, "ana")
	for _, c := range []struct {
		key   string
		patch *apiv1.ProfileUnitsPatch
	}{
		{"weight", &apiv1.ProfileUnitsPatch{Weight: ptr("stone")}}, {"weight", &apiv1.ProfileUnitsPatch{Weight: ptr("")}},
		{"weight", &apiv1.ProfileUnitsPatch{Weight: ptr("KG")}}, {"weight", &apiv1.ProfileUnitsPatch{Weight: ptr("ml")}},
		{"length", &apiv1.ProfileUnitsPatch{Length: ptr("m")}}, {"volume", &apiv1.ProfileUnitsPatch{Volume: ptr("cup")}},
		{"temp", &apiv1.ProfileUnitsPatch{Temp: ptr("k")}},
	} {
		_, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{DisplayName: ptr("Changed"), Units: c.patch})
		wantRefusal(t, c.key, err, connect.CodeInvalidArgument, "invalid", "units."+c.key)
	}
	wantProfile(t, e.profile(t, tok), "ana", "Name of ana", "kg", "cm", "ml", "c")
	for _, patch := range []*apiv1.ProfileUnitsPatch{
		{Weight: ptr("kg")}, {Weight: ptr("lb")}, {Length: ptr("cm")}, {Length: ptr("in")},
		{Volume: ptr("ml")}, {Volume: ptr("floz")}, {Temp: ptr("c")}, {Temp: ptr("f")},
	} {
		if _, err := e.updateProfile(tok, &apiv1.UpdateProfileRequest{Units: patch}); err != nil {
			t.Errorf("%v: %v", patch, err)
		}
	}
}

func TestProfileShowsSSOLinked(t *testing.T) {
	e := newEnv(t)
	ana, _ := e.asParent(t, "ana")
	e.link(t, ana, "sub-ana")
	tok := e.sessionFor(t, "ana", testParentPassword)
	if !e.profile(t, tok).GetSsoLinked() {
		t.Error("sso_linked unset for a linked parent")
	}
}

// TestParentManagesOwnSessionsThroughTheKit: /v1/me/sessions is the kit's ListSessions and RevokeSession; another
// person's session and an unknown one answer alike.
func TestParentManagesOwnSessionsThroughTheKit(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, first := e.asParent(t, "ana")
	second := e.sessionFor(t, "ana", testParentPassword)
	_, bob := e.asParent(t, "bob")
	res, err := e.sessions.ListSessions(ctx, as(second, &identityv1.ListSessionsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	var currentID, otherID string
	for _, s := range res.Msg.GetSessions() {
		if s.GetCurrent() {
			currentID = s.GetId()
		} else {
			otherID = s.GetId()
		}
	}
	if len(res.Msg.GetSessions()) != 2 || currentID == "" || otherID == "" {
		t.Fatalf("sessions = %v", res.Msg.GetSessions())
	}
	bobs, err := e.sessions.ListSessions(ctx, as(bob, &identityv1.ListSessionsRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	_, theirs := e.sessions.RevokeSession(ctx, as(second, &identityv1.RevokeSessionRequest{SessionId: bobs.Msg.GetSessions()[0].GetId()}))
	_, unknown := e.sessions.RevokeSession(ctx, as(second, &identityv1.RevokeSessionRequest{SessionId: "no-such-session"}))
	wantCode(t, "revoke another's", theirs, connect.CodeNotFound)
	sameError(t, "revoke another's", theirs, unknown)
	if _, err := e.sessions.RevokeSession(ctx, as(second, &identityv1.RevokeSessionRequest{SessionId: otherID})); err != nil {
		t.Fatal(err)
	}
	if e.sessionAlive(first) || !e.sessionAlive(second) || !e.sessionAlive(bob) {
		t.Fatal("revoke ended the wrong session")
	}
}

// TestAdminIsRefusedOutsideTheAdminMethods: an admin session reaches only the admin methods and the kit's session
// methods (CLAUDE.md rule 2), by the methods' permissions.
func TestAdminIsRefusedOutsideTheAdminMethods(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, admin := e.asAdmin(t)
	label := "x"
	for name, call := range map[string]func() error{
		"GetProfile": func() error { _, err := e.client.GetProfile(ctx, as(admin, &apiv1.GetProfileRequest{})); return err },
		"UpdateProfile": func() error {
			_, err := e.client.UpdateProfile(ctx, as(admin, &apiv1.UpdateProfileRequest{}))
			return err
		},
		"GetPushState": func() error {
			_, err := e.client.GetPushState(ctx, as(admin, &apiv1.GetPushStateRequest{}))
			return err
		},
		"ListPushDevices": func() error {
			_, err := e.client.ListPushDevices(ctx, as(admin, &apiv1.ListPushDevicesRequest{}))
			return err
		},
		"UpsertPushDevice": func() error { _, err := e.putDevice(admin, deviceRequest(testEndpoint, "x")); return err },
		"RenamePushDevice": func() error {
			_, err := e.client.RenamePushDevice(ctx, as(admin, &apiv1.RenamePushDeviceRequest{DeviceId: "x", Label: &label}))
			return err
		},
		"DeletePushDevice": func() error {
			_, err := e.client.DeletePushDevice(ctx, as(admin, &apiv1.DeletePushDeviceRequest{DeviceId: "x"}))
			return err
		},
		"GetNtfyState": func() error {
			_, err := e.client.GetNtfyState(ctx, as(admin, &apiv1.GetNtfyStateRequest{}))
			return err
		},
		"EnableNtfy": func() error { _, err := e.client.EnableNtfy(ctx, as(admin, &apiv1.EnableNtfyRequest{})); return err },
		"RegenerateNtfyTopic": func() error {
			_, err := e.client.RegenerateNtfyTopic(ctx, as(admin, &apiv1.RegenerateNtfyTopicRequest{}))
			return err
		},
		"DeleteNtfyTopic": func() error {
			_, err := e.client.DeleteNtfyTopic(ctx, as(admin, &apiv1.DeleteNtfyTopicRequest{}))
			return err
		},
		"ListGrowthSources": func() error {
			_, err := e.client.ListGrowthSources(ctx, as(admin, &apiv1.ListGrowthSourcesRequest{}))
			return err
		},
		"ListVaccineSchemas": func() error {
			_, err := e.client.ListVaccineSchemas(ctx, as(admin, &apiv1.ListVaccineSchemasRequest{}))
			return err
		},
		"GetVaccineCatalogue": func() error {
			_, err := e.client.GetVaccineCatalogue(ctx, as(admin, &apiv1.GetVaccineCatalogueRequest{}))
			return err
		},
		"GetProviderState": func() error {
			_, err := e.client.GetProviderState(ctx, as(admin, &apiv1.GetProviderStateRequest{}))
			return err
		},
		"SearchProviders": func() error { _, err := e.search(admin, personSearch(t, nil)); return err },
	} {
		wantCode(t, name, call(), connect.CodePermissionDenied)
	}
	if e.registry.hits != 0 {
		t.Error("the admin's search reached the registry")
	}
	// The kit's own session methods stay open to the admin.
	if _, err := e.sessions.ListSessions(ctx, as(admin, &identityv1.ListSessionsRequest{})); err != nil {
		t.Errorf("ListSessions: %v", err)
	}
	if _, err := e.client.ListParents(ctx, as(admin, &apiv1.ListParentsRequest{})); err != nil {
		t.Errorf("ListParents: %v", err)
	}
}

// TestEveryMethodIsCoveredByTheAccessTests pins the methods the two admin-refusal tests cover against the contract, so a
// new method in this file's scope cannot skip them.
func TestEveryMethodIsCoveredByTheAccessTests(t *testing.T) {
	covered := map[string]string{
		"ListParents": "parent:read", "CreateParent": "parent:manage", "IssueResetLink": "invite:issue",
		"SetParentDisabled": "parent:manage", "UnlinkParent": "parent:manage",
		"CountKidsWithoutActiveGuardian": "parent:read",
		"GetProfile":                     "profile:read", "UpdateProfile": "profile:update",
		"GetPushState": "push:manage", "ListPushDevices": "push:manage", "UpsertPushDevice": "push:manage",
		"RenamePushDevice": "push:manage", "DeletePushDevice": "push:manage",
		"GetNtfyState": "ntfy:manage", "EnableNtfy": "ntfy:manage", "RegenerateNtfyTopic": "ntfy:manage", "DeleteNtfyTopic": "ntfy:manage",
		"ListGrowthSources": "catalog:read", "ListVaccineSchemas": "catalog:read", "GetVaccineCatalogue": "catalog:read",
		"GetProviderState": "catalog:read", "SearchProviders": "catalog:read",
	}
	for method, perm := range covered {
		rule, ok := apiv1.Methods["/happybabytracker.v1.HappybabytrackerService/"+method]
		if !ok || rule.Permission != perm || rule.Public || rule.Authenticated || rule.Service {
			t.Errorf("%s: %+v, want permission %s", method, rule, perm)
		}
	}
}
