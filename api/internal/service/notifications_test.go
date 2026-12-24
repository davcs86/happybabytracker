package service_test

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"net/netip"
	"regexp"
	"slices"
	"strings"
	"sync"
	"testing"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/push"
	"github.com/davcs86/happybabytracker/api/internal/service"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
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

func deviceRequest(endpoint, label string) *apiv1.UpsertPushDeviceRequest {
	p, a := testSubscriptionKeys()
	return &apiv1.UpsertPushDeviceRequest{Endpoint: endpoint, Keys: &apiv1.PushKeys{P256Dh: p, Auth: a}, Label: &label}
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

func (e env) putDevice(token string, req *apiv1.UpsertPushDeviceRequest) (*apiv1.UpsertPushDeviceResponse, error) {
	res, err := e.client.UpsertPushDevice(context.Background(), as(token, req))
	if err != nil {
		return nil, err
	}
	return res.Msg, nil
}

func (e env) mustDevice(t *testing.T, token, endpoint string) string {
	t.Helper()
	res, err := e.putDevice(token, deviceRequest(endpoint, "Phone"))
	if err != nil || !res.GetCreated() {
		t.Fatalf("register: %v %v", res, err)
	}
	return res.GetDevice().GetId()
}

func (e env) deviceList(t *testing.T, token string) []*apiv1.PushDevice {
	t.Helper()
	res, err := e.client.ListPushDevices(context.Background(), as(token, &apiv1.ListPushDevicesRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	return res.Msg.GetDevices()
}

func (e env) mustNtfy(t *testing.T, token string) string {
	t.Helper()
	res, err := e.client.EnableNtfy(context.Background(), as(token, &apiv1.EnableNtfyRequest{}))
	if err != nil || !res.Msg.GetCreated() {
		t.Fatalf("ntfy on: %v %v", res, err)
	}
	return res.Msg.GetNtfy().GetTopic()
}

func (e env) ntfyState(t *testing.T, token string) *apiv1.NtfyState {
	t.Helper()
	res, err := e.client.GetNtfyState(context.Background(), as(token, &apiv1.GetNtfyStateRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	return res.Msg.GetNtfy()
}

// noSecrets fails when msg, written as JSON, carries the endpoint, its host or a key.
func noSecrets(t *testing.T, what string, msg proto.Message) {
	t.Helper()
	b, err := protojson.Marshal(msg)
	if err != nil {
		t.Fatal(err)
	}
	p, a := testSubscriptionKeys()
	for _, s := range []string{testEndpoint, "push.example.com", p, a} {
		if strings.Contains(string(b), s) {
			t.Errorf("%s: response carries %q: %s", what, s, b)
		}
	}
}

func TestPushState(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	res, err := e.client.GetPushState(context.Background(), as(ana, &apiv1.GetPushStateRequest{}))
	if err != nil || !res.Msg.GetEnabled() || res.Msg.GetPublicKey() == "" {
		t.Fatalf("on: %v %v", res, err)
	}
	if res.Msg.GetPublicKey() != e.rt.VAPIDPublicKey {
		t.Fatalf("public key %q, want the configured key's", res.Msg.GetPublicKey())
	}
	off := newEnvWith(t, map[string]string{"VAPID_PRIVATE_KEY": "", "VAPID_SUBJECT": "", "HBT_ALLOW_FAKE_PUSH": ""}, service.Options{})
	_, ana = off.asParent(t, "ana")
	res, err = off.client.GetPushState(context.Background(), as(ana, &apiv1.GetPushStateRequest{}))
	if err != nil || res.Msg.GetEnabled() || res.Msg.GetPublicKey() != "" {
		t.Fatalf("off: %v %v", res, err)
	}
}

func TestUpsertDevice(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	res, err := e.putDevice(ana, deviceRequest(testEndpoint, "  Phone  "))
	if err != nil {
		t.Fatal(err)
	}
	noSecrets(t, "create", res)
	dev := res.GetDevice()
	if !res.GetCreated() || dev.GetLabel() != "Phone" || !dev.GetCreatedAt().AsTime().Equal(t0) || len(dev.GetKids()) != 0 {
		t.Fatalf("device = %v", res)
	}

	p, a := testSubscriptionKeys()
	raw, _ := base64.RawURLEncoding.DecodeString(p)
	rawAuth, _ := base64.RawURLEncoding.DecodeString(a)
	tablet := "Tablet"
	padded := &apiv1.UpsertPushDeviceRequest{Endpoint: testEndpoint, Label: &tablet,
		Keys: &apiv1.PushKeys{P256Dh: base64.StdEncoding.EncodeToString(raw), Auth: base64.StdEncoding.EncodeToString(rawAuth)}}
	again, err := e.putDevice(ana, padded)
	if err != nil || again.GetCreated() || again.GetDevice().GetId() != dev.GetId() || again.GetDevice().GetLabel() != "Tablet" {
		t.Fatalf("re-send: %v %v", again, err)
	}
	noSecrets(t, "re-send", again)
	var gotP, gotA string
	if err := e.db.Reader().QueryRow(`SELECT p256dh, auth FROM push_subscriptions WHERE id = ?`, dev.GetId()).Scan(&gotP, &gotA); err != nil {
		t.Fatal(err)
	}
	if gotP != p || gotA != a {
		t.Fatalf("stored keys %q %q are not canonical unpadded base64url", gotP, gotA)
	}
	list, err := e.client.ListPushDevices(context.Background(), as(ana, &apiv1.ListPushDevicesRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	noSecrets(t, "list", list.Msg)
	laptop := "Laptop"
	rename, err := e.client.RenamePushDevice(context.Background(), as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: dev.GetId(), Label: &laptop}))
	if err != nil || rename.Msg.GetDevice().GetLabel() != "Laptop" {
		t.Fatalf("rename: %v %v", rename, err)
	}
	noSecrets(t, "rename", rename.Msg)
	wantNoLeak(t, e.log.String(), testEndpoint, "push.example.com", p, a, base64.StdEncoding.EncodeToString(raw))
}

// An upsert without a label names a new device DefaultPushLabel and keeps a known device's name.
func TestUpsertDeviceWithoutALabel(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	req := deviceRequest(testEndpoint, "")
	req.Label = nil
	res, err := e.putDevice(ana, req)
	if err != nil || !res.GetCreated() || res.GetDevice().GetLabel() != constants.DefaultPushLabel {
		t.Fatalf("create without a label: %v %v", res, err)
	}
	id := res.GetDevice().GetId()
	kitchen := "Kitchen"
	if _, err := e.client.RenamePushDevice(context.Background(), as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: id, Label: &kitchen})); err != nil {
		t.Fatal(err)
	}
	again, err := e.putDevice(ana, req)
	if err != nil || again.GetCreated() || again.GetDevice().GetId() != id || again.GetDevice().GetLabel() != "Kitchen" {
		t.Fatalf("unset label: %v %v", again, err)
	}
}

func TestDeviceMovesToTheParentWhoRegistersIt(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	_, bob := e.asParent(t, "bob")
	kid := e.mustKid(t, anaID)
	old := e.mustDevice(t, ana, testEndpoint)
	if err := e.rt.Store.SetPushOptin(ctx, kid, anaID, old); err != nil {
		t.Fatal(err)
	}
	fresh, err := e.putDevice(bob, deviceRequest("https://push.example.com/fresh", "Bob's"))
	if err != nil {
		t.Fatal(err)
	}
	moved, err := e.putDevice(bob, deviceRequest(testEndpoint, "Bob's"))
	if err != nil || !moved.GetCreated() || !fresh.GetCreated() || moved.GetDevice().GetId() == old {
		t.Fatalf("move: %v %v (old id %s)", moved, err, old)
	}
	if len(moved.GetDevice().GetKids()) != 0 {
		t.Fatalf("the move carried ana's opt-in: %v", moved)
	}
	if list := e.deviceList(t, ana); len(list) != 0 {
		t.Fatalf("old owner still lists %v", list)
	}
	if list := e.deviceList(t, bob); len(list) != 2 {
		t.Fatalf("new owner lists %v", list)
	}
	_, missing := e.client.DeletePushDevice(ctx, as(ana, &apiv1.DeletePushDeviceRequest{DeviceId: old}))
	wantCode(t, "delete the moved device", missing, connect.CodeNotFound)
}

func TestEndpointCanonicalised(t *testing.T) {
	for in, want := range map[string]string{
		"https://H.Example.org.:443/x?A=B%2F": "https://h.example.org/x?A=B%2F",
		"https://h.example.org/X/Y?q=Z#f":     "https://h.example.org/X/Y?q=Z#f",
		"https://PUSH.example.org:443":        "https://push.example.org",
		"https://push.example.org.?a":         "https://push.example.org?a",
		"HTTPS://H.Example.org../x":           "https://h.example.org/x",
		"HtTpS://h.example.org:443/x":         "https://h.example.org/x",
	} {
		if got := service.CanonicalEndpoint(in); got != want {
			t.Errorf("%s: %s, want %s", in, got, want)
		}
	}
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	_, ben := e.asParent(t, "ben")
	first, err := e.putDevice(ana, deviceRequest("https://H.Example.org.:443/x?A=B%2F", "x"))
	if err != nil {
		t.Fatal(err)
	}
	again, err := e.putDevice(ana, deviceRequest("https://h.example.org/x?A=B%2F", "y"))
	if err != nil || !first.GetCreated() || again.GetCreated() || again.GetDevice().GetId() != first.GetDevice().GetId() {
		t.Fatalf("same binding: %v / %v %v", first, again, err)
	}
	var stored string
	if err := e.db.Reader().QueryRow(`SELECT endpoint FROM push_subscriptions WHERE id = ?`, first.GetDevice().GetId()).Scan(&stored); err != nil {
		t.Fatal(err)
	}
	if stored != "https://h.example.org/x?A=B%2F" {
		t.Fatalf("stored %q", stored)
	}
	if res, err := e.putDevice(ana, deviceRequest("https://h.example.org/X?A=B%2F", "z")); err != nil || !res.GetCreated() {
		t.Fatalf("the path is case-sensitive: %v %v", res, err)
	}
	if res, err := e.putDevice(ben, deviceRequest("https://h.EXAMPLE.org.:443/x?A=B%2F", "b")); err != nil || !res.GetCreated() {
		t.Fatalf("move by a variant: %v %v", res, err)
	}
	if list := e.deviceList(t, ana); len(list) != 1 {
		t.Fatalf("a variant made a second binding: %v", list)
	}
	upper, err := e.putDevice(ana, deviceRequest("HTTPS://H.Example.org/x?A=B%2F", "u"))
	if err != nil || !upper.GetCreated() || len(e.deviceList(t, ben)) != 0 || len(e.deviceList(t, ana)) != 2 {
		t.Fatalf("an uppercase scheme must move the binding back: %v %v", upper, err)
	}
	for name, endpoint := range map[string]string{"empty port": "https://h.example.org:/x", "port 8443": "https://h.example.org:8443/x"} {
		_, err := e.putDevice(ana, deviceRequest(endpoint, "x"))
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "endpoint")
	}
}

func TestDeviceCap(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	for i := range constants.PushDevicesPerParent {
		e.mustDevice(t, ana, fmt.Sprintf("https://push.example.com/%d", i))
	}
	_, err := e.putDevice(ana, deviceRequest("https://push.example.com/eleventh", "x"))
	wantRefusal(t, "over the cap", err, connect.CodeResourceExhausted, "limit", "")
	if res, err := e.putDevice(ana, deviceRequest("https://push.example.com/0", "y")); err != nil || res.GetCreated() {
		t.Fatalf("re-send at the cap: %v %v", res, err)
	}
}

func TestDeviceHostileEndpoints(t *testing.T) {
	e := newEnvWith(t, map[string]string{"HBT_ALLOW_FAKE_PUSH": ""}, service.Options{Resolver: fakeResolver{
		"push.example.org": {"8.8.8.8"},
		"private.test":     {"10.0.0.1"},
		"loopback.test":    {"127.0.0.1"},
		"linklocal.test":   {"169.254.1.1"},
		"ula.test":         {"fd00::1"},
		"cgnat.test":       {"100.64.0.1"},
		"mixed.test":       {"8.8.8.8", "192.168.1.1"},
		"localhost":        {"8.8.8.8"},
	}})
	if e.rt.Recorder != nil {
		t.Fatal("the fake sender is on without HBT_ALLOW_FAKE_PUSH")
	}
	_, ana := e.asParent(t, "ana")
	for name, endpoint := range map[string]string{
		"http":             "http://push.example.org/x",
		"userinfo":         "https://u:p@push.example.org/x",
		"port 8443":        "https://push.example.org:8443/x",
		"ip literal":       "https://8.8.8.8/x",
		"ipv6 literal":     "https://[2001:4860:4860::8888]/x",
		"localhost":        "https://localhost/x",
		"private":          "https://private.test/x",
		"loopback":         "https://loopback.test/x",
		"link-local":       "https://linklocal.test/x",
		"ula":              "https://ula.test/x",
		"cgnat":            "https://cgnat.test/x",
		"mixed answer":     "https://mixed.test/x",
		"no such host":     "https://nowhere.test/x",
		"over 2048 bytes":  "https://push.example.org/" + strings.Repeat("a", constants.PushEndpointMaxLen),
		"empty":            "",
		"not a url at all": "push.example.org",
	} {
		_, err := e.putDevice(ana, deviceRequest(endpoint, "x"))
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "endpoint")
	}
	if res, err := e.putDevice(ana, deviceRequest("https://push.example.org/ok", "x")); err != nil || !res.GetCreated() {
		t.Fatalf("public endpoint: %v %v", res, err)
	}
	if res, err := e.putDevice(ana, deviceRequest("https://push.example.org:443/ok", "x")); err != nil || res.GetCreated() {
		t.Fatalf("port 443 is the same binding: %v %v", res, err)
	}
}

func TestDeviceFakeModeSkipsDNSButKeepsSyntax(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	if res, err := e.putDevice(ana, deviceRequest("https://unresolvable.invalid/x", "x")); err != nil || !res.GetCreated() {
		t.Fatalf("fake mode resolved: %v %v", res, err)
	}
	for name, endpoint := range map[string]string{"http": "http://push.example.org/x", "ip": "https://127.0.0.1/x"} {
		_, err := e.putDevice(ana, deviceRequest(endpoint, "x"))
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "endpoint")
	}
}

func TestDeviceBadKeysAndLabel(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	p, a := testSubscriptionKeys()
	raw, _ := base64.RawURLEncoding.DecodeString(p)
	compressed := append([]byte{2 + raw[64]&1}, raw[1:33]...)
	invalid := append([]byte{4}, make([]byte, 64)...)
	for name, keys := range map[string]*apiv1.PushKeys{
		"compressed p256dh": {P256Dh: base64.RawURLEncoding.EncodeToString(compressed), Auth: a},
		"invalid point":     {P256Dh: base64.RawURLEncoding.EncodeToString(invalid), Auth: a},
		"not base64":        {P256Dh: "!!!", Auth: a},
		"auth 15 bytes":     {P256Dh: p, Auth: base64.RawURLEncoding.EncodeToString(make([]byte, 15))},
		"auth 17 bytes":     {P256Dh: p, Auth: base64.RawURLEncoding.EncodeToString(make([]byte, 17))},
		"no auth":           {P256Dh: p},
		"no p256dh":         {Auth: a},
		"unset":             nil,
	} {
		x := "x"
		_, err := e.putDevice(ana, &apiv1.UpsertPushDeviceRequest{Endpoint: testEndpoint, Keys: keys, Label: &x})
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "keys")
		if err != nil && (strings.Contains(err.Error(), p) || strings.Contains(err.Error(), a)) {
			t.Errorf("%s: the refusal carries a key: %v", name, err)
		}
	}
	for name, label := range map[string]string{
		"41": strings.Repeat("é", constants.PushLabelMaxLen+1), "empty": "", "blank": "   ",
	} {
		_, err := e.putDevice(ana, deviceRequest(testEndpoint, label))
		wantRefusal(t, name, err, connect.CodeInvalidArgument, "invalid", "label")
	}
	res, err := e.putDevice(ana, deviceRequest(testEndpoint, strings.Repeat("é", constants.PushLabelMaxLen)))
	if err != nil || !res.GetCreated() {
		t.Fatalf("40 characters: %v %v", res, err)
	}
	id := res.GetDevice().GetId()
	long := strings.Repeat("a", constants.PushLabelMaxLen+1)
	_, err = e.client.RenamePushDevice(ctx, as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: id, Label: &long}))
	wantRefusal(t, "rename 41", err, connect.CodeInvalidArgument, "invalid", "label")
	_, err = e.client.RenamePushDevice(ctx, as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: id}))
	wantRefusal(t, "rename unset", err, connect.CodeInvalidArgument, "invalid", "label")
}

func TestDeviceOfAnotherParentIsNotFound(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	_, ben := e.asParent(t, "ben")
	theirs := e.mustDevice(t, ben, testEndpoint)
	mine := "mine"
	_, missing := e.client.DeletePushDevice(ctx, as(ana, &apiv1.DeletePushDeviceRequest{DeviceId: "0190a1b2-0000-7000-8000-000000000000"}))
	wantCode(t, "delete a missing device", missing, connect.CodeNotFound)
	_, err := e.client.DeletePushDevice(ctx, as(ana, &apiv1.DeletePushDeviceRequest{DeviceId: theirs}))
	sameError(t, "delete theirs", err, missing)
	_, err = e.client.RenamePushDevice(ctx, as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: theirs, Label: &mine}))
	sameError(t, "rename theirs", err, missing)
	_, err = e.client.RenamePushDevice(ctx, as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: "nope", Label: &mine}))
	sameError(t, "rename missing", err, missing)
	if list := e.deviceList(t, ben); len(list) != 1 || list[0].GetLabel() != "Phone" {
		t.Fatalf("their device changed: %v", list)
	}
}

func TestPushOff(t *testing.T) {
	e := newEnvWith(t, map[string]string{"VAPID_PRIVATE_KEY": "", "VAPID_SUBJECT": "", "HBT_ALLOW_FAKE_PUSH": ""}, service.Options{})
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	kid := e.mustKid(t, anaID)
	p, a := testSubscriptionKeys()
	dev, _, err := e.rt.Store.UpsertDevice(ctx, anaID, testEndpoint, p, a, "Old", t0)
	if err != nil {
		t.Fatal(err)
	}
	second, _, err := e.rt.Store.UpsertDevice(ctx, anaID, "https://push.example.com/2", p, a, "Old 2", t0)
	if err != nil {
		t.Fatal(err)
	}
	if err := e.rt.Store.SetPushOptin(ctx, kid, anaID, dev.ID); err != nil {
		t.Fatal(err)
	}
	_, err = e.putDevice(ana, deviceRequest(testEndpoint, "x"))
	wantRefusal(t, "upsert while off", err, connect.CodeFailedPrecondition, "push_unavailable", "")
	y := "y"
	_, err = e.client.RenamePushDevice(ctx, as(ana, &apiv1.RenamePushDeviceRequest{DeviceId: dev.ID, Label: &y}))
	wantRefusal(t, "rename while off", err, connect.CodeFailedPrecondition, "push_unavailable", "")
	wantRefusal(t, "opt in while off", e.setPushOptin(ana, kid, second.ID), connect.CodeFailedPrecondition, "push_unavailable", "")
	if list := e.deviceList(t, ana); len(list) != 2 {
		t.Fatalf("list while off: %v", list)
	}
	if err := e.clearPushOptin(ana, kid, dev.ID); err != nil {
		t.Fatalf("opt out while off: %v", err)
	}
	if _, err := e.client.DeletePushDevice(ctx, as(ana, &apiv1.DeletePushDeviceRequest{DeviceId: dev.ID})); err != nil {
		t.Fatalf("delete while off: %v", err)
	}
	if list := e.deviceList(t, ana); len(list) != 1 || list[0].GetId() != second.ID {
		t.Fatalf("after delete: %v", list)
	}
	if e.rt.Recorder != nil || e.rt.Push != nil {
		t.Fatal("a sender is wired while Web Push is off")
	}
}

// TestFakeSenderRecordsInProcess replaces GET /v1/_test/pushes: under HBT_ALLOW_FAKE_PUSH the runtime's sender is a
// recorder that tests read in process; no route or RPC serves it.
func TestFakeSenderRecordsInProcess(t *testing.T) {
	e := newEnv(t)
	if e.rt.Recorder == nil || e.rt.Push != push.Sender(e.rt.Recorder) {
		t.Fatal("HBT_ALLOW_FAKE_PUSH=1 did not put the recorder in place of the sender")
	}
	p, a := testSubscriptionKeys()
	payload := []byte(`{"v":1,"category":"medication","kid":"k1","title":"Medication due","path":"/kids/k1/medication","tag":"reminder-r1"}`)
	res := e.rt.Push.Send(context.Background(), push.Subscription{ID: "dev-1", Endpoint: testEndpoint, P256dh: p, Auth: a},
		push.Message{Payload: payload, TTL: constants.PushTTLMax, Topic: "r1"})
	if res.Outcome != push.Sent {
		t.Fatalf("recorder: %+v", res)
	}
	sends := e.rt.Recorder.Sends()
	if len(sends) != 1 || sends[0].Device != "dev-1" || string(sends[0].Payload) != string(payload) || sends[0].TTLSeconds != 3600 ||
		sends[0].Urgency != "high" || sends[0].Topic != "r1" {
		t.Fatalf("sends = %+v", sends)
	}
	real := newEnvWith(t, map[string]string{"HBT_ALLOW_FAKE_PUSH": ""}, service.Options{Resolver: fakeResolver{}})
	if real.rt.Recorder != nil || real.rt.Push == nil {
		t.Fatal("without HBT_ALLOW_FAKE_PUSH the sender is not the real one")
	}
}

var testTopicRE = regexp.MustCompile(`^hbt-test-[0-9A-Za-z]{22}$`)

func TestNtfyStateAndTurnOn(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	got := e.ntfyState(t, ana)
	if !got.GetEnabled() || got.GetHasTopic() || got.GetServer() != testNtfyURL || got.Topic != nil || len(got.GetKids()) != 0 {
		t.Fatalf("before on: %v", got)
	}
	on, err := e.client.EnableNtfy(ctx, as(ana, &apiv1.EnableNtfyRequest{}))
	if err != nil || !on.Msg.GetCreated() || !on.Msg.GetNtfy().GetHasTopic() {
		t.Fatalf("on: %v %v", on, err)
	}
	topic := on.Msg.GetNtfy().GetTopic()
	if !testTopicRE.MatchString(topic) {
		t.Fatalf("topic %q is not <prefix>-<22 base62>", topic)
	}
	again, err := e.client.EnableNtfy(ctx, as(ana, &apiv1.EnableNtfyRequest{}))
	if err != nil || again.Msg.GetCreated() || again.Msg.GetNtfy().GetTopic() != topic {
		t.Fatalf("on again: %v %v", again, err)
	}
	if got := e.ntfyState(t, ana); got.GetTopic() != topic || !got.GetHasTopic() {
		t.Fatalf("state after on: %v", got)
	}
}

func TestNtfyServerPrefersThePublicURL(t *testing.T) {
	e := newEnvWith(t, map[string]string{"NTFY_PUBLIC_URL": "https://ntfy.example.org"}, service.Options{})
	_, ana := e.asParent(t, "ana")
	if got := e.ntfyState(t, ana); got.GetServer() != "https://ntfy.example.org" {
		t.Fatalf("server = %v", got.GetServer())
	}
}

func TestNtfyRegenerateKeepsOptins(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	kid := e.mustKid(t, anaID)
	_, err := e.client.RegenerateNtfyTopic(ctx, as(ana, &apiv1.RegenerateNtfyTopicRequest{}))
	wantCode(t, "regenerate without a topic", err, connect.CodeNotFound)
	first := e.mustNtfy(t, ana)
	if err := e.rt.Store.SetNtfyOptin(ctx, kid, anaID); err != nil {
		t.Fatal(err)
	}
	res, err := e.client.RegenerateNtfyTopic(ctx, as(ana, &apiv1.RegenerateNtfyTopicRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	got := res.Msg.GetNtfy()
	if got.GetTopic() == first || !testTopicRE.MatchString(got.GetTopic()) {
		t.Fatal("regenerate kept or broke the topic")
	}
	if !slices.Equal(got.GetKids(), []string{kid}) {
		t.Fatalf("kids after regenerate = %v", got.GetKids())
	}
	if e.ntfyState(t, ana).GetTopic() == first {
		t.Fatal("old topic still shown")
	}
}

func TestNtfyOffDeletesTopicAndOptins(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	kid := e.mustKid(t, anaID)
	e.mustNtfy(t, ana)
	if err := e.rt.Store.ClearNtfyOptin(ctx, kid, anaID); err != nil {
		t.Fatal(err)
	}
	if _, err := e.client.DeleteNtfyTopic(ctx, as(ana, &apiv1.DeleteNtfyTopicRequest{})); err != nil {
		t.Fatal(err)
	}
	_, err := e.client.DeleteNtfyTopic(ctx, as(ana, &apiv1.DeleteNtfyTopicRequest{}))
	wantCode(t, "delete twice", err, connect.CodeNotFound)
	if got := e.ntfyState(t, ana); got.Topic != nil || len(got.GetKids()) != 0 {
		t.Fatalf("after off: %v", got)
	}
	e.mustNtfy(t, ana)
	if kids := e.ntfyState(t, ana).GetKids(); !slices.Equal(kids, []string{kid}) {
		t.Fatalf("kids of a new topic = %v, want every kid", kids)
	}
}

func TestNtfyTopicOfAnotherParent(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	_, bob := e.asParent(t, "bob")
	kid := e.mustKid(t, anaID)
	topic := e.mustNtfy(t, ana)
	if err := e.rt.Store.SetNtfyOptin(ctx, kid, anaID); err != nil {
		t.Fatal(err)
	}
	if got := e.ntfyState(t, bob); got.Topic != nil || len(got.GetKids()) != 0 {
		t.Fatalf("bob sees: %v", got)
	}
	_, missing := e.client.DeleteNtfyTopic(ctx, as(bob, &apiv1.DeleteNtfyTopicRequest{}))
	wantCode(t, "bob deletes", missing, connect.CodeNotFound)
	_, err := e.client.RegenerateNtfyTopic(ctx, as(bob, &apiv1.RegenerateNtfyTopicRequest{}))
	sameError(t, "regenerate without a topic", err, missing)
	if e.mustNtfy(t, bob) == topic {
		t.Fatal("two parents share a topic")
	}
	if _, err := e.client.RegenerateNtfyTopic(ctx, as(bob, &apiv1.RegenerateNtfyTopicRequest{})); err != nil {
		t.Fatal(err)
	}
	if _, err := e.client.DeleteNtfyTopic(ctx, as(bob, &apiv1.DeleteNtfyTopicRequest{})); err != nil {
		t.Fatal(err)
	}
	if got := e.ntfyState(t, ana); got.GetTopic() != topic || !slices.Equal(got.GetKids(), []string{kid}) {
		t.Fatalf("bob's writes touched ana's topic: %v", got)
	}
	list, err := e.client.ListPushDevices(ctx, as(bob, &apiv1.ListPushDevicesRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if b, _ := protojson.Marshal(list.Msg); strings.Contains(string(b), topic) {
		t.Error("bob's devices show ana's topic")
	}
}

func TestNtfyOff(t *testing.T) {
	e := newEnvWith(t, map[string]string{"NTFY_URL": "", "NTFY_TOPIC_PREFIX": ""}, service.Options{})
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	kid := e.mustKid(t, anaID)
	if got := e.ntfyState(t, ana); !proto.Equal(got, &apiv1.NtfyState{}) {
		t.Fatalf("state while off without a topic: %v", got)
	}
	if _, _, err := e.rt.Store.SetNtfyTopic(ctx, anaID, "hbt-old", false, t0); err != nil {
		t.Fatal(err)
	}
	if err := e.rt.Store.SetNtfyOptin(ctx, kid, anaID); err != nil {
		t.Fatal(err)
	}
	if got := e.ntfyState(t, ana); !proto.Equal(got, &apiv1.NtfyState{HasTopic: true}) {
		t.Fatalf("state while off with a topic: %v", got)
	}
	_, err := e.client.EnableNtfy(ctx, as(ana, &apiv1.EnableNtfyRequest{}))
	wantRefusal(t, "on while off", err, connect.CodeFailedPrecondition, "ntfy_unavailable", "")
	_, err = e.client.RegenerateNtfyTopic(ctx, as(ana, &apiv1.RegenerateNtfyTopicRequest{}))
	wantRefusal(t, "regenerate while off", err, connect.CodeFailedPrecondition, "ntfy_unavailable", "")
	wantRefusal(t, "opt in while off", e.setNtfyOptin(ana, kid), connect.CodeFailedPrecondition, "ntfy_unavailable", "")
	if err := e.clearNtfyOptin(ana, kid); err != nil {
		t.Fatalf("opt out while off: %v", err)
	}
	if _, err := e.client.DeleteNtfyTopic(ctx, as(ana, &apiv1.DeleteNtfyTopicRequest{})); err != nil {
		t.Fatalf("off while off: %v", err)
	}
	if got := e.ntfyState(t, ana); !proto.Equal(got, &apiv1.NtfyState{}) {
		t.Fatalf("state while off after the delete: %v", got)
	}
}

func TestNtfyIndependentOfWebPush(t *testing.T) {
	e := newEnvWith(t, map[string]string{"VAPID_PRIVATE_KEY": "", "VAPID_SUBJECT": "", "HBT_ALLOW_FAKE_PUSH": ""}, service.Options{})
	_, ana := e.asParent(t, "ana")
	if !e.ntfyState(t, ana).GetEnabled() {
		t.Fatal("ntfy off with Web Push off")
	}
	e = newEnvWith(t, map[string]string{"NTFY_URL": "", "NTFY_TOPIC_PREFIX": ""}, service.Options{})
	_, ana = e.asParent(t, "ana")
	res, err := e.client.GetPushState(context.Background(), as(ana, &apiv1.GetPushStateRequest{}))
	if err != nil || !res.Msg.GetEnabled() {
		t.Fatalf("Web Push off with ntfy off: %v %v", res, err)
	}
}

func TestNtfyTopicNeverLogged(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	anaID, ana := e.asParent(t, "ana")
	kid := e.mustKid(t, anaID)
	topic := e.mustNtfy(t, ana)
	e.ntfyState(t, ana)
	if err := e.setNtfyOptin(ana, kid); err != nil {
		t.Fatal(err)
	}
	if err := e.clearNtfyOptin(ana, kid); err != nil {
		t.Fatal(err)
	}
	res, err := e.client.RegenerateNtfyTopic(ctx, as(ana, &apiv1.RegenerateNtfyTopicRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	next := res.Msg.GetNtfy().GetTopic()
	if _, err := e.client.DeleteNtfyTopic(ctx, as(ana, &apiv1.DeleteNtfyTopicRequest{})); err != nil {
		t.Fatal(err)
	}
	random := func(s string) string { return strings.TrimPrefix(s, "hbt-test-") }
	wantNoLeak(t, e.log.String(), topic, random(topic), next, random(next))
}
