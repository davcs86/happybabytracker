package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

func ntfyOptinPath(kid string) string { return "/v1/kids/" + kid + "/ntfy" }

func (k *kit) ntfyState(token string) map[string]any {
	k.t.Helper()
	rec := k.do(http.MethodGet, "/v1/me/ntfy", token, nil)
	if rec.Code != http.StatusOK {
		k.t.Fatalf("ntfy state: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)
}

// mustNtfy turns ntfy on for the token's parent and returns the topic.
func (k *kit) mustNtfy(token string) string {
	k.t.Helper()
	rec := k.do(http.MethodPut, "/v1/me/ntfy", token, nil)
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("ntfy on: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["topic"].(string)
}

func ntfyKids(m map[string]any) []string {
	var out []string
	for _, v := range m["kids"].([]any) {
		out = append(out, v.(string))
	}
	return out
}

func TestNtfyOptins(t *testing.T) {
	k := newKit(t)
	kid, ana, bob := k.trackerKid()
	other := k.createKid(k.asParent("cid"), nil)
	k.mustNtfy(ana)

	unknownKid := k.do(http.MethodPut, ntfyOptinPath("0190a1b2-0000-7000-8000-000000000000"), ana, nil)
	wantErr(t, unknownKid, http.StatusNotFound, "not_found")
	for name, rec := range map[string]*httptest.ResponseRecorder{
		"kid without a grant":         k.do(http.MethodPut, ntfyOptinPath(other), ana, nil),
		"clear kid without a grant":   k.do(http.MethodDelete, ntfyOptinPath(other), ana, nil),
		"unknown kid, clear":          k.do(http.MethodDelete, ntfyOptinPath("0190a1b2-0000-7000-8000-000000000000"), ana, nil),
		"grant but no topic":          k.do(http.MethodPut, ntfyOptinPath(kid), bob, nil),
		"clear, grant but no topic":   k.do(http.MethodDelete, ntfyOptinPath(kid), bob, nil),
		"unknown kid (the reference)": unknownKid,
	} {
		sameResponse(t, name, rec, unknownKid)
	}
	for range 2 {
		if rec := k.do(http.MethodPut, ntfyOptinPath(kid), ana, nil); rec.Code != http.StatusNoContent {
			t.Fatalf("opt in: %d %q", rec.Code, rec.Body.String())
		}
	}
	k.mustNtfy(bob)
	if rec := k.do(http.MethodPut, ntfyOptinPath(kid), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("caregiver opt in: %d %q", rec.Code, rec.Body.String())
	}
	if kids := ntfyKids(k.ntfyState(ana)); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("kids = %v", kids)
	}
	for range 2 {
		if rec := k.do(http.MethodDelete, ntfyOptinPath(kid), ana, nil); rec.Code != http.StatusNoContent {
			t.Fatalf("opt out: %d %q", rec.Code, rec.Body.String())
		}
	}
	if kids := ntfyKids(k.ntfyState(ana)); len(kids) != 0 {
		t.Fatalf("after opt out kids = %v", kids)
	}
	if kids := ntfyKids(k.ntfyState(bob)); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("ana's opt-out touched bob's: %v", kids)
	}
}

func TestRevokeAndLeaveRemoveOnlyThatKidsNtfyOptin(t *testing.T) {
	k := newKit(t)
	kid, ana, bob := k.trackerKid()
	second := k.createKid(ana, nil)
	k.grant(ana, second, "bob", "caregiver")
	topic := k.mustNtfy(bob)
	for _, id := range []string{kid, second} {
		if rec := k.do(http.MethodPut, ntfyOptinPath(id), bob, nil); rec.Code != http.StatusNoContent {
			t.Fatalf("opt in: %d", rec.Code)
		}
	}
	if rec := k.do(http.MethodDelete, "/v1/kids/"+kid+"/access/"+k.parentID("bob"), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("revoke: %d %q", rec.Code, rec.Body.String())
	}
	got := k.ntfyState(bob)
	if got["topic"] != topic || !slices.Equal(ntfyKids(got), []string{second}) {
		t.Fatalf("after revoke: %v", got)
	}
	k.grant(ana, kid, "bob", "caregiver")
	if kids := ntfyKids(k.ntfyState(bob)); !slices.Equal(kids, []string{second}) {
		t.Fatalf("a re-grant restored the opt-in: %v", kids)
	}
	if rec := k.do(http.MethodDelete, "/v1/kids/"+second+"/access/"+k.parentID("bob"), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("leave: %d %q", rec.Code, rec.Body.String())
	}
	got = k.ntfyState(bob)
	if got["topic"] != topic || len(got["kids"].([]any)) != 0 {
		t.Fatalf("after leave: %v", got)
	}
}

func TestNtfyOff(t *testing.T) {
	k := newKitNoNtfy(t)
	kid, ana, _ := k.trackerKid()
	if rec := k.do(http.MethodGet, "/v1/me/ntfy", ana, nil); rec.Code != http.StatusOK ||
		strings.TrimSpace(rec.Body.String()) != `{"enabled":false,"has_topic":false}` {
		t.Fatalf("state while off without a topic: %d %q", rec.Code, rec.Body.String())
	}
	if _, _, err := k.Store.SetNtfyTopic(context.Background(), k.parentID("ana"), "hbt-old", false, k.now); err != nil {
		t.Fatal(err)
	}
	if err := k.Store.SetNtfyOptin(context.Background(), kid, k.parentID("ana")); err != nil {
		t.Fatal(err)
	}
	rec := k.do(http.MethodGet, "/v1/me/ntfy", ana, nil)
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"enabled":false,"has_topic":true}` {
		t.Fatalf("state while off with a topic: %d %q", rec.Code, rec.Body.String())
	}
	wantErr(t, k.do(http.MethodPut, "/v1/me/ntfy", ana, nil), http.StatusConflict, "ntfy_unavailable")
	wantErr(t, k.do(http.MethodPost, "/v1/me/ntfy/regenerate", ana, nil), http.StatusConflict, "ntfy_unavailable")
	wantErr(t, k.do(http.MethodPut, ntfyOptinPath(kid), ana, nil), http.StatusConflict, "ntfy_unavailable")
	if rec := k.do(http.MethodDelete, ntfyOptinPath(kid), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt out while off: %d %q", rec.Code, rec.Body.String())
	}
	if rec := k.do(http.MethodDelete, "/v1/me/ntfy", ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("off while off: %d %q", rec.Code, rec.Body.String())
	}
	if _, err := k.Store.NtfyTopic(context.Background(), k.parentID("ana")); err == nil {
		t.Fatal("topic survived the delete")
	}
	if rec := k.do(http.MethodGet, "/v1/me/ntfy", ana, nil); strings.TrimSpace(rec.Body.String()) != `{"enabled":false,"has_topic":false}` {
		t.Fatalf("state while off after the delete: %d %q", rec.Code, rec.Body.String())
	}
}

func TestNtfyTopicNeverLogged(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	k.Log.Reset()
	topic := k.mustNtfy(ana)
	reqs := []struct{ method, path string }{
		{http.MethodGet, "/v1/me/ntfy"},
		{http.MethodPut, "/v1/me/ntfy"},
		{http.MethodPut, ntfyOptinPath(kid)},
		{http.MethodDelete, ntfyOptinPath(kid)},
		{http.MethodPost, "/v1/me/ntfy/regenerate"},
	}
	for _, r := range reqs {
		if rec := k.do(r.method, r.path, ana, nil); rec.Code >= 300 {
			t.Fatalf("%s %s: %d", r.method, r.path, rec.Code)
		}
	}
	next := k.ntfyState(ana)["topic"].(string)
	if rec := k.do(http.MethodDelete, "/v1/me/ntfy", ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("off: %d", rec.Code)
	}
	random := func(s string) string { return strings.TrimPrefix(s, "hbt-test-") }
	// The two opt-in routes are RPCs now (service/kidapi, whose log tests cover them): they write no request line here.
	wantCleanLog(t, k.Log.String(), len(reqs)+1, topic, random(topic), next, random(next))
}
