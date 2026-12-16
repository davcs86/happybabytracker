package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/service/kidapi"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
	"github.com/davcs86/happybabytracker/gen/happybabytracker/v1/happybabytrackerv1connect"
)

// The kid routes are RPCs now (service/kidapi, with their moved tests). The tests here that still set up or touch a
// kid send these routes to the RPCs, through the kit's chain, as the session's user.

type kidRPC struct {
	rpc  string
	path map[string]string // path value → request field
	wrap string            // the response field the route's body was
}

var kidRPCs = map[string]kidRPC{
	"GET /v1/kids":                                    {"ListKids", nil, ""},
	"POST /v1/kids":                                   {"CreateKid", nil, "kid"},
	"GET /v1/kids/{kid}":                              {"GetKid", map[string]string{"kid": "kid_id"}, "kid"},
	"GET /v1/kids/{kid}/access":                       {"ListAccess", map[string]string{"kid": "kid_id"}, ""},
	"PUT /v1/kids/{kid}/access/{username}":            {"SetAccess", map[string]string{"kid": "kid_id", "username": "username"}, ""},
	"DELETE /v1/kids/{kid}/access/{parent}":           {"RemoveAccess", map[string]string{"kid": "kid_id", "parent": "parent_id"}, ""},
	"GET /v1/kids/{kid}/home":                         {"GetHome", map[string]string{"kid": "kid_id"}, ""},
	"GET /v1/kids/{kid}/counts":                       {"GetKidCounts", map[string]string{"kid": "kid_id"}, ""},
	"PUT /v1/kids/{kid}/push-devices/{device}":        {"SetPushOptin", map[string]string{"kid": "kid_id", "device": "device_id"}, ""},
	"DELETE /v1/kids/{kid}/push-devices/{device}":     {"ClearPushOptin", map[string]string{"kid": "kid_id", "device": "device_id"}, ""},
	"PUT /v1/kids/{kid}/ntfy":                         {"SetNtfyOptin", map[string]string{"kid": "kid_id"}, ""},
	"DELETE /v1/kids/{kid}/ntfy":                      {"ClearNtfyOptin", map[string]string{"kid": "kid_id"}, ""},
	"POST /v1/kids/{kid}/diapers":                     {"CreateDiaper", map[string]string{"kid": "kid_id"}, "diaper"},
	"GET /v1/kids/{kid}/bottles":                      {"ListBottles", map[string]string{"kid": "kid_id"}, ""},
	"POST /v1/kids/{kid}/medications":                 {"CreateMedication", map[string]string{"kid": "kid_id"}, "medication"},
	"GET /v1/kids/{kid}/vaccines":                     {"GetKidVaccines", map[string]string{"kid": "kid_id"}, ""},
	"GET /v1/kids/{kid}/growth/curves":                {"GetGrowthCurves", map[string]string{"kid": "kid_id"}, ""},
	"DELETE /v1/kids/{kid}/vaccine-dismissals/{line}": {"ClearVaccineDismissal", map[string]string{"kid": "kid_id", "line": "line"}, ""},
}

var kidService = apiv1.File_happybabytracker_v1_happybabytracker_proto.Services().ByName("HappybabytrackerService")

// kidRoute answers r, a kid route, from its RPC.
func (k *kit) kidRoute(r *http.Request) *httptest.ResponseRecorder {
	k.t.Helper()
	ctx := context.Background()
	var found kidRPC
	values := map[string]string{}
	mux := http.NewServeMux()
	for pattern, kr := range kidRPCs {
		mux.HandleFunc(pattern, func(_ http.ResponseWriter, req *http.Request) {
			found = kr
			for name := range kr.path {
				values[name] = req.PathValue(name)
			}
		})
	}
	mux.ServeHTTP(httptest.NewRecorder(), r.Clone(ctx))
	if found.rpc == "" {
		k.t.Fatalf("no RPC stands for %s %s here", r.Method, r.URL.Path)
	}
	// The legacy session token: the chain resolves it at the kit's clock (legacySessions).
	token := r.Header.Get("X-Session-Token")
	if p, err := k.Store.SessionByToken(ctx, auth.HashToken(token), k.now); err == nil && found.rpc == "RemoveAccess" &&
		values["parent"] == p.ParentID {
		if role, err := k.Store.RoleFor(ctx, values["kid"], p.ParentID); err == nil && role == model.RoleCaregiver {
			found.rpc = "LeaveKid"
		}
	}
	obj := map[string]any{}
	if body, _ := io.ReadAll(r.Body); len(body) > 0 {
		if err := json.Unmarshal(body, &obj); err != nil {
			k.t.Fatalf("%s: %v", found.rpc, err)
		}
	}
	for key, vs := range r.URL.Query() {
		obj[key] = vs[0]
	}
	for name, field := range found.path {
		if found.rpc == "LeaveKid" && name == "parent" {
			continue
		}
		obj[field] = values[name]
	}
	raw, _ := json.Marshal(obj)
	req, _ := http.NewRequest(http.MethodPost, k.kidSrv().URL+"/"+string(kidService.FullName())+"/"+found.rpc, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+testInternalToken)
	if token != "" {
		req.Header.Set("X-Session-Token", token)
	}
	res, err := k.kidSrv().Client().Do(req)
	if err != nil {
		k.t.Fatal(err)
	}
	defer res.Body.Close()
	got, _ := io.ReadAll(res.Body)
	rec := httptest.NewRecorder()
	if res.StatusCode != http.StatusOK {
		var e struct{ Code, Message string }
		_ = json.Unmarshal(got, &e)
		status, name := map[string]int{"not_found": 404, "invalid_argument": 422, "failed_precondition": 409, "permission_denied": 403,
			"unauthenticated": 401, "unavailable": 503}[e.Code], e.Message
		switch e.Code {
		case "not_found":
			if name == "not found" {
				name = "not_found"
			}
		case "permission_denied":
			name = "forbidden"
		case "unauthenticated":
			name = "no_session"
		case "":
			status, name = http.StatusInternalServerError, "internal"
		}
		respondError(rec, status, name)
		return rec
	}
	md := kidService.Methods().ByName(protoreflect.Name(found.rpc)).Output()
	mt, err := protoregistry.GlobalTypes.FindMessageByName(md.FullName())
	if err != nil {
		k.t.Fatal(err)
	}
	msg := mt.New().Interface()
	if err := protojson.Unmarshal(got, msg); err != nil {
		k.t.Fatal(err)
	}
	if md.Fields().Len() == 0 {
		rec.WriteHeader(http.StatusNoContent)
		return rec
	}
	out, _ := protojson.MarshalOptions{UseProtoNames: true, EmitUnpopulated: true}.Marshal(msg)
	var v map[string]any
	_ = json.Unmarshal(out, &v)
	status := http.StatusOK
	if r.Method == http.MethodPost {
		status = http.StatusCreated
	}
	if found.wrap != "" {
		respondJSON(rec, status, v[found.wrap])
	} else {
		respondJSON(rec, status, v)
	}
	return rec
}

// legacySessions authenticates the legacy session tokens these tests hold, at the kit's clock, as the kit's users.
type legacySessions struct{ k *kit }

func (l legacySessions) Authenticate(ctx context.Context, h http.Header) (principal.Principal, bool, error) {
	token := h.Get("X-Session-Token")
	if token == "" {
		return principal.Principal{}, false, nil
	}
	p, err := l.k.Store.SessionByToken(ctx, auth.HashToken(token), l.k.now)
	if err != nil {
		return principal.Principal{}, false, err
	}
	id := p.ParentID
	if p.Kind == "admin" {
		id = p.AdminID
	}
	roles, err := acl.UserRoles(ctx, l.k.Store.DB(), id)
	if err != nil {
		return principal.Principal{}, false, err
	}
	return principal.Principal{Kind: principal.User, UserID: id, Roles: roles}, true, nil
}

// kidSrv serves the kid RPCs behind the kit's chain with the kit's settings and clock.
func (k *kit) kidSrv() *httptest.Server {
	k.t.Helper()
	if k.kidServer == nil {
		internal, err := rpc.InternalTokenAuthenticator(testInternalToken)
		if err != nil {
			k.t.Fatal(err)
		}
		discard := slog.New(slog.NewJSONHandler(io.Discard, nil))
		chain := rpc.NewHandler(maps.Clone(apiv1.Methods), []rpc.Authenticator{legacySessions{k}, internal},
			acl.NewAuthorizer(k.Store.DB(), k.Store.Roles()), rpc.WithLogger(discard))
		api := kidapi.New(kidapi.Deps{Store: k.Store, Cfg: k.Cfg, Now: k.clock, PushOn: k.Push != nil && k.Cfg.VAPIDKey != nil}, discard)
		mux := http.NewServeMux()
		mux.Handle(happybabytrackerv1connect.NewHappybabytrackerServiceHandler(kidServer{API: api}, chain))
		k.kidServer = httptest.NewServer(mux)
		k.t.Cleanup(k.kidServer.Close)
	}
	return k.kidServer
}

type kidServer struct {
	*kidapi.API
	kidUnserved
}

type kidUnserved struct {
	happybabytrackerv1connect.UnimplementedHappybabytrackerServiceHandler
}
