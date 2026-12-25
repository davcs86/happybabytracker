package kidapi

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/ntfy"
	"github.com/davcs86/happybabytracker/api/internal/store"
	"github.com/davcs86/happybabytracker/api/internal/testlog"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
	"github.com/davcs86/happybabytracker/gen/happybabytracker/v1/happybabytrackerv1connect"
)

const (
	testInternalToken = "internal-token-0123456789abcdef0123456789abcdef"
	testAdminUser     = "root-admin"
	testAdminPass     = "admin-pass-0123456789"
	testParentPass    = "parent pass 12345"
	testNtfyURL       = "http://ntfy:2586"
	kindParent        = "parent"
)

var t0 = time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)

// One real hash per test binary; every seeded parent shares it.
var testHash = sync.OnceValue(func() string {
	h, err := auth.HashPassword(testParentPass)
	if err != nil {
		panic(err)
	}
	return h
})

// One real admin hash per test binary; every kit's admin shares it.
var testAdminHash = sync.OnceValue(func() string {
	h, err := auth.HashAdminPassword(testAdminPass)
	if err != nil {
		panic(err)
	}
	return h
})

// kit serves the RPCs behind the kit's real chain over a store, with the clock at now.
type kit struct {
	t        *testing.T
	adminID  string
	Store    *store.Store
	Cfg      config.Config
	PushOn   bool
	Log      *bytes.Buffer
	Handler  http.Handler // the routes straight to their handlers (legacyHandler)
	now      time.Time
	key      string // the Idempotency-Key that do sends, if any
	srv      *httptest.Server
	sessions *session.Manager
}

// migratedDB is a store migrated once per test binary; a kit opens a copy, so no kit pays for the migrations.
var migratedDB = sync.OnceValues(func() (string, error) {
	dir, err := os.MkdirTemp("", "happybabytracker-kidapi-")
	if err != nil {
		return "", err
	}
	s, err := store.Open(dir)
	if err != nil {
		return "", err
	}
	return dir, s.Close()
})

func TestMain(m *testing.M) {
	code := m.Run()
	if dir, err := migratedDB(); err == nil {
		os.RemoveAll(dir)
	}
	os.Exit(code)
}

func newKit(t *testing.T) *kit {
	t.Helper()
	tmpl, err := migratedDB()
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	files, err := os.ReadDir(tmpl)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range files {
		b, err := os.ReadFile(filepath.Join(tmpl, f.Name()))
		if err == nil {
			err = os.WriteFile(filepath.Join(dir, f.Name()), b, 0o600)
		}
		if err != nil {
			t.Fatal(err)
		}
	}
	s, err := store.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	return newKitWith(t, s)
}

func newKitWith(t *testing.T, s *store.Store) *kit {
	t.Helper()
	t.Cleanup(func() { s.Close() })
	k := &kit{t: t, Store: s, Log: &bytes.Buffer{}, now: t0, PushOn: true,
		Cfg: config.Config{InternalAPIToken: testInternalToken, PublicOrigin: "https://example.test", AuthMode: config.AuthLocal}}
	k.Cfg.Ntfy, k.Cfg.NtfyEnabled = ntfy.Config{URL: testNtfyURL, TopicPrefix: "hbt-test"}, true
	internal, err := rpc.InternalTokenAuthenticator(testInternalToken)
	if err != nil {
		t.Fatal(err)
	}
	if k.sessions, err = session.NewManager(s.DB(), internal, 24*time.Hour); err != nil {
		t.Fatal(err)
	}
	k.start()
	k.Handler = k.legacyHandler()
	k.seedAdmin()
	return k
}

// start serves the API with k's settings; a kit serves one server at a time.
func (k *kit) start() {
	k.t.Helper()
	if k.srv != nil {
		k.srv.Close()
	}
	internal, err := rpc.InternalTokenAuthenticator(testInternalToken)
	if err != nil {
		k.t.Fatal(err)
	}
	// The chain's one line per call and the service's own lines share the log, as in serve.
	log := slog.New(slog.NewJSONHandler(k.Log, nil))
	chain := rpc.NewHandler(maps.Clone(apiv1.Methods), []rpc.Authenticator{internal, k.sessions},
		acl.NewAuthorizer(k.Store.DB(), k.Store.Roles()), rpc.WithLogger(log))
	mux := http.NewServeMux()
	mux.Handle(happybabytrackerv1connect.NewHappybabytrackerServiceHandler(server{API: New(k.deps(), log)}, chain))
	k.srv = httptest.NewServer(mux)
	k.t.Cleanup(k.srv.Close)
}

// server is the service as the kid RPCs implement it; the other methods are not served here.
type server struct {
	*API
	unserved
}

type unserved struct {
	happybabytrackerv1connect.UnimplementedHappybabytrackerServiceHandler
}

// seedAdmin creates testAdminUser unless the store already holds an admin.
func (k *kit) seedAdmin() {
	k.t.Helper()
	ctx := context.Background()
	ok, err := k.Store.HasAdmin(ctx)
	if err != nil {
		k.t.Fatal(err)
	}
	var a model.Admin
	if ok {
		a, _, err = k.Store.AdminByUsername(ctx, testAdminUser)
	} else {
		a, err = k.Store.CreateFirstAdmin(ctx, testAdminUser, testAdminHash(), k.now)
	}
	if err != nil {
		k.t.Fatal(err)
	}
	k.adminID = a.ID
}

// newKitNoPush is the kit with neither VAPID variable set: Web Push off.
func newKitNoPush(t *testing.T) *kit {
	t.Helper()
	k := newKit(t)
	k.PushOn = false
	k.start()
	return k
}

func (k *kit) clock() time.Time { return k.now }

func (k *kit) deps() Deps {
	return Deps{Store: k.Store, Cfg: k.Cfg, Now: k.clock, PushOn: k.PushOn}
}

// addParent creates a parent with the shared test password; the username must already be normalised.
func (k *kit) addParent(username string) model.Parent {
	k.t.Helper()
	p, err := k.Store.CreateParent(context.Background(), username, "Name of "+username, k.now)
	if err != nil {
		k.t.Fatal(err)
	}
	if err := k.Store.SetPassword(context.Background(), p.ID, testHash(), "", k.now); err != nil {
		k.t.Fatal(err)
	}
	return p
}

// asAdmin returns a session token of the admin.
func (k *kit) asAdmin() string {
	k.t.Helper()
	return k.seedSession(k.adminID)
}

// asParent returns a session token of the parent, creating the parent first when it does not exist.
func (k *kit) asParent(username string) string {
	k.t.Helper()
	p, _, err := k.Store.ParentByUsername(context.Background(), username)
	if err == store.ErrNotFound {
		p = k.addParent(username)
	} else if err != nil {
		k.t.Fatal(err)
	}
	return k.seedSession(p.ID)
}

// seedSession is a kit session of userID, as the UI server holds after a sign-in.
func (k *kit) seedSession(userID string) string {
	k.t.Helper()
	token, _, err := k.sessions.Create(context.Background(), userID, "local")
	if err != nil {
		k.t.Fatal(err)
	}
	return token
}

// newReq returns a request on a legacy route carrying the internal token and, when body is not nil, a JSON body.
func (k *kit) newReq(method, path string, body any) *http.Request {
	k.t.Helper()
	var rd *bytes.Reader
	switch b := body.(type) {
	case nil:
		rd = bytes.NewReader(nil)
	case string:
		rd = bytes.NewReader([]byte(b))
	default:
		raw, err := json.Marshal(b)
		if err != nil {
			k.t.Fatal(err)
		}
		rd = bytes.NewReader(raw)
	}
	r := httptest.NewRequest(method, path, rd)
	r.Header.Set("Authorization", "Bearer "+testInternalToken)
	return r
}

func bodyMap(t *testing.T, rec *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var m map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &m); err != nil {
		t.Fatalf("body %q is not a JSON object: %v", rec.Body.String(), err)
	}
	return m
}

func wantErr(t *testing.T, rec *httptest.ResponseRecorder, status int, code string) {
	t.Helper()
	want := `{"error":"` + code + `"}`
	if rec.Code != status || strings.TrimSpace(rec.Body.String()) != want {
		t.Fatalf("got %d %q, want %d %s", rec.Code, rec.Body.String(), status, want)
	}
}

func keys(m map[string]any) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

func sameKeys(t *testing.T, got map[string]any, want ...string) {
	t.Helper()
	if len(got) != len(want) {
		t.Fatalf("keys = %v, want %v", keys(got), want)
	}
	for _, w := range want {
		if _, ok := got[w]; !ok {
			t.Fatalf("keys = %v, want %v", keys(got), want)
		}
	}
}

// allowedLogFields are the keys the chain's line per call and the service's own lines may carry.
var allowedLogFields = []string{"time", "level", "msg", "trace_id", "procedure", "code", "duration_ms", "principal", "user_id", "route", constants.LogFieldCause, constants.LogFieldOutcomeGrowth,
	constants.LogFieldOutcomeVaccinations, constants.LogFieldOutcomeMedications}

// logLeaks is testlog.Leaks with this package's allowlist; the chain's trace_id and user_id are random ids.
func logLeaks(line string, banned ...string) []string {
	var fields map[string]any
	if json.Unmarshal([]byte(line), &fields) == nil {
		for _, random := range []string{"trace_id", "user_id"} {
			if _, ok := fields[random]; ok {
				fields[random] = ""
			}
		}
		if b, err := json.Marshal(fields); err == nil {
			line = string(b)
		}
	}
	return testlog.Leaks(line, allowedLogFields, banned...)
}

// wantCleanLog checks that log holds want lines and that none of them leaks.
func wantCleanLog(t *testing.T, log string, want int, banned ...string) {
	t.Helper()
	lines := strings.Split(strings.TrimSpace(log), "\n")
	if strings.TrimSpace(log) == "" {
		lines = nil
	}
	if len(lines) != want {
		t.Fatalf("%d log lines, want %d:\n%s", len(lines), want, log)
	}
	for _, line := range lines {
		for _, leak := range logLeaks(line, banned...) {
			t.Errorf("%s: %s", leak, line)
		}
	}
}
func rawDB(t *testing.T, dir string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+filepath.Join(dir, "happybabytracker.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

func fileKit(t *testing.T) (*kit, *sql.DB) {
	t.Helper()
	dir := t.TempDir()
	s, err := store.Open(dir)
	if err != nil {
		t.Fatal(err)
	}
	return newKitWith(t, s), rawDB(t, dir)
}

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
