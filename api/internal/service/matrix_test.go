package service_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"buf.build/go/protovalidate"
	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/app"
	identityv1 "github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1"
	"github.com/davcs86/homelab-tenant-kit/go/gen/tenantkit/identity/v1/identityv1connect"
	"github.com/davcs86/homelab-tenant-kit/go/identity/adminsvc"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"github.com/davcs86/homelab-tenant-kit/go/identity/sessionsvc"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/types/dynamicpb"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/hooks"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/service"
	"github.com/davcs86/happybabytracker/api/internal/store"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
	apiv1connect "github.com/davcs86/happybabytracker/gen/happybabytracker/v1/happybabytrackerv1connect"
)

// The RPC access matrix: every method the API serves, called as each actor with a body the contract's validation
// accepts, so the chain's authentication and authorization, never validation, decide each cell.

type actor int

const (
	aNoToken   actor = iota // the guardian's session, no internal token
	aNoSession              // the internal token alone: the UI server's own principal
	aAdmin
	aX // a parent with no grant on the kid
	aC // the kid's caregiver
	aG // the kid's guardian
	aD // a guardian of the kid, disabled, whose session row is kept
	actorCount
)

var actorNames = [actorCount]string{"no-token", "no-session", "admin", "x", "c", "g", "disabled"}

func (a actor) String() string { return actorNames[a] }

// class is a method's access class. The first seven are today's (httpapi's Open … Guardian at eed1177); Nobody is
// the kit's user administration, which no role holds (OQ-13), and CaregiverOnly is LeaveKid (kid:leave).
type class int

const (
	Open          class = iota // public
	Internal                   // service: the UI server's internal token, no person
	Session                    // authenticated: any person
	Admin                      // a permission only admin holds
	Parent                     // a permission only parent holds, or the list of kids
	Caregiver                  // a kid permission caregiver and guardian hold
	Guardian                   // a kid permission only guardian holds
	Nobody                     // a permission no role holds
	CaregiverOnly              // a kid permission only caregiver holds
	classCount
)

var classNames = [classCount]string{"Open", "Internal", "Session", "Admin", "Parent", "Caregiver", "Guardian", "Nobody", "CaregiverOnly"}

func (c class) String() string { return classNames[c] }

// The cell outcomes: ok is "the method ran"; the others are the chain's refusal with its fixed message.
const (
	ok     = "ok"
	unauth = "unauthenticated"
	denied = "permission_denied"
	hidden = "not_found"
)

// matrixWant is columns no-token, no-session, admin, x, c, g, disabled. Against eed1177's matrix: a refused
// credential is unauthenticated on every method, the public ones too; the internal token alone is the UI server's
// principal, so it reaches service methods and is denied the others (today 401); a person is denied service methods
// (today they reached them); a disabled person's session is refused outright.
var matrixWant = [classCount][actorCount]string{
	Open:          {unauth, ok, ok, ok, ok, ok, unauth},
	Internal:      {unauth, ok, denied, denied, denied, denied, unauth},
	Session:       {unauth, denied, ok, ok, ok, ok, unauth},
	Admin:         {unauth, denied, ok, denied, denied, denied, unauth},
	Parent:        {unauth, denied, denied, ok, ok, ok, unauth},
	Caregiver:     {unauth, denied, denied, hidden, ok, ok, unauth},
	Guardian:      {unauth, denied, denied, hidden, denied, ok, unauth},
	Nobody:        {unauth, denied, denied, denied, denied, denied, unauth},
	CaregiverOnly: {unauth, denied, denied, hidden, ok, denied, unauth},
}

const tenantService = "/happybabytracker.v1.HappybabytrackerService/"

// rpcClasses pins the intended class of every method the API serves, independently of the proto options and
// roles.yaml: a changed option and this table must agree. pendingRPCs are pinned methods a parallel task adds.
var rpcClasses = map[string]class{
	tenantService + "GetStatus": Open,

	tenantService + "ListParents":       Admin,
	tenantService + "CreateParent":      Admin,
	tenantService + "IssueResetLink":    Admin,
	tenantService + "SetParentDisabled": Admin,
	tenantService + "UnlinkParent":      Admin,

	// B6b (kit-b6b): the admin screen's count of kids without an active guardian.
	tenantService + "CountKidsWithoutActiveGuardian": Admin,

	tenantService + "GetProfile":          Parent,
	tenantService + "UpdateProfile":       Parent,
	tenantService + "GetPushState":        Parent,
	tenantService + "ListPushDevices":     Parent,
	tenantService + "UpsertPushDevice":    Parent,
	tenantService + "RenamePushDevice":    Parent,
	tenantService + "DeletePushDevice":    Parent,
	tenantService + "GetNtfyState":        Parent,
	tenantService + "EnableNtfy":          Parent,
	tenantService + "RegenerateNtfyTopic": Parent,
	tenantService + "DeleteNtfyTopic":     Parent,
	tenantService + "ListGrowthSources":   Parent,
	tenantService + "ListVaccineSchemas":  Parent,
	tenantService + "GetVaccineCatalogue": Parent,
	tenantService + "GetProviderState":    Parent,
	tenantService + "SearchProviders":     Parent,
	tenantService + "ListKids":            Parent,
	tenantService + "CreateKid":           Parent,

	tenantService + "GetKid":         Caregiver,
	tenantService + "UpdateKid":      Guardian,
	tenantService + "DeleteKid":      Guardian,
	tenantService + "GetKidCounts":   Guardian,
	tenantService + "ListModules":    Caregiver,
	tenantService + "SetModule":      Guardian,
	tenantService + "SetPushOptin":   Caregiver,
	tenantService + "ClearPushOptin": Caregiver,
	tenantService + "SetNtfyOptin":   Caregiver,
	tenantService + "ClearNtfyOptin": Caregiver,
	tenantService + "ListAccess":     Guardian,
	tenantService + "SetAccess":      Guardian,
	tenantService + "RemoveAccess":   Guardian,
	tenantService + "LeaveKid":       CaregiverOnly,

	tenantService + "ListBottles":  Caregiver,
	tenantService + "CreateBottle": Caregiver,
	tenantService + "GetBottle":    Caregiver,
	tenantService + "UpdateBottle": Caregiver,
	tenantService + "DeleteBottle": Caregiver,

	tenantService + "ListDiapers":  Caregiver,
	tenantService + "CreateDiaper": Caregiver,
	tenantService + "GetDiaper":    Caregiver,
	tenantService + "UpdateDiaper": Caregiver,
	tenantService + "DeleteDiaper": Caregiver,

	tenantService + "ListMeals":  Caregiver,
	tenantService + "CreateMeal": Caregiver,
	tenantService + "GetMeal":    Caregiver,
	tenantService + "UpdateMeal": Caregiver,
	tenantService + "DeleteMeal": Caregiver,

	tenantService + "ListPumping":   Caregiver,
	tenantService + "CreatePumping": Caregiver,
	tenantService + "GetPumping":    Caregiver,
	tenantService + "UpdatePumping": Caregiver,
	tenantService + "DeletePumping": Caregiver,

	tenantService + "ListSleep":   Caregiver,
	tenantService + "CreateSleep": Caregiver,
	tenantService + "GetSleep":    Caregiver,
	tenantService + "UpdateSleep": Caregiver,
	tenantService + "DeleteSleep": Caregiver,
	tenantService + "EndSleep":    Caregiver,

	tenantService + "ListTummy":   Caregiver,
	tenantService + "CreateTummy": Caregiver,
	tenantService + "GetTummy":    Caregiver,
	tenantService + "UpdateTummy": Caregiver,
	tenantService + "DeleteTummy": Caregiver,
	tenantService + "EndTummy":    Caregiver,

	tenantService + "ListNursing":       Caregiver,
	tenantService + "CreateNursing":     Caregiver,
	tenantService + "GetNursing":        Caregiver,
	tenantService + "UpdateNursing":     Caregiver,
	tenantService + "DeleteNursing":     Caregiver,
	tenantService + "EndNursing":        Caregiver,
	tenantService + "SwitchNursingSide": Caregiver,

	tenantService + "ListGrowth":      Caregiver,
	tenantService + "CreateGrowth":    Caregiver,
	tenantService + "GetGrowthCurves": Caregiver,
	tenantService + "GetGrowth":       Caregiver,
	tenantService + "UpdateGrowth":    Caregiver,
	tenantService + "DeleteGrowth":    Caregiver,

	tenantService + "ListVisits":         Caregiver,
	tenantService + "CreateVisit":        Caregiver,
	tenantService + "GetVisit":           Caregiver,
	tenantService + "UpdateVisit":        Caregiver,
	tenantService + "DeleteVisit":        Caregiver,
	tenantService + "RecordVisitOutcome": Caregiver,
	tenantService + "GetVisitCalendar":   Caregiver,

	tenantService + "ListSymptoms":  Caregiver,
	tenantService + "CreateSymptom": Caregiver,
	tenantService + "GetSymptom":    Caregiver,
	tenantService + "UpdateSymptom": Caregiver,
	tenantService + "DeleteSymptom": Caregiver,

	tenantService + "ListMedications":  Caregiver,
	tenantService + "CreateMedication": Caregiver,
	tenantService + "GetMedication":    Caregiver,
	tenantService + "UpdateMedication": Caregiver,
	tenantService + "DeleteMedication": Caregiver,
	tenantService + "ListDoses":        Caregiver,
	tenantService + "CreateDose":       Caregiver,
	tenantService + "GetDose":          Caregiver,
	tenantService + "UpdateDose":       Caregiver,
	tenantService + "DeleteDose":       Caregiver,

	tenantService + "GetKidVaccines":        Caregiver,
	tenantService + "ListVaccinations":      Caregiver,
	tenantService + "CreateVaccination":     Caregiver,
	tenantService + "GetVaccination":        Caregiver,
	tenantService + "UpdateVaccination":     Caregiver,
	tenantService + "DeleteVaccination":     Caregiver,
	tenantService + "SetVaccineDismissal":   Guardian,
	tenantService + "ClearVaccineDismissal": Guardian,
	tenantService + "DismissVaccinesBefore": Guardian,

	tenantService + "GetMilestones":   Caregiver,
	tenantService + "CreateMilestone": Caregiver,
	tenantService + "GetMilestone":    Caregiver,
	tenantService + "UpdateMilestone": Caregiver,
	tenantService + "DeleteMilestone": Caregiver,

	tenantService + "ListTimeline": Caregiver,
	tenantService + "GetSummary":   Caregiver,
	tenantService + "GetHome":      Caregiver,
	tenantService + "ExportPdf":    Caregiver,

	// B8 (kit-b8): reminder health for /healthz/reminders, and invite and reset redemption.
	tenantService + "GetRemindersHealth": Open,
	tenantService + "PeekLink":           Internal,
	tenantService + "RedeemLink":         Internal,
	tenantService + "RedeemInviteSSO":    Internal,

	"/tenantkit.identity.v1.SessionService/SignIn":            Internal,
	"/tenantkit.identity.v1.SessionService/SignOut":           Internal,
	"/tenantkit.identity.v1.SessionService/CreateOIDCSession": Internal,
	"/tenantkit.identity.v1.SessionService/WhoAmI":            Session,
	"/tenantkit.identity.v1.SessionService/ChangePassword":    Session,
	"/tenantkit.identity.v1.SessionService/ListSessions":      Session,
	"/tenantkit.identity.v1.SessionService/RevokeSession":     Session,

	"/tenantkit.identity.v1.AccessTokenService/ListTokens":  Session,
	"/tenantkit.identity.v1.AccessTokenService/CreateToken": Session,
	"/tenantkit.identity.v1.AccessTokenService/RevokeToken": Session,

	"/tenantkit.identity.v1.AdminService/ListUsers":       Nobody,
	"/tenantkit.identity.v1.AdminService/CreateUser":      Nobody,
	"/tenantkit.identity.v1.AdminService/SetUserDisabled": Nobody,
	"/tenantkit.identity.v1.AdminService/ResetPassword":   Nobody,
	"/tenantkit.identity.v1.AdminService/AssignRole":      Nobody,
	"/tenantkit.identity.v1.AdminService/RevokeRole":      Nobody,
	"/tenantkit.identity.v1.AdminService/ListRoles":       Nobody,
	"/tenantkit.identity.v1.AdminService/UnlinkIdentity":  Nobody,
	"/tenantkit.identity.v1.AdminService/RelinkIdentity":  Nobody,
}

// pendingRPCs are pinned but served only once their task lands; each fails the matrix until then.
var pendingRPCs = map[string]string{
	tenantService + "GetRemindersHealth": "B8 (kit-b8)",
	tenantService + "PeekLink":           "B8 (kit-b8)",
	tenantService + "RedeemLink":         "B8 (kit-b8)",
	tenantService + "RedeemInviteSSO":    "B8 (kit-b8)",
}

// servedServices are the services serve's API mux registers (the kit-owned main.go's newAPIMux).
var servedServices = []protoreflect.ServiceDescriptor{
	apiv1.File_happybabytracker_v1_happybabytracker_proto.Services().ByName("HappybabytrackerService"),
	identityv1.File_tenantkit_identity_v1_session_proto.Services().ByName("SessionService"),
	identityv1.File_tenantkit_identity_v1_admin_proto.Services().ByName("AdminService"),
	identityv1.File_tenantkit_identity_v1_admin_proto.Services().ByName("AccessTokenService"),
}

// servedMethods are serve's methods by procedure, as main.go merges them.
func servedMethods(t *testing.T) map[string]protoreflect.MethodDescriptor {
	t.Helper()
	out := map[string]protoreflect.MethodDescriptor{}
	for _, sd := range servedServices {
		for i := range sd.Methods().Len() {
			m := sd.Methods().Get(i)
			out["/"+string(sd.FullName())+"/"+string(m.Name())] = m
		}
	}
	return out
}

// accessRules is main.go's method table: the tenant's and the kit's identity rules.
func accessRules() map[string]rpc.MethodAccess {
	rules := maps.Clone(apiv1.Methods)
	maps.Copy(rules, identityv1.Methods)
	return rules
}

// derivedClass is the class the proto options and roles.yaml give a method.
func derivedClass(rule rpc.MethodAccess, held map[string][]string) (class, error) {
	holds := func(role string) bool { return slices.Contains(held[role], rule.Permission) }
	switch {
	case rule.Public:
		return Open, nil
	case rule.Service:
		return Internal, nil
	case rule.Authenticated:
		return Session, nil
	case rule.ResourceType == "kid" && rule.ResourceField == "":
		if holds("guardian") && holds("caregiver") {
			return Parent, nil
		}
	case rule.ResourceType == "kid":
		switch {
		case holds("guardian") && holds("caregiver"):
			return Caregiver, nil
		case holds("guardian"):
			return Guardian, nil
		case holds("caregiver"):
			return CaregiverOnly, nil
		}
	case rule.ResourceType != "":
		if !holds("admin") && !holds("parent") && !holds("guardian") && !holds("caregiver") {
			return Nobody, nil
		}
	case holds("admin") && holds("parent"):
	case holds("admin"):
		return Admin, nil
	case holds("parent"):
		return Parent, nil
	case !holds("guardian") && !holds("caregiver"):
		return Nobody, nil
	}
	return 0, fmt.Errorf("no class fits %+v", rule)
}

func TestRPCClassesArePinned(t *testing.T) {
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	held := roles.Roles()
	rules := accessRules()
	served := servedMethods(t)
	perClass := map[class]int{}
	for proc := range served {
		pinned, found := rpcClasses[proc]
		if !found {
			t.Errorf("%s: served but not pinned in rpcClasses; pin its intended class", proc)
			continue
		}
		rule, found := rules[proc]
		if !found {
			t.Errorf("%s: served with no access rule", proc)
			continue
		}
		got, err := derivedClass(rule, held)
		if err != nil {
			t.Errorf("%s: %v", proc, err)
			continue
		}
		if got != pinned {
			t.Errorf("%s: the proto options and roles.yaml make it %s, rpcClasses pins %s", proc, got, pinned)
		}
		perClass[pinned]++
	}
	for proc := range rpcClasses {
		if _, found := served[proc]; found {
			continue
		}
		if task, pending := pendingRPCs[proc]; pending {
			t.Errorf("%s: pinned and pending on %s; it is not served yet, so the matrix does not cover it", proc, task)
			continue
		}
		t.Errorf("%s: pinned in rpcClasses but not served", proc)
	}
	for proc := range rules {
		if _, found := served[proc]; !found {
			t.Errorf("%s: has an access rule but no served service", proc)
		}
	}
	for c := range classCount {
		if perClass[c] == 0 {
			t.Errorf("no served method has class %s; the matrix would not exercise it", c)
		}
	}
}

// matrixTemplate is a database migrated and seeded once per test binary; every cell opens a copy of it.
type matrixTemplate struct {
	dir        string
	kid        string
	target     string // a parent that is no actor: the admin's and the guardian's target
	targetName string
	token      [actorCount]string
	user       [actorCount]string
	password   string
	sessionTTL time.Duration
}

const matrixPassword = "a matrix password, long enough"

var matrixSeed = sync.OnceValues(func() (*matrixTemplate, error) {
	ctx := context.Background()
	dir, err := os.MkdirTemp("", "happybabytracker-matrix-")
	if err != nil {
		return nil, err
	}
	m := &matrixTemplate{dir: dir, password: matrixPassword, sessionTTL: 24 * time.Hour, targetName: "matrix-target"}
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		return nil, err
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dir, Name: "test"})
	if err != nil {
		return nil, err
	}
	defer db.Close()
	if err := migrations.Run(ctx, db, roles); err != nil {
		return nil, err
	}
	parent := func(username string) (string, error) {
		id, err := local.Create(ctx, db, username, matrixPassword, "parent")
		if err != nil {
			return "", err
		}
		_, err = db.Writer().ExecContext(ctx, `INSERT INTO profiles(user_id, display_name, updated_at) VALUES (?, ?, ?)`,
			id, "Name of "+username, t0.Unix())
		return id, err
	}
	if m.user[aAdmin], err = local.Create(ctx, db, "matrix-admin", matrixPassword, "admin"); err != nil {
		return nil, err
	}
	for a, name := range map[actor]string{aX: "matrix-x", aC: "matrix-c", aG: "matrix-g", aD: "matrix-d"} {
		if m.user[a], err = parent(name); err != nil {
			return nil, err
		}
	}
	if m.target, err = parent(m.targetName); err != nil {
		return nil, err
	}
	s := store.New(db, roles)
	kid, err := s.CreateKid(ctx, model.Kid{Name: "Kid K", BirthDate: "2026-03-04", Sex: "female", TimeZone: "UTC",
		GrowthSource: "who", ReminderOverdueMinutes: constants.DefaultReminderOverdueMinutes,
		TummyGoalMinutes: constants.DefaultTummyGoalMinutes}, m.user[aG], t0)
	if err != nil {
		return nil, err
	}
	m.kid = kid.ID
	if err := s.SetAccess(ctx, kid.ID, m.user[aG], "matrix-c", model.RoleCaregiver, t0); err != nil {
		return nil, err
	}
	if err := s.SetAccess(ctx, kid.ID, m.user[aG], "matrix-d", model.RoleGuardian, t0); err != nil {
		return nil, err
	}
	internal, err := rpc.InternalTokenAuthenticator(internalToken)
	if err != nil {
		return nil, err
	}
	sessions, err := session.NewManager(db, internal, m.sessionTTL)
	if err != nil {
		return nil, err
	}
	for _, a := range []actor{aAdmin, aX, aC, aG, aD} {
		if m.token[a], _, err = sessions.Create(ctx, m.user[a], "local"); err != nil {
			return nil, err
		}
	}
	m.token[aNoToken] = m.token[aG]
	// Disabled with its session row kept, as no hook ran: the session alone must not let the guardian in.
	if _, err := db.Writer().ExecContext(ctx, `UPDATE users SET disabled = TRUE WHERE id = ?`, m.user[aD]); err != nil {
		return nil, err
	}
	return m, nil
})

func TestMain(m *testing.M) {
	code := m.Run()
	if tmpl, err := matrixSeed(); err == nil {
		os.RemoveAll(tmpl.dir)
	}
	os.Exit(code)
}

// matrixEnv is serve's API mux, as main.go's newAPIMux builds it, over a copy of the template, with a probe inside
// the chain that records each call that reached a method.
type matrixEnv struct {
	srv     *httptest.Server
	db      *kitstore.DB
	mu      sync.Mutex
	reached map[string]int
}

func (e *matrixEnv) WrapUnary(next connect.UnaryFunc) connect.UnaryFunc {
	return func(ctx context.Context, req connect.AnyRequest) (connect.AnyResponse, error) {
		e.mu.Lock()
		e.reached[req.Spec().Procedure]++
		e.mu.Unlock()
		return next(ctx, req)
	}
}

func (e *matrixEnv) WrapStreamingClient(next connect.StreamingClientFunc) connect.StreamingClientFunc {
	return next
}

func (e *matrixEnv) WrapStreamingHandler(next connect.StreamingHandlerFunc) connect.StreamingHandlerFunc {
	return next
}

func (e *matrixEnv) ran(proc string) int {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.reached[proc]
}

func openMatrix(t *testing.T, m *matrixTemplate) *matrixEnv {
	t.Helper()
	ctx := context.Background()
	dir := t.TempDir()
	files, err := os.ReadDir(m.dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range files {
		b, err := os.ReadFile(filepath.Join(m.dir, f.Name()))
		if err == nil {
			err = os.WriteFile(filepath.Join(dir, f.Name()), b, 0o600)
		}
		if err != nil {
			t.Fatal(err)
		}
	}
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dir, Name: "test"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	discard := slog.New(slog.NewJSONHandler(io.Discard, nil))
	internal, err := rpc.InternalTokenAuthenticator(internalToken)
	if err != nil {
		t.Fatal(err)
	}
	sessions, err := session.NewManager(db, internal, m.sessionTTL)
	if err != nil {
		t.Fatal(err)
	}
	signIn, err := sessionsvc.New(db, local.NewSource(db), sessions, roles, sessionsvc.AuthModeLocal, discard)
	if err != nil {
		t.Fatal(err)
	}
	admin, err := adminsvc.New(db, roles, sessionsvc.AuthModeLocal, discard, adminsvc.WithRoleLossHook(hooks.RoleLoss),
		adminsvc.WithPreChangeHook(hooks.PreChange))
	if err != nil {
		t.Fatal(err)
	}
	svc := service.New(db, discard)
	clock := &testClock{now: t0}
	getenv := func(k string) string { return testSettings()[k] }
	if err := svc.Open(ctx, app.Deps{DB: db, Log: discard, Getenv: getenv},
		service.Options{Now: clock.Now, NPITransport: &registry{status: http.StatusOK, body: `{"result_count":0,"results":[]}`}}); err != nil {
		t.Fatal(err)
	}
	e := &matrixEnv{db: db, reached: map[string]int{}}
	chain := rpc.NewHandler(accessRules(), []rpc.Authenticator{internal, sessions}, acl.NewAuthorizer(db, roles), rpc.WithLogger(discard))
	probe := connect.WithInterceptors(e)
	mux := http.NewServeMux()
	mux.Handle(apiv1connect.NewHappybabytrackerServiceHandler(svc, chain, probe))
	mux.Handle(identityv1connect.NewSessionServiceHandler(signIn, chain, probe))
	mux.Handle(identityv1connect.NewAdminServiceHandler(admin, chain, probe))
	mux.Handle(identityv1connect.NewAccessTokenServiceHandler(admin, chain, probe))
	e.srv = httptest.NewServer(mux)
	t.Cleanup(e.srv.Close)
	return e
}

// call posts body to proc as the actor and returns the HTTP status and the raw response body.
func (e *matrixEnv) call(t *testing.T, m *matrixTemplate, proc string, a actor, body []byte) (int, string) {
	t.Helper()
	req, err := http.NewRequest(http.MethodPost, e.srv.URL+proc, bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if a != aNoToken {
		req.Header.Set("Authorization", "Bearer "+internalToken)
	}
	if m.token[a] != "" {
		req.Header.Set(rpc.SessionHeader, m.token[a])
	}
	res, err := e.srv.Client().Do(req)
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

// refusalBody is the chain's one answer for each refusal: a fixed code and message, no detail.
var refusalBody = map[string]string{
	unauth: `{"code":"unauthenticated","message":"invalid credentials"}`,
	denied: `{"code":"permission_denied","message":"permission denied"}`,
	hidden: `{"code":"not_found","message":"not found"}`,
}

// matrixFill is the only list of request fields the matrix fills. A body the contract's validation refuses fails
// the matrix, so validation never decides a cell.
var matrixFill = map[string]func(m *matrixTemplate) any{
	"kid_id":            func(m *matrixTemplate) any { return m.kid },
	"entry_id":          func(*matrixTemplate) any { return model.NewID() },
	"administration_id": func(*matrixTemplate) any { return model.NewID() },
	"device_id":         func(*matrixTemplate) any { return model.NewID() },
	"parent_id":         func(m *matrixTemplate) any { return m.target },
	"user_id":           func(m *matrixTemplate) any { return m.target },
	"username":          func(m *matrixTemplate) any { return m.targetName },
	"display_name":      func(*matrixTemplate) any { return "Matrix Parent" },
	"password":          func(m *matrixTemplate) any { return m.password },
	"current_password":  func(m *matrixTemplate) any { return m.password },
	"new_password":      func(m *matrixTemplate) any { return m.password + " again" },
	"client_address":    func(*matrixTemplate) any { return "192.0.2.1" },
	"session_token":     func(*matrixTemplate) any { return "matrix-not-a-session" },
	"session_id":        func(*matrixTemplate) any { return model.NewID() },
	"token_id":          func(*matrixTemplate) any { return model.NewID() },
	"issuer":            func(*matrixTemplate) any { return "https://sso.invalid" },
	"subject":           func(*matrixTemplate) any { return "matrix-subject" },
	"role":              func(*matrixTemplate) any { return "caregiver" },
	"name":              func(*matrixTemplate) any { return "matrix" },
	"token":             func(*matrixTemplate) any { return strings.Repeat("A", 43) },
	"iss":               func(*matrixTemplate) any { return "https://sso.invalid" },
	"sub":               func(*matrixTemplate) any { return "matrix-subject" },
	"id":                func(*matrixTemplate) any { return model.NewID() },
	"limit":             func(*matrixTemplate) any { return 10 },
}

// matrixFillFor holds the fields matrixFill cannot fill by name: lists and messages, by method.
var matrixFillFor = map[string]map[string]any{
	"/tenantkit.identity.v1.AccessTokenService/CreateToken": {"scopes": []string{"matrix"}, "ttl": "3600s"},
	tenantService + "RedeemInviteSSO":                       {"claims": map[string]any{"iss": "https://sso.invalid", "sub": "matrix-subject"}},
}

// matrixBody is the method's request with every field matrixFill knows, as Connect JSON; it fails unless the
// contract's validation accepts it.
func matrixBody(t *testing.T, m *matrixTemplate, md protoreflect.MethodDescriptor) []byte {
	t.Helper()
	in := md.Input()
	body := map[string]any{}
	for i := range in.Fields().Len() {
		f := in.Fields().Get(i)
		if fill, found := matrixFill[string(f.Name())]; found && !f.IsList() && !f.IsMap() && f.Message() == nil {
			body[f.JSONName()] = fill(m)
		}
	}
	maps.Copy(body, matrixFillFor["/"+string(md.Parent().FullName())+"/"+string(md.Name())])
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	msg := dynamicpb.NewMessage(in)
	if err := protojson.Unmarshal(raw, msg); err != nil {
		t.Fatalf("%s: the matrix body %s does not decode: %v", md.FullName(), raw, err)
	}
	if err := protovalidate.Validate(msg); err != nil {
		t.Fatalf("%s: the matrix body %s is invalid, so validation would decide: %v; add its fields to matrixFill",
			md.FullName(), raw, err)
	}
	return raw
}

func codeOf(status int, body string) string {
	if status == http.StatusOK {
		return ok
	}
	var e struct{ Code string }
	if json.Unmarshal([]byte(body), &e) != nil || e.Code == "" {
		return fmt.Sprintf("status %d", status)
	}
	return e.Code
}

// TestRPCMatrix walks every served method as every actor. A cell that wants ok gets a fresh database, so no method a
// cell ran changes another's answer; the refusals share one, and none of them may reach the method.
func TestRPCMatrix(t *testing.T) {
	m, err := matrixSeed()
	if err != nil {
		t.Fatal(err)
	}
	served := servedMethods(t)
	procs := slices.Sorted(maps.Keys(served))
	var (
		mu     sync.Mutex
		walked = map[string]int{}
	)
	for _, proc := range procs {
		c, pinned := rpcClasses[proc]
		if !pinned {
			continue // TestRPCClassesArePinned names it
		}
		md := served[proc]
		t.Run(strings.TrimPrefix(proc, "/"), func(t *testing.T) {
			t.Parallel()
			body := matrixBody(t, m, md)
			shared := openMatrix(t, m)
			for a := range actorCount {
				want := matrixWant[c][a]
				e := shared
				if want == ok {
					e = openMatrix(t, m)
				}
				status, got := e.call(t, m, proc, a, body)
				code := codeOf(status, got)
				reached := e.ran(proc) > 0
				switch {
				case want == ok && !reached:
					t.Errorf("as %s: %s, want the method to run (%s)", a, got, c)
				case want != ok && (code != want || got != refusalBody[want]):
					t.Errorf("as %s: %d %s, want %s (%s)", a, status, got, refusalBody[want], c)
				case want != ok && reached:
					t.Errorf("as %s: refused %s, yet the method ran", a, code)
				}
				mu.Lock()
				walked[proc]++
				mu.Unlock()
			}
		})
	}
	t.Cleanup(func() {
		for _, proc := range procs {
			if _, pinned := rpcClasses[proc]; pinned && walked[proc] != int(actorCount) {
				t.Errorf("%s: walked %d actors, want %d", proc, walked[proc], actorCount)
			}
		}
	})
}

// kidMethods are the served methods that act on one kid, by their access rule.
func kidMethods(t *testing.T) []string {
	t.Helper()
	var out []string
	rules := accessRules()
	for proc := range servedMethods(t) {
		if r := rules[proc]; r.ResourceType == "kid" && r.ResourceField == "kid_id" {
			out = append(out, proc)
		}
	}
	slices.Sort(out)
	return out
}

// TestUngrantedKidAnswersAsAnUnknownKid: no grant is byte-identical to an unknown kid on every kid method (CLAUDE.md
// rule 3), for a parent with no grant and for the disabled guardian's grant as the authorizer counts it.
func TestUngrantedKidAnswersAsAnUnknownKid(t *testing.T) {
	m, err := matrixSeed()
	if err != nil {
		t.Fatal(err)
	}
	served := servedMethods(t)
	e := openMatrix(t, m)
	methods := kidMethods(t)
	if len(methods) == 0 {
		t.Fatal("no kid method is served")
	}
	for _, proc := range methods {
		body := matrixBody(t, m, served[proc])
		unknown := bytes.Replace(body, []byte(m.kid), []byte(model.NewID()), 1)
		gotStatus, got := e.call(t, m, proc, aX, body)
		wantStatus, want := e.call(t, m, proc, aX, unknown)
		if gotStatus != wantStatus || got != want || got != refusalBody[hidden] {
			t.Errorf("%s: ungranted %d %s, unknown %d %s", proc, gotStatus, got, wantStatus, want)
		}
		if e.ran(proc) != 0 {
			t.Errorf("%s: the method ran for a parent with no grant", proc)
		}
	}
}

// TestDisabledActorHoldsNoGrant: the authorizer counts a disabled guardian, as if their session still resolved, as
// holding no grant (CLAUDE.md rule 3): every kid permission is refused, with the same answer for their kid as for an
// unknown one, and no kid is visible. The session itself is refused (TestRPCMatrix, column disabled).
func TestDisabledActorHoldsNoGrant(t *testing.T) {
	m, err := matrixSeed()
	if err != nil {
		t.Fatal(err)
	}
	e := openMatrix(t, m)
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	authz := acl.NewAuthorizer(e.db, roles)
	nf, isNF := authz.(acl.NotFoundAuthorizer)
	if !isNF {
		t.Fatal("the kit's authorizer no longer hides a kid")
	}
	ctx := context.Background()
	answer := func(a actor, perm, kid string) string {
		p := principal.Principal{Kind: principal.User, UserID: m.user[a], Roles: []string{"parent"}}
		allowed, err := authz.Allow(ctx, p, perm, "kid", kid)
		if err != nil {
			t.Fatal(err)
		}
		hide, err := nf.NotFound(ctx, p, perm, "kid", kid)
		if err != nil {
			t.Fatal(err)
		}
		return fmt.Sprintf("allowed %v, hidden %v", allowed, hide)
	}
	rules := accessRules()
	for _, proc := range kidMethods(t) {
		perm := rules[proc].Permission
		disabled, unknown := answer(aD, perm, m.kid), answer(aD, perm, model.NewID())
		if disabled != unknown || strings.HasPrefix(disabled, "allowed true") {
			t.Errorf("%s as the disabled guardian: their kid %s, an unknown kid %s", proc, disabled, unknown)
		}
		if rpcClasses[proc] != CaregiverOnly && !strings.HasPrefix(answer(aG, perm, m.kid), "allowed true") {
			t.Errorf("%s: the enabled guardian is refused too, so this proves nothing", proc)
		}
	}
	p := principal.Principal{Kind: principal.User, UserID: m.user[aD], Roles: []string{"parent"}}
	if all, ids, err := authz.Visible(ctx, p, "kid:read", "kid"); err != nil || all || len(ids) != 0 {
		t.Errorf("the disabled guardian sees all %v, kids %v (%v), want none", all, ids, err)
	}
}

// TestAdminIsDeniedEveryKidMethod: the admin never sees a kid (CLAUDE.md rule 2): permission_denied on every kid
// method, the list and the create included, for the kid and for an unknown one, by the method's rule alone.
func TestAdminIsDeniedEveryKidMethod(t *testing.T) {
	m, err := matrixSeed()
	if err != nil {
		t.Fatal(err)
	}
	served := servedMethods(t)
	e := openMatrix(t, m)
	methods := append(kidMethods(t), tenantService+"ListKids", tenantService+"CreateKid")
	for _, proc := range methods {
		body := matrixBody(t, m, served[proc])
		for _, b := range [][]byte{body, bytes.Replace(body, []byte(m.kid), []byte(model.NewID()), 1)} {
			if status, got := e.call(t, m, proc, aAdmin, b); status != http.StatusForbidden || got != refusalBody[denied] {
				t.Errorf("%s as the admin: %d %s", proc, status, got)
			}
		}
		if e.ran(proc) != 0 {
			t.Errorf("%s: the method ran for the admin", proc)
		}
	}
}

// TestGrantHolderWithoutThePermissionIsDenied: the caregiver is denied, never hidden from, each kid method whose
// permission it lacks; the guardian likewise LeaveKid.
func TestGrantHolderWithoutThePermissionIsDenied(t *testing.T) {
	m, err := matrixSeed()
	if err != nil {
		t.Fatal(err)
	}
	served := servedMethods(t)
	e := openMatrix(t, m)
	var lacking []string
	for _, proc := range kidMethods(t) {
		holder := aC
		switch rpcClasses[proc] {
		case Guardian:
		case CaregiverOnly:
			holder = aG
		default:
			continue
		}
		lacking = append(lacking, strings.TrimPrefix(proc, tenantService))
		if status, got := e.call(t, m, proc, holder, matrixBody(t, m, served[proc])); status != http.StatusForbidden || got != refusalBody[denied] {
			t.Errorf("%s as %s: %d %s", proc, holder, status, got)
		}
	}
	want := []string{"ClearVaccineDismissal", "DeleteKid", "DismissVaccinesBefore", "GetKidCounts", "LeaveKid", "ListAccess",
		"RemoveAccess", "SetAccess", "SetModule", "SetVaccineDismissal", "UpdateKid"}
	if !slices.Equal(lacking, want) {
		t.Errorf("kid methods a grant holder lacks: %v, want %v", lacking, want)
	}
}
