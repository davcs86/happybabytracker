package httpapi

import (
	"context"
	"encoding/json"
	"maps"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/store"
)

// Helpers the kid tests defined, kept for the tests here that set up kids; the kid routes are RPCs now
// (service/kidapi), reached through kidRoute.

const testKidName = "Lía Wren"

func kidBody(over map[string]any) map[string]any {
	b := map[string]any{"name": testKidName, "birth_date": "2026-03-04", "sex": "female", "time_zone": "Europe/Madrid"}
	maps.Copy(b, over)
	for key, v := range over {
		if v == nil {
			delete(b, key)
		}
	}
	return b
}

// createKid posts a kid (the default body with over applied; a nil value drops the key) and returns its id.
func (k *kit) createKid(token string, over map[string]any) string {
	k.t.Helper()
	rec := k.do(http.MethodPost, "/v1/kids", token, kidBody(over))
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("create kid: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["id"].(string)
}

func (k *kit) grant(token, kid, username, role string) {
	k.t.Helper()
	rec := k.do(http.MethodPut, "/v1/kids/"+kid+"/access/"+username, token, map[string]string{"role": role})
	if rec.Code != http.StatusNoContent {
		k.t.Fatalf("grant %s %s: %d %q", username, role, rec.Code, rec.Body.String())
	}
}

func (k *kit) parentID(username string) string {
	k.t.Helper()
	p, _, err := k.Store.ParentByUsername(context.Background(), username)
	if err != nil {
		k.t.Fatal(err)
	}
	return p.ID
}

func (k *kit) disable(admin, username string) *httptest.ResponseRecorder {
	k.t.Helper()
	return k.do(http.MethodPost, "/v1/admin/parents/"+k.parentID(username)+"/disable", admin, nil)
}

func sameResponse(t *testing.T, what string, got, want *httptest.ResponseRecorder) {
	t.Helper()
	if got.Code != want.Code || !reflect.DeepEqual(got.Header(), want.Header()) || got.Body.String() != want.Body.String() {
		t.Errorf("%s: %d %v %q, want %d %v %q", what, got.Code, got.Header(), got.Body.String(), want.Code, want.Header(), want.Body.String())
	}
}

// trackerKid creates "ana" (guardian) and "bob" (caregiver) on a kid born 2026-03-04 in Europe/Madrid.
func (k *kit) trackerKid() (kid, guardian, caregiver string) {
	k.t.Helper()
	guardian, caregiver = k.asParent("ana"), k.asParent("bob")
	kid = k.createKid(guardian, nil)
	k.grant(guardian, kid, "bob", "caregiver")
	return kid, guardian, caregiver
}

func ts(t time.Time) string { return t.UTC().Format(time.RFC3339) }

// withOverrides copies base and applies over; a nil value drops the key.
func withOverrides(base, over map[string]any) map[string]any {
	b := maps.Clone(base)
	maps.Copy(b, over)
	for key, v := range over {
		if v == nil {
			delete(b, key)
		}
	}
	return b
}

func equalJSON(a, b any) bool {
	x, _ := json.Marshal(a)
	y, _ := json.Marshal(b)
	return string(x) == string(y)
}

func wantInvalid2(t *testing.T, name string, rec *httptest.ResponseRecorder, field string) {
	t.Helper()
	want := `{"error":"invalid","field":"` + field + `"}`
	if rec.Code != http.StatusUnprocessableEntity || strings.TrimSpace(rec.Body.String()) != want {
		t.Errorf("%s: got %d %q, want 422 %s", name, rec.Code, rec.Body.String(), want)
	}
}

func wantUnknownField(t *testing.T, rec *httptest.ResponseRecorder, field string) {
	t.Helper()
	if want := `{"error":"unknown_field","field":"` + field + `"}`; rec.Code != http.StatusUnprocessableEntity || strings.TrimSpace(rec.Body.String()) != want {
		t.Errorf("got %d %q, want 422 %s", rec.Code, rec.Body.String(), want)
	}
}

// tick moves the clock and runs the worker's store steps with the kit's channels; it returns the deliveries opened.
func (k *kit) tick(now time.Time) int {
	k.t.Helper()
	k.now = now
	ctx := context.Background()
	if err := k.Store.Materialise(ctx, now); err != nil {
		k.t.Fatal(err)
	}
	n, err := k.Store.OpenDue(ctx, now, store.Channels{Push: k.Push != nil, Ntfy: k.Cfg.NtfyEnabled})
	if err != nil {
		k.t.Fatal(err)
	}
	if err := k.Store.Expire(ctx, now); err != nil {
		k.t.Fatal(err)
	}
	return n
}
func diaperBody(over map[string]any) map[string]any {
	return withOverrides(map[string]any{"at": ts(t0.Add(-time.Hour)), "kind": "wet", "note": "first"}, over)
}

func (k *kit) createDiaper(token, kid string, over map[string]any) string {
	k.t.Helper()
	rec := k.do(http.MethodPost, "/v1/kids/"+kid+"/diapers", token, diaperBody(over))
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("create diaper: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["id"].(string)
}
