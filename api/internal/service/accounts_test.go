package service_test

import (
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"google.golang.org/genproto/googleapis/rpc/errdetails"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/testlog"
)

var t0 = time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)

const (
	testOrigin  = "https://example.test"
	testNtfyURL = "http://ntfy:2586"
)

// testVAPIDKey is one P-256 private key per test binary, never the edge's.
var testVAPIDKey = sync.OnceValue(func() string {
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(k.Bytes())
})

// testSettings is the environment newEnv opens the service with: Web Push on with the fake sender, ntfy on and
// provider search on.
func testSettings() map[string]string {
	return map[string]string{
		"INTERNAL_API_TOKEN": internalToken, "PUBLIC_ORIGIN": testOrigin,
		"VAPID_PRIVATE_KEY": testVAPIDKey(), "VAPID_SUBJECT": testOrigin, "HBT_ALLOW_FAKE_PUSH": "1",
		"NTFY_URL": testNtfyURL, "NTFY_TOPIC_PREFIX": "hbt-test", "NPI_SEARCH": "1",
	}
}

// testClock is the service's clock in tests.
type testClock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *testClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *testClock) set(t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = t
}

// registry answers every NPI registry request with status and body, and counts them.
type registry struct {
	mu           sync.Mutex
	status, hits int
	body         string
}

func (r *registry) set(status int, body string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.status, r.body = status, body
}

func (r *registry) RoundTrip(req *http.Request) (*http.Response, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.hits++
	return &http.Response{StatusCode: r.status, Header: http.Header{"Content-Type": {"application/json"}},
		Body: io.NopCloser(strings.NewReader(r.body)), Request: req}, nil
}

const testParentPassword = "a test password, long enough"

// addParent creates a parent as the importer and CreateParent leave one (a kit user holding parent by assignment, with
// a profile and a password) and returns its id.
func (e env) addParent(t *testing.T, username string) string {
	t.Helper()
	ctx := context.Background()
	id, err := local.Create(ctx, e.db, username, testParentPassword, "parent")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.db.Writer().ExecContext(ctx, `INSERT INTO profiles(user_id, display_name, updated_at) VALUES (?, ?, ?)`,
		id, "Name of "+username, t0.Unix()); err != nil {
		t.Fatal(err)
	}
	return id
}

// asParent signs the parent in through the kit's session service, creating the parent first when absent.
func (e env) asParent(t *testing.T, username string) (id, token string) {
	t.Helper()
	ctx := context.Background()
	if err := e.db.Reader().QueryRowContext(ctx, `SELECT id FROM users WHERE username = ?`, username).Scan(&id); err != nil {
		id = e.addParent(t, username)
	}
	return id, e.sessionFor(t, username, testParentPassword)
}

// asAdmin signs in the one admin, creating them first when absent.
func (e env) asAdmin(t *testing.T) (id, token string) {
	t.Helper()
	const username = "root-admin"
	if err := e.db.Reader().QueryRowContext(context.Background(), `SELECT id FROM users WHERE username = ?`, username).Scan(&id); err != nil {
		return e.signIn(t, username, "admin")
	}
	return id, e.sessionFor(t, username, "a test password, long enough")
}

func (e env) sessionFor(t *testing.T, username, password string) string {
	t.Helper()
	req := connect.NewRequest(&identityv1.SignInRequest{Username: username, Password: password, ClientAddress: "192.0.2.1"})
	req.Header().Set("Authorization", "Bearer "+internalToken)
	res, err := e.sessions.SignIn(context.Background(), req)
	if err != nil {
		t.Fatalf("sign in %s: %v", username, err)
	}
	return res.Msg.GetSessionToken()
}

// mustKid creates a kid with the parent as its guardian.
func (e env) mustKid(t *testing.T, guardianID string) string {
	t.Helper()
	k, err := e.rt.Store.CreateKid(context.Background(), model.Kid{Name: "Kid", BirthDate: "2026-01-02", Sex: "female",
		TimeZone: "Europe/Madrid", GrowthSource: "who", ReminderOverdueMinutes: constants.DefaultReminderOverdueMinutes,
		TummyGoalMinutes: constants.DefaultTummyGoalMinutes}, guardianID, t0)
	if err != nil {
		t.Fatal(err)
	}
	return k.ID
}

// count runs a COUNT query with args.
func (e env) count(t *testing.T, q string, args ...any) int {
	t.Helper()
	var n int
	if err := e.db.Reader().QueryRow(q, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// wantCode fails unless err has code.
func wantCode(t *testing.T, what string, err error, code connect.Code) {
	t.Helper()
	if connect.CodeOf(err) != code {
		t.Fatalf("%s: err %v, want %s", what, err, code)
	}
}

// wantRefusal fails unless err is the refusal code with message name, and, when field is set, that field.
func wantRefusal(t *testing.T, what string, err error, code connect.Code, name, field string) {
	t.Helper()
	ce := new(connect.Error)
	if !errors.As(err, &ce) || ce.Code() != code || ce.Message() != name {
		t.Fatalf("%s: err %v, want %s %q", what, err, code, name)
	}
	if field == "" {
		return
	}
	for _, d := range ce.Details() {
		v, derr := d.Value()
		if br, ok := v.(*errdetails.BadRequest); derr == nil && ok && len(br.GetFieldViolations()) == 1 &&
			br.GetFieldViolations()[0].GetField() == field {
			return
		}
	}
	t.Fatalf("%s: err %v names no field %q", what, err, field)
}

// sameError fails unless a and b are the same code and message.
func sameError(t *testing.T, what string, a, b error) {
	t.Helper()
	if a == nil || b == nil || connect.CodeOf(a) != connect.CodeOf(b) || a.Error() != b.Error() {
		t.Fatalf("%s: %v, want the same as %v", what, a, b)
	}
}

// wantNoLeak is testlog.Leaks over the service's log lines: the kit's and this package's fields only.
func wantNoLeak(t *testing.T, log string, banned ...string) {
	t.Helper()
	allowed := []string{"time", "level", "msg", "error", "actor_kind", "actor_id", "action", "target_id", "outcome",
		constants.LogFieldNPIOutcome, constants.LogFieldNPIResults}
	for _, line := range strings.Split(strings.TrimSpace(log), "\n") {
		if line == "" {
			continue
		}
		for _, leak := range testlog.Leaks(line, allowed, banned...) {
			t.Errorf("%s: %s", leak, line)
		}
	}
}
