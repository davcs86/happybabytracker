package httpapi

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

const testEndpoint = "https://push.example.com/send/abc123secretcapability"

var testKeyPair = sync.OnceValue(func() [2]string {
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	auth := make([]byte, 16)
	if _, err := rand.Read(auth); err != nil {
		panic(err)
	}
	return [2]string{base64.RawURLEncoding.EncodeToString(k.PublicKey().Bytes()), base64.RawURLEncoding.EncodeToString(auth)}
})

// testSubscriptionKeys is a real P-256 public key and a 16-byte auth secret, canonical unpadded base64url.
func testSubscriptionKeys() (p256dh, auth string) {
	k := testKeyPair()
	return k[0], k[1]
}

func deviceBody(endpoint, label string) map[string]any {
	p, a := testSubscriptionKeys()
	return map[string]any{"endpoint": endpoint, "keys": map[string]any{"p256dh": p, "auth": a}, "label": label}
}

// fakeResolver answers from a map; a missing name is a lookup error. It never touches the network.
type fakeResolver map[string][]string

func (f fakeResolver) LookupNetIP(_ context.Context, _, host string) ([]netip.Addr, error) {
	ss, found := f[host]
	if !found {
		return nil, errors.New("no such host")
	}
	out := make([]netip.Addr, len(ss))
	for i, s := range ss {
		out[i] = netip.MustParseAddr(s)
	}
	return out, nil
}

func (k *kit) putDevice(token string, body any) *httptest.ResponseRecorder {
	k.t.Helper()
	return k.do(http.MethodPut, "/v1/me/push-devices", token, body)
}

func (k *kit) mustDevice(token, endpoint string) string {
	k.t.Helper()
	rec := k.putDevice(token, deviceBody(endpoint, "Phone"))
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("register: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["device"].(map[string]any)["id"].(string)
}

func (k *kit) deviceList(token string) []any {
	k.t.Helper()
	rec := k.do(http.MethodGet, "/v1/me/push-devices", token, nil)
	if rec.Code != http.StatusOK {
		k.t.Fatalf("list: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["devices"].([]any)
}

func optinPath(kid, device string) string { return "/v1/kids/" + kid + "/push-devices/" + device }

func TestDeviceMovesToTheParentWhoRegistersIt(t *testing.T) {
	k := newKit(t)
	kid, ana, bob := k.trackerKid()
	old := k.mustDevice(ana, testEndpoint)
	if rec := k.do(http.MethodPut, optinPath(kid, old), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt in: %d %q", rec.Code, rec.Body.String())
	}
	fresh := k.putDevice(bob, deviceBody("https://push.example.com/fresh", "Bob's"))
	rec := k.putDevice(bob, deviceBody(testEndpoint, "Bob's"))
	moved := bodyMap(t, rec)["device"].(map[string]any)
	freshID := bodyMap(t, fresh)["device"].(map[string]any)["id"].(string)
	if rec.Code != http.StatusCreated || fresh.Code != http.StatusCreated || moved["id"] == old {
		t.Fatalf("move: %d %q (old id %s)", rec.Code, rec.Body.String(), old)
	}
	if got, want := strings.ReplaceAll(rec.Body.String(), moved["id"].(string), "ID"), strings.ReplaceAll(fresh.Body.String(), freshID, "ID"); got != want {
		t.Fatalf("a move answers %s, a fresh endpoint %s", got, want)
	}
	if list := k.deviceList(ana); len(list) != 0 {
		t.Fatalf("old owner still lists %v", list)
	}
	if list := k.deviceList(bob); len(list) != 2 {
		t.Fatalf("new owner lists %v", list)
	}
	unknownKid := k.do(http.MethodPut, optinPath(model.NewID(), old), ana, nil)
	sameResponse(t, "old owner's opt-in with the old id", k.do(http.MethodPut, optinPath(kid, old), ana, nil), unknownKid)
	sameResponse(t, "old owner's opt-out with the old id", k.do(http.MethodDelete, optinPath(kid, old), ana, nil), unknownKid)
	sameResponse(t, "new owner's opt-in with the old id", k.do(http.MethodPut, optinPath(kid, old), bob, nil), unknownKid)
	wantErr(t, k.do(http.MethodDelete, "/v1/me/push-devices/"+old, ana, nil), http.StatusNotFound, "not_found")
}

func TestNewHandlerRefusesPushWithoutAResolver(t *testing.T) {
	k := newKit(t)
	d := k.deps()
	d.Cfg.AllowFakePush = false
	func() {
		defer func() {
			if r := recover(); r != "httpapi: Web Push needs a resolver" {
				t.Fatalf("recovered %v", r)
			}
		}()
		NewHandler(d)
	}()
	d.Resolver = fakeResolver{}
	NewHandler(d)
	d.Resolver, d.Cfg.AllowFakePush = nil, true
	NewHandler(d)
	d.Push, d.Cfg.AllowFakePush = nil, false
	NewHandler(d)
}

func TestUpsertWithoutAResolverIsAClean500(t *testing.T) {
	k := newKit(t)
	k.Cfg.AllowFakePush = false
	d := k.deps()
	k.Handler = newMux(d, Routes(d))
	wantErr(t, k.putDevice(k.asParent("ana"), deviceBody(testEndpoint, "x")), http.StatusInternalServerError, "internal")
}

func TestPushStateNeedsThePublicKey(t *testing.T) {
	k := newKit(t)
	k.Cfg.VAPIDKey = nil
	k.Handler = NewHandler(k.deps())
	ana := k.asParent("ana")
	rec := k.do(http.MethodGet, "/v1/push", ana, nil)
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"enabled":false}` {
		t.Fatalf("sender without a key: %d %q", rec.Code, rec.Body.String())
	}
	wantErr(t, k.putDevice(ana, deviceBody(testEndpoint, "x")), http.StatusConflict, "push_unavailable")
}

func TestOptins(t *testing.T) {
	k := newKit(t)
	kid, ana, bob := k.trackerKid()
	cid := k.asParent("cid")
	other := k.createKid(cid, nil)
	id := k.mustDevice(ana, testEndpoint)
	bobDev := k.mustDevice(bob, "https://push.example.com/bob")

	unknownKid := k.do(http.MethodPut, optinPath("0190a1b2-0000-7000-8000-000000000000", id), ana, nil)
	for name, rec := range map[string]*httptest.ResponseRecorder{
		"kid without a grant":         k.do(http.MethodPut, optinPath(other, id), ana, nil),
		"clear kid without a grant":   k.do(http.MethodDelete, optinPath(other, id), ana, nil),
		"another parent's device":     k.do(http.MethodPut, optinPath(kid, bobDev), ana, nil),
		"clear another parent's":      k.do(http.MethodDelete, optinPath(kid, bobDev), ana, nil),
		"missing device":              k.do(http.MethodPut, optinPath(kid, "0190a1b2-0000-7000-8000-000000000001"), ana, nil),
		"clear a missing device":      k.do(http.MethodDelete, optinPath(kid, "nope"), ana, nil),
		"unknown kid, clear":          k.do(http.MethodDelete, optinPath("0190a1b2-0000-7000-8000-000000000000", id), ana, nil),
		"unknown kid (the reference)": unknownKid,
	} {
		sameResponse(t, name, rec, unknownKid)
	}
	wantErr(t, unknownKid, http.StatusNotFound, "not_found")

	if rec := k.do(http.MethodPut, optinPath(kid, id), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt in: %d %q", rec.Code, rec.Body.String())
	}
	if rec := k.do(http.MethodPut, optinPath(kid, bobDev), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("caregiver opt in: %d %q", rec.Code, rec.Body.String())
	}
	kids := k.deviceList(ana)[0].(map[string]any)["kids"].([]any)
	if len(kids) != 1 || kids[0] != kid {
		t.Fatalf("kids = %v", kids)
	}
	for range 2 {
		if rec := k.do(http.MethodDelete, optinPath(kid, id), ana, nil); rec.Code != http.StatusNoContent {
			t.Fatalf("opt out: %d %q", rec.Code, rec.Body.String())
		}
	}
	if kids := k.deviceList(ana)[0].(map[string]any)["kids"].([]any); len(kids) != 0 {
		t.Fatalf("after opt out kids = %v", kids)
	}
}

func optedKids(t *testing.T, k *kit, token string) []any {
	t.Helper()
	return k.deviceList(token)[0].(map[string]any)["kids"].([]any)
}

func TestRevokeRemovesOptinsHTTP(t *testing.T) {
	k := newKit(t)
	kid, ana, bob := k.trackerKid()
	dev := k.mustDevice(bob, testEndpoint)
	if rec := k.do(http.MethodPut, optinPath(kid, dev), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt in: %d", rec.Code)
	}
	if rec := k.do(http.MethodDelete, "/v1/kids/"+kid+"/access/"+k.parentID("bob"), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("revoke: %d %q", rec.Code, rec.Body.String())
	}
	if kids := optedKids(t, k, bob); len(kids) != 0 {
		t.Fatalf("after revoke kids = %v", kids)
	}
	k.grant(ana, kid, "bob", "caregiver")
	if kids := optedKids(t, k, bob); len(kids) != 0 {
		t.Fatalf("a re-grant restored the opt-in: %v", kids)
	}
}

func TestLeaveRemovesOptinsHTTP(t *testing.T) {
	k := newKit(t)
	kid, _, bob := k.trackerKid()
	dev := k.mustDevice(bob, testEndpoint)
	if rec := k.do(http.MethodPut, optinPath(kid, dev), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt in: %d", rec.Code)
	}
	if rec := k.do(http.MethodDelete, "/v1/kids/"+kid+"/access/"+k.parentID("bob"), bob, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("leave: %d %q", rec.Code, rec.Body.String())
	}
	if kids := optedKids(t, k, bob); len(kids) != 0 {
		t.Fatalf("after leave kids = %v", kids)
	}
}

func TestPushOff(t *testing.T) {
	k := newKitNoPush(t)
	kid, ana, _ := k.trackerKid()
	p, a := testSubscriptionKeys()
	dev, _, err := k.Store.UpsertDevice(context.Background(), k.parentID("ana"), testEndpoint, p, a, "Old", k.now)
	if err != nil {
		t.Fatal(err)
	}
	second, _, err := k.Store.UpsertDevice(context.Background(), k.parentID("ana"), "https://push.example.com/2", p, a, "Old 2", k.now)
	if err != nil {
		t.Fatal(err)
	}
	if err := k.Store.SetPushOptin(context.Background(), kid, k.parentID("ana"), dev.ID); err != nil {
		t.Fatal(err)
	}
	wantErr(t, k.putDevice(ana, deviceBody(testEndpoint, "x")), http.StatusConflict, "push_unavailable")
	wantErr(t, k.do(http.MethodPatch, "/v1/me/push-devices/"+dev.ID, ana, map[string]any{"label": "y"}), http.StatusConflict, "push_unavailable")
	wantErr(t, k.do(http.MethodPut, optinPath(kid, second.ID), ana, nil), http.StatusConflict, "push_unavailable")
	if list := k.deviceList(ana); len(list) != 2 {
		t.Fatalf("list while off: %v", list)
	}
	if rec := k.do(http.MethodDelete, optinPath(kid, dev.ID), ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("opt out while off: %d %q", rec.Code, rec.Body.String())
	}
	if rec := k.do(http.MethodDelete, "/v1/me/push-devices/"+dev.ID, ana, nil); rec.Code != http.StatusNoContent {
		t.Fatalf("delete while off: %d %q", rec.Code, rec.Body.String())
	}
	if list := k.deviceList(ana); len(list) != 1 || list[0].(map[string]any)["id"] != second.ID {
		t.Fatalf("after delete: %v", list)
	}
	wantErr(t, k.do(http.MethodGet, "/v1/_test/pushes", "", nil), http.StatusNotFound, "not_found")
	for _, rt := range Routes(k.deps()) {
		if rt.Pattern == "/v1/_test/pushes" {
			t.Fatal("the test route is declared while the fake is off")
		}
	}
}
