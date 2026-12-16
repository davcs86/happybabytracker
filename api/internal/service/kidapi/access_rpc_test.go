package kidapi

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/model"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// The per-RPC access rows: kid is deny_as_not_found in roles.yaml. B10 builds the full matrix.

// call sends body to the RPC as token's owner and returns the HTTP status and the Connect error body.
func (k *kit) call(t *testing.T, rpc, token string, body map[string]any) (int, string) {
	t.Helper()
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequest(http.MethodPost, k.srv.URL+"/"+string(service.FullName())+"/"+rpc, bytes.NewReader(raw))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+testInternalToken)
	req.Header.Set("X-Session-Token", token)
	res, err := k.srv.Client().Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	if err != nil {
		t.Fatal(err)
	}
	return res.StatusCode, string(b)
}

// kidRPCs are the methods whose kid_id names the kid they act on.
func kidRPCs(t *testing.T) []string {
	t.Helper()
	var out []string
	methods := service.Methods()
	for i := range methods.Len() {
		m := methods.Get(i)
		rule := apiv1.Methods["/"+string(service.FullName())+"/"+string(m.Name())]
		if rule.ResourceField == "kid_id" {
			if rule.ResourceType != "kid" {
				t.Errorf("%s: resource type %q, want kid", m.Name(), rule.ResourceType)
			}
			out = append(out, string(m.Name()))
		}
	}
	return out
}

// TestEveryKidRPCNamesTheKid: each legacy Caregiver and Guardian route is a method on kid_id.
func TestEveryKidRPCNamesTheKid(t *testing.T) {
	got := kidRPCs(t)
	want := 0
	for _, lr := range legacyRoutes {
		if lr.rpc != "ListKids" && lr.rpc != "CreateKid" {
			want++
		}
	}
	if len(got) != want {
		t.Errorf("%d methods act on a kid, want %d (every kid route but the list and the create)", len(got), want)
	}
	rule := apiv1.Methods["/"+string(service.FullName())+"/ListKids"]
	if rule.ResourceType != "kid" || rule.ResourceField != "" || rule.Permission != "kid:read" {
		t.Errorf("ListKids = %+v, want a kid:read list of kids", rule)
	}
}

// TestUngrantedKidAnswersAsAnUnknownKid: for every kid RPC, a parent with no grant on a kid gets the same bytes as for
// a kid that does not exist: not_found, "not found", no detail.
func TestUngrantedKidAnswersAsAnUnknownKid(t *testing.T) {
	k := newKit(t)
	kid, _, _ := k.trackerKid()
	sam := k.asParent("sam")
	unknown := model.NewID()
	for _, rpc := range kidRPCs(t) {
		gotStatus, got := k.call(t, rpc, sam, map[string]any{"kid_id": kid})
		wantStatus, want := k.call(t, rpc, sam, map[string]any{"kid_id": unknown})
		if gotStatus != http.StatusNotFound || gotStatus != wantStatus || got != want || got != `{"code":"not_found","message":"not found"}` {
			t.Errorf("%s: ungranted %d %s, unknown %d %s", rpc, gotStatus, got, wantStatus, want)
		}
	}
}

// TestAdminIsRefusedEveryKidRPC: the admin never sees a kid, granted or not, listed or created.
func TestAdminIsRefusedEveryKidRPC(t *testing.T) {
	k := newKit(t)
	kid, _, _ := k.trackerKid()
	admin := k.asAdmin()
	denied := `{"code":"permission_denied","message":"permission denied"}`
	for _, rpc := range append(kidRPCs(t), "ListKids", "CreateKid") {
		for _, id := range []string{kid, model.NewID()} {
			body := map[string]any{"kid_id": id}
			if rpc == "ListKids" || rpc == "CreateKid" {
				body = map[string]any{}
			}
			if status, got := k.call(t, rpc, admin, body); status != http.StatusForbidden || got != denied {
				t.Errorf("%s as the admin: %d %s", rpc, status, got)
			}
		}
	}
}

// TestCaregiverIsRefusedTheGuardianRPCs: a caregiver holds kid:read, entry:read, entry:write and kid:leave; every
// other kid permission is permission_denied on their own kid, never a not_found.
func TestCaregiverIsRefusedTheGuardianRPCs(t *testing.T) {
	k := newKit(t)
	kid, guardian, caregiver := k.trackerKid()
	held := []string{"kid:read", "entry:read", "entry:write", "kid:leave"}
	denied := `{"code":"permission_denied","message":"permission denied"}`
	var refused []string
	for _, rpc := range kidRPCs(t) {
		rule := apiv1.Methods["/"+string(service.FullName())+"/"+rpc]
		if slices.Contains(held, rule.Permission) {
			continue
		}
		refused = append(refused, rpc)
		if status, got := k.call(t, rpc, caregiver, map[string]any{"kid_id": kid}); status != http.StatusForbidden || got != denied {
			t.Errorf("%s (%s) as the caregiver: %d %s", rpc, rule.Permission, status, got)
		}
	}
	want := []string{"ClearVaccineDismissal", "DeleteKid", "DismissVaccinesBefore", "GetKidCounts", "ListAccess", "RemoveAccess",
		"SetAccess", "SetModule", "SetVaccineDismissal", "UpdateKid"}
	slices.Sort(refused)
	if !slices.Equal(refused, want) {
		t.Errorf("refused to a caregiver: %v, want %v", refused, want)
	}
	// LeaveKid is the caregiver's: kid:leave, which a guardian does not hold.
	if status, got := k.call(t, "LeaveKid", guardian, map[string]any{"kid_id": kid}); status != http.StatusForbidden || got != denied {
		t.Errorf("LeaveKid as the guardian: %d %s", status, got)
	}
	if status, got := k.call(t, "LeaveKid", caregiver, map[string]any{"kid_id": kid}); status != http.StatusOK {
		t.Errorf("LeaveKid as the caregiver: %d %s", status, got)
	}
}

// TestKidIDIsBoundedBeforeAuthorization: a malformed kid_id is invalid_argument whoever asks, before any lookup.
func TestKidIDIsBoundedBeforeAuthorization(t *testing.T) {
	k := newKit(t)
	ana := k.asParent("ana")
	for _, id := range []string{"", "not/an/id", string(bytes.Repeat([]byte("a"), 65))} {
		if status, got := k.call(t, "GetKid", ana, map[string]any{"kid_id": id}); status != http.StatusBadRequest {
			t.Errorf("kid_id %q: %d %s", id, status, got)
		}
	}
}

// TestCreatorIsTheGuardian: creating a kid grants its creator guardian at once.
func TestCreatorIsTheGuardian(t *testing.T) {
	k := newKit(t)
	ana := k.asParent("ana")
	kid := k.createKid(ana, nil)
	role, err := k.Store.RoleFor(t.Context(), kid, k.parentID("ana"))
	if err != nil || role != model.RoleGuardian {
		t.Fatalf("creator's role = %q, %v", role, err)
	}
	if status, got := k.call(t, "UpdateKid", ana, map[string]any{"kid_id": kid, "name": "Renamed"}); status != http.StatusOK {
		t.Errorf("the creator updates: %d %s", status, got)
	}
}
