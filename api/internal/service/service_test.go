package service_test

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/app"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"
	"github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1/identityv1connect"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"github.com/davcs86/homelab-tenant-kit/go/identity/sessionsvc"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/service"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
	"github.com/davcs86/happybabytracker/api/internal/store/storetest"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
	apiv1connect "github.com/davcs86/happybabytracker/gen/happybabytracker/v1/happybabytrackerv1connect"
)

const internalToken = "test-internal-token-0123456789abcdef"

type env struct {
	db       *kitstore.DB
	sessions identityv1connect.SessionServiceClient
	client   apiv1connect.HappybabytrackerServiceClient
	log      *syncBuffer
	rt       *service.Runtime
	clock    *testClock
	registry *registry
}

// syncBuffer collects the service's log lines; the server writes them on its own goroutines.
type syncBuffer struct {
	mu sync.Mutex
	b  bytes.Buffer
}

func (s *syncBuffer) Write(p []byte) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.Write(p)
}

func (s *syncBuffer) String() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.b.String()
}

// newEnv serves the service and the kit's session service behind the kit's real chain over a fresh,
// migrated database, the service opened with testSettings.
func newEnv(t *testing.T) env { return newEnvWith(t, nil, service.Options{}) }

// newEnvWith is newEnv with settings over testSettings (an empty value unsets one) and o; o's unset clock and NPI
// transport are the env's, so no test reaches the real registry.
func newEnvWith(t *testing.T, settings map[string]string, o service.Options) env {
	t.Helper()
	ctx := context.Background()
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: storetest.Migrated(t, t.TempDir(), "test"), Name: "test"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := migrations.Run(ctx, db, testRoles(t)); err != nil {
		t.Fatal(err)
	}
	return newEnvOn(t, db, settings, o)
}

func testRoles(t *testing.T) acl.RoleSet {
	t.Helper()
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	return roles
}

// newEnvOn is newEnvWith over db, an open and migrated database: a second env on one database is the service
// restarted with other settings.
func newEnvOn(t *testing.T, db *kitstore.DB, settings map[string]string, o service.Options) env {
	t.Helper()
	ctx := context.Background()
	roles := testRoles(t)
	internal, err := rpc.InternalTokenAuthenticator(internalToken)
	if err != nil {
		t.Fatal(err)
	}
	sessions, err := session.NewManager(db, internal, time.Hour)
	if err != nil {
		t.Fatal(err)
	}
	discard := slog.New(slog.NewJSONHandler(io.Discard, nil))
	signIn, err := sessionsvc.New(db, local.NewSource(db), sessions, roles, sessionsvc.AuthModeLocal, discard)
	if err != nil {
		t.Fatal(err)
	}
	methods := maps.Clone(apiv1.Methods)
	maps.Copy(methods, identityv1.Methods)
	chain := rpc.NewHandler(methods, []rpc.Authenticator{internal, sessions}, acl.NewAuthorizer(db, roles), rpc.WithLogger(discard))
	logs := &syncBuffer{}
	svc := service.New(db, slog.New(slog.NewJSONHandler(logs, nil)))
	clock, reg := &testClock{now: t0}, &registry{status: http.StatusOK, body: `{"result_count":0,"results":[]}`}
	if o.Now == nil {
		o.Now = clock.Now
	}
	if o.NPITransport == nil {
		o.NPITransport = reg
	}
	getenv := func(k string) string {
		if v, set := settings[k]; set {
			return v
		}
		return testSettings()[k]
	}
	if err := svc.Open(ctx, app.Deps{DB: db, Log: discard, Getenv: getenv}, o); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	mux.Handle(apiv1connect.NewHappybabytrackerServiceHandler(svc, chain))
	mux.Handle(identityv1connect.NewSessionServiceHandler(signIn, chain))
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return env{
		db:       db,
		sessions: identityv1connect.NewSessionServiceClient(srv.Client(), srv.URL),
		client:   apiv1connect.NewHappybabytrackerServiceClient(srv.Client(), srv.URL),
		log:      logs,
		rt:       svc.Runtime(),
		clock:    clock,
		registry: reg,
	}
}

// signIn creates a user holding roles, signs them in as the UI server does, and returns their session token.
func (e env) signIn(t *testing.T, username string, roles ...string) (userID, token string) {
	t.Helper()
	ctx := context.Background()
	const password = "a test password, long enough"
	id, err := local.Create(ctx, e.db, username, password, roles...)
	if err != nil {
		t.Fatal(err)
	}
	req := connect.NewRequest(&identityv1.SignInRequest{Username: username, Password: password, ClientAddress: "192.0.2.1"})
	req.Header().Set("Authorization", "Bearer "+internalToken)
	res, err := e.sessions.SignIn(ctx, req)
	if err != nil {
		t.Fatal(err)
	}
	return id, res.Msg.GetSessionToken()
}

func as[T any](token string, msg *T) *connect.Request[T] {
	req := connect.NewRequest(msg)
	req.Header().Set("Authorization", "Bearer "+internalToken)
	req.Header().Set(rpc.SessionHeader, token)
	return req
}

func TestGetStatusIsPublic(t *testing.T) {
	res, err := newEnv(t).client.GetStatus(context.Background(), connect.NewRequest(&apiv1.GetStatusRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if !res.Msg.GetOk() {
		t.Fatal("status is not ok")
	}
}

func TestInvalidRequestIsRefusedBeforeTheMethod(t *testing.T) {
	e := newEnv(t)
	_, token := e.signIn(t, "tester", "admin")
	_, err := e.client.IssueResetLink(context.Background(), as(token, &apiv1.IssueResetLinkRequest{}))
	if connect.CodeOf(err) != connect.CodeInvalidArgument {
		t.Fatalf("err %v, want invalid_argument", err)
	}
}

func TestStoreFailureIsLoggedNotLeaked(t *testing.T) {
	e := newEnv(t)
	_, token := e.signIn(t, "tester", "admin")
	if _, err := e.db.Writer().Exec(`DROP TABLE profiles`); err != nil {
		t.Fatal(err)
	}
	_, err := e.client.CreateParent(context.Background(), as(token, &apiv1.CreateParentRequest{Username: "private-name", DisplayName: "A private name"}))
	if connect.CodeOf(err) != connect.CodeInternal {
		t.Fatalf("err %v, want internal", err)
	}
	if strings.Contains(err.Error(), "profiles") {
		t.Fatalf("the client sees the store error: %v", err)
	}
	logged := e.log.String()
	if !strings.Contains(logged, "no such table") {
		t.Fatalf("the store error is not logged; log:\n%s", logged)
	}
	if strings.Contains(logged, "private") {
		t.Fatalf("the log carries request content:\n%s", logged)
	}
}

func TestUserWithoutRoleIsDenied(t *testing.T) {
	e := newEnv(t)
	_, token := e.signIn(t, "tester")
	_, err := e.client.ListParents(context.Background(), as(token, &apiv1.ListParentsRequest{}))
	if connect.CodeOf(err) != connect.CodePermissionDenied {
		t.Fatalf("err %v, want permission_denied", err)
	}
}
