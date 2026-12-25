package kidapi

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"

	"buf.build/gen/go/bufbuild/protovalidate/protocolbuffers/go/buf/validate"
	"google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"
	"google.golang.org/protobuf/reflect/protoregistry"

	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// The moved handler tests still name today's REST routes: the adapter below sends each as its RPC through the kit's
// chain and writes the RPC's answer back as the route answered, so their assertions are unchanged.

type legacyRoute struct {
	method, pattern, rpc string
	spec                 *spec
	status               int
	handler              func(Deps, http.ResponseWriter, *http.Request)
}

var service = apiv1.File_happybabytracker_v1_happybabytracker_proto.Services().ByName("HappybabytrackerService")

// route finds the legacy route of method and path, with its path values.
func route(method, path string) (legacyRoute, map[string]string, bool) {
	var found legacyRoute
	values := map[string]string{}
	mux := http.NewServeMux()
	for _, lr := range legacyRoutes {
		if lr.rpc == "LeaveKid" {
			continue // the same route as RemoveAccess; do picks between them
		}
		mux.HandleFunc(lr.method+" "+lr.pattern, func(_ http.ResponseWriter, r *http.Request) {
			found = lr
			for _, pv := range lr.spec.path {
				values[pv.name] = r.PathValue(pv.name)
			}
		})
	}
	r := httptest.NewRequest(method, path, nil)
	mux.ServeHTTP(httptest.NewRecorder(), r)
	return found, values, found.rpc != ""
}

func routeByRPC(rpc string) legacyRoute {
	for _, lr := range legacyRoutes {
		if lr.rpc == rpc {
			return lr
		}
	}
	panic("no route for " + rpc)
}

// do sends an authenticated request, as the session token's owner when token is not empty, as the route's RPC.
func (k *kit) do(method, path, token string, body any) *httptest.ResponseRecorder {
	k.t.Helper()
	lr, values, ok := route(method, path)
	if !ok {
		return k.otherRoute(method, path, token, body)
	}
	if lr.rpc == "RemoveAccess" && token != "" {
		if p, err := k.sessions.Resolve(context.Background(), token); err == nil && p.UserID == values["parent"] {
			if role, err := k.Store.RoleFor(context.Background(), values["kid"], p.UserID); err == nil && role == model.RoleCaregiver {
				lr = routeByRPC("LeaveKid")
			}
		}
	}
	md := service.Methods().ByName(protoreflect.Name(lr.rpc))
	raw, err := k.requestJSON(lr, values, path, body, md.Input())
	if err != nil {
		k.t.Fatal(err)
	}
	req, err := http.NewRequest(http.MethodPost, k.srv.URL+"/"+string(service.FullName())+"/"+lr.rpc, bytes.NewReader(raw))
	if err != nil {
		k.t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+testInternalToken)
	if token != "" {
		req.Header.Set("X-Session-Token", token)
	}
	if k.key != "" {
		req.Header.Set("Idempotency-Key", k.key)
	}
	res, err := k.srv.Client().Do(req)
	if err != nil {
		k.t.Fatal(err)
	}
	defer res.Body.Close()
	got, err := io.ReadAll(res.Body)
	if err != nil {
		k.t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	if res.StatusCode != http.StatusOK {
		status, b := legacyError(got)
		rec.Header().Set("Content-Type", "application/json")
		rec.WriteHeader(status)
		_, _ = rec.Write(b)
		return rec
	}
	mt, err := protoregistry.GlobalTypes.FindMessageByName(md.Output().FullName())
	if err != nil {
		k.t.Fatal(err)
	}
	msg := mt.New().Interface()
	if err := protojson.Unmarshal(got, msg); err != nil {
		k.t.Fatalf("%s answered %s: %v", lr.rpc, got, err)
	}
	switch lr.spec.out {
	case outEmpty:
		rec.WriteHeader(lr.status)
	case outFile:
		f := msg.ProtoReflect().Get(md.Output().Fields().ByName("file")).Message().Interface().(*apiv1.File)
		h := rec.Header()
		h.Set("Content-Type", f.GetContentType())
		h.Set("Content-Disposition", `attachment; filename="`+f.GetFilename()+`"`)
		h.Set("Cache-Control", "no-store")
		h.Set("X-Content-Type-Options", "nosniff")
		rec.WriteHeader(lr.status)
		_, _ = rec.Write(f.GetContent())
	default:
		v := legacyJSON(msg.ProtoReflect())
		if lr.spec.wrap != "" {
			v = v.(map[string]any)[lr.spec.wrap]
		}
		b, err := json.Marshal(v)
		if err != nil {
			k.t.Fatal(err)
		}
		rec.Header().Set("Content-Type", "application/json")
		rec.WriteHeader(lr.status)
		_, _ = rec.Write(append(b, '\n'))
	}
	return rec
}

// otherRoute stands in for the account routes some tests change state with (B6's RPCs): the admin's disable and
// enable, and a parent's units, through the store calls those routes made.
func (k *kit) otherRoute(method, path, token string, body any) *httptest.ResponseRecorder {
	k.t.Helper()
	ctx := context.Background()
	rec := httptest.NewRecorder()
	p, err := k.sessions.Resolve(ctx, token)
	if err != nil {
		k.t.Fatalf("%s %s: %v", method, path, err)
	}
	if parent, action, ok := strings.Cut(strings.TrimPrefix(path, "/v1/admin/parents/"), "/"); ok && method == http.MethodPost &&
		p.UserID == k.adminID && (action == "disable" || action == "enable") {
		err := k.Store.SetParentDisabled(ctx, parent, action == "disable", k.now)
		switch {
		case errors.Is(err, store.ErrLastGuardian):
			rec.WriteHeader(http.StatusConflict)
			_, _ = rec.WriteString(`{"error":"sole_guardian"}` + "\n")
		case err != nil:
			k.t.Fatal(err)
		default:
			rec.WriteHeader(http.StatusNoContent)
		}
		return rec
	}
	if method == http.MethodPatch && path == "/v1/me" {
		var in struct {
			Units map[string]string `json:"units"`
		}
		raw, _ := json.Marshal(body)
		if err := json.Unmarshal(raw, &in); err != nil {
			k.t.Fatal(err)
		}
		parent, err := k.Store.ParentByID(ctx, p.UserID)
		if err != nil {
			k.t.Fatal(err)
		}
		u := parent.Units
		for key, dst := range map[string]*string{"weight": &u.Weight, "length": &u.Length, "volume": &u.Volume, "temp": &u.Temp} {
			if v, ok := in.Units[key]; ok {
				*dst = v
			}
		}
		if err := k.Store.UpdateParentProfile(ctx, p.UserID, parent.DisplayName, u, k.now); err != nil {
			k.t.Fatal(err)
		}
		rec.WriteHeader(http.StatusOK)
		return rec
	}
	k.t.Fatalf("no RPC serves %s %s", method, path)
	return nil
}

// requestJSON is the RPC request: the path values, then the body's keys or the query's parameters.
func (k *kit) requestJSON(lr legacyRoute, values map[string]string, path string, body any, md protoreflect.MessageDescriptor) ([]byte, error) {
	obj := map[string]any{}
	switch lr.spec.place {
	case placeBody:
		var raw []byte
		switch b := body.(type) {
		case nil:
		case string:
			raw = []byte(b)
		default:
			var err error
			if raw, err = json.Marshal(b); err != nil {
				return nil, err
			}
		}
		if len(raw) > 0 {
			dec := json.NewDecoder(bytes.NewReader(raw))
			dec.UseNumber()
			var v any
			if err := dec.Decode(&v); err != nil {
				return raw, nil // not JSON: sent as it is, for the protocol to refuse
			}
			o, ok := v.(map[string]any)
			if !ok {
				return raw, nil
			}
			obj = toRequestShape(o, md)
		}
	case placeQuery:
		u, err := url.Parse(path)
		if err != nil {
			return nil, err
		}
		for key, vs := range u.Query() {
			obj[key] = queryJSON(md.Fields().ByName(protoreflect.Name(key)), vs[len(vs)-1])
		}
	}
	for _, pv := range lr.spec.path {
		if pv.field != "" {
			obj[pv.field] = values[pv.name]
		}
	}
	return json.Marshal(obj)
}

// queryJSON types a query parameter as the field takes it; a value the field cannot take stays a string, which the
// protocol refuses.
func queryJSON(fd protoreflect.FieldDescriptor, s string) any {
	if fd == nil {
		return s
	}
	switch fd.Kind() {
	case protoreflect.Int32Kind, protoreflect.Int64Kind:
		if n, err := strconv.ParseInt(s, 10, 64); err == nil {
			return n
		}
	case protoreflect.DoubleKind:
		if f, err := strconv.ParseFloat(s, 64); err == nil && !math.IsNaN(f) && !math.IsInf(f, 0) {
			return f
		}
	}
	return s
}

// toRequestShape turns a body's nulls into md's clear list and a list into a StringList, at every level.
func toRequestShape(obj map[string]any, md protoreflect.MessageDescriptor) map[string]any {
	out := map[string]any{}
	var clear []any
	for key, v := range obj {
		fd := md.Fields().ByName(protoreflect.Name(key))
		switch {
		case v == nil && slices.Contains(clearable(md), key):
			clear = append(clear, key)
			continue
		case v == nil:
			continue // a null where the handler took none was the absent key
		case fd == nil || fd.Kind() != protoreflect.MessageKind || fd.IsMap():
		case fd.Message().FullName() == stringListName:
			if l, ok := v.([]any); ok {
				v = map[string]any{"values": l}
			}
		case fd.IsList():
			if l, ok := v.([]any); ok {
				for i, x := range l {
					if o, ok := x.(map[string]any); ok {
						l[i] = toRequestShape(o, fd.Message())
					}
				}
			}
		default:
			if o, ok := v.(map[string]any); ok {
				v = toRequestShape(o, fd.Message())
			}
		}
		out[key] = v
	}
	if clear != nil {
		out[clearField] = clear
	}
	return out
}

// clearable is what md's clear field may name (its protovalidate in rule).
func clearable(md protoreflect.MessageDescriptor) []string {
	fd := md.Fields().ByName(clearField)
	if fd == nil {
		return nil
	}
	rules, _ := proto.GetExtension(fd.Options(), validate.E_Field).(*validate.FieldRules)
	return rules.GetRepeated().GetItems().GetString().GetIn()
}

// omitted are the fields the handlers' JSON left out when empty (omitempty).
var omitted = map[string]bool{
	"happybabytracker.v1.GrowthScore.z": true, "happybabytracker.v1.GrowthScore.percentile": true,
	"happybabytracker.v1.GrowthScore.reason": true, "happybabytracker.v1.GrowthScore.value": true,
	"happybabytracker.v1.CurvePoint.gap": true, "happybabytracker.v1.MedicationSchedule.times": true,
	"happybabytracker.v1.MedicationSchedule.hours": true,
}

// legacyJSON is m as the handlers wrote it: every field, an unset one null (or [] and {}), a union flat.
func legacyJSON(m protoreflect.Message) any {
	md := m.Descriptor()
	out := map[string]any{}
	if md.FullName() == latestEntryName {
		item := md.Fields().ByName("item")
		if !m.Has(item) {
			return nil
		}
		return legacyJSON(m.Get(item).Message())
	}
	fields := md.Fields()
	for i := range fields.Len() {
		fd := fields.Get(i)
		if o := fd.ContainingOneof(); o != nil && !o.IsSynthetic() {
			if m.Has(fd) {
				inner := legacyJSON(m.Get(fd).Message()).(map[string]any)
				for k, v := range inner {
					if _, outer := out[k]; !outer || k != "at" {
						out[k] = v
					}
				}
			}
			continue
		}
		name := string(fd.Name())
		if omitted[string(fd.FullName())] && (!m.Has(fd) || fd.IsList() && m.Get(fd).List().Len() == 0) {
			continue
		}
		if !m.Has(fd) && fd.HasPresence() {
			out[name] = nil
			continue
		}
		out[name] = legacyField(fd, m.Get(fd))
	}
	return out
}

func legacyField(fd protoreflect.FieldDescriptor, v protoreflect.Value) any {
	switch {
	case fd.IsList():
		items := make([]any, v.List().Len())
		for i := range items {
			items[i] = legacyItem(fd, v.List().Get(i))
		}
		return items
	case fd.IsMap():
		m := map[string]any{}
		v.Map().Range(func(k protoreflect.MapKey, mv protoreflect.Value) bool {
			m[k.String()] = legacyItem(fd.MapValue(), mv)
			return true
		})
		return m
	}
	return legacyItem(fd, v)
}

func legacyItem(fd protoreflect.FieldDescriptor, v protoreflect.Value) any {
	if fd.Kind() == protoreflect.MessageKind {
		return legacyJSON(v.Message())
	}
	return v.Interface()
}

var lowerSnake = regexp.MustCompile(`^[a-z_]+$`)

// legacyError writes a Connect error as the route's error body: {"error": name} with the field when one is named.
func legacyError(body []byte) (int, []byte) {
	var e struct {
		Code    string `json:"code"`
		Message string `json:"message"`
		Details []struct {
			Type  string `json:"type"`
			Value string `json:"value"`
		} `json:"details"`
	}
	_ = json.Unmarshal(body, &e)
	field := ""
	for _, d := range e.Details {
		if d.Type != "google.rpc.BadRequest" {
			continue
		}
		raw, err := base64.RawStdEncoding.DecodeString(strings.TrimRight(d.Value, "="))
		var br errdetails.BadRequest
		if err == nil && proto.Unmarshal(raw, &br) == nil && len(br.GetFieldViolations()) > 0 {
			field = br.GetFieldViolations()[0].GetField()
		}
	}
	name := e.Message
	status := http.StatusInternalServerError
	switch e.Code {
	case "not_found":
		status = http.StatusNotFound
		if name == "not found" {
			name = "not_found"
		}
	case "invalid_argument":
		status = http.StatusUnprocessableEntity
		if !lowerSnake.MatchString(name) || name == "bad_request" {
			status, name, field = http.StatusBadRequest, "bad_request", ""
		}
	case "failed_precondition":
		status = http.StatusConflict
	case "permission_denied":
		status, name = http.StatusForbidden, "forbidden"
	case "unauthenticated":
		status, name = http.StatusUnauthorized, "no_session"
	case "unavailable":
		status = http.StatusServiceUnavailable
	case "resource_exhausted":
		status = http.StatusRequestEntityTooLarge
	default:
		name = "internal"
	}
	b, _ := json.Marshal(struct {
		Error string `json:"error"`
		Field string `json:"field,omitempty"`
	}{name, field})
	return status, append(b, '\n')
}

// legacyHandler serves the routes straight to their handlers, as the middleware admitted them, for the tests that
// drive a handler's own writer (the export's download slots).
func (k *kit) legacyHandler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		lr, values, ok := route(r.Method, r.URL.Path)
		if !ok {
			http.NotFound(w, r)
			return
		}
		p, err := k.sessions.Resolve(r.Context(), r.Header.Get("X-Session-Token"))
		if err != nil {
			k.t.Error(errors.Join(errors.New("legacy handler: no session"), err))
			return
		}
		ctx := context.WithValue(r.Context(), principalKey, model.Principal{Kind: kindParent, ParentID: p.UserID})
		if role, err := k.Store.RoleFor(ctx, values["kid"], p.UserID); err == nil {
			ctx = context.WithValue(ctx, kidRoleKey, role)
		}
		r = r.WithContext(ctx)
		for name, v := range values {
			r.SetPathValue(name, v)
		}
		lr.handler(k.deps(), w, r)
	})
}

func TestEveryRPCHasALegacyRoute(t *testing.T) {
	seen := map[string]bool{}
	for _, lr := range legacyRoutes {
		if service.Methods().ByName(protoreflect.Name(lr.rpc)) == nil {
			t.Errorf("%s is not a method", lr.rpc)
		}
		seen[lr.rpc] = true
	}
	if len(seen) != len(legacyRoutes) {
		t.Errorf("%d routes name %d RPCs", len(legacyRoutes), len(seen))
	}
}

// legacyRoutes maps each legacy route to its RPC, for the moved tests (adapter_test.go).
var legacyRoutes = []legacyRoute{
	{"GET", "/v1/kids", "ListKids", specListKids, http.StatusOK, Deps.listKids},
	{"POST", "/v1/kids", "CreateKid", specCreateKid, http.StatusCreated, Deps.createKid},
	{"GET", "/v1/kids/{kid}", "GetKid", specGetKid, http.StatusOK, Deps.getKid},
	{"PATCH", "/v1/kids/{kid}", "UpdateKid", specUpdateKid, http.StatusOK, Deps.updateKid},
	{"DELETE", "/v1/kids/{kid}", "DeleteKid", specDeleteKid, http.StatusNoContent, Deps.deleteKid},
	{"GET", "/v1/kids/{kid}/counts", "GetKidCounts", specGetKidCounts, http.StatusOK, Deps.kidCounts},
	{"GET", "/v1/kids/{kid}/access", "ListAccess", specListAccess, http.StatusOK, Deps.listAccess},
	{"PUT", "/v1/kids/{kid}/access/{username}", "SetAccess", specSetAccess, http.StatusNoContent, Deps.setAccess},
	{"DELETE", "/v1/kids/{kid}/access/{parent}", "RemoveAccess", specRemoveAccess, http.StatusNoContent, Deps.removeAccess},
	{"DELETE", "/v1/kids/{kid}/access/{parent}", "LeaveKid", specLeaveKid, http.StatusNoContent, Deps.removeAccess},
	{"GET", "/v1/kids/{kid}/bottles", "ListBottles", specListBottles, http.StatusOK, Deps.listBottles},
	{"POST", "/v1/kids/{kid}/bottles", "CreateBottle", specCreateBottle, http.StatusCreated, Deps.createBottle},
	{"GET", "/v1/kids/{kid}/bottles/{entry}", "GetBottle", specGetBottle, http.StatusOK, Deps.getBottle},
	{"PATCH", "/v1/kids/{kid}/bottles/{entry}", "UpdateBottle", specUpdateBottle, http.StatusOK, Deps.updateBottle},
	{"DELETE", "/v1/kids/{kid}/bottles/{entry}", "DeleteBottle", specDeleteBottle, http.StatusNoContent, Deps.deleteBottle},
	{"GET", "/v1/kids/{kid}/diapers", "ListDiapers", specListDiapers, http.StatusOK, Deps.listDiapers},
	{"POST", "/v1/kids/{kid}/diapers", "CreateDiaper", specCreateDiaper, http.StatusCreated, Deps.createDiaper},
	{"GET", "/v1/kids/{kid}/diapers/{entry}", "GetDiaper", specGetDiaper, http.StatusOK, Deps.getDiaper},
	{"PATCH", "/v1/kids/{kid}/diapers/{entry}", "UpdateDiaper", specUpdateDiaper, http.StatusOK, Deps.updateDiaper},
	{"DELETE", "/v1/kids/{kid}/diapers/{entry}", "DeleteDiaper", specDeleteDiaper, http.StatusNoContent, Deps.deleteDiaper},
	{"GET", "/v1/kids/{kid}/meals", "ListMeals", specListMeals, http.StatusOK, Deps.listMeals},
	{"POST", "/v1/kids/{kid}/meals", "CreateMeal", specCreateMeal, http.StatusCreated, Deps.createMeal},
	{"GET", "/v1/kids/{kid}/meals/{entry}", "GetMeal", specGetMeal, http.StatusOK, Deps.getMeal},
	{"PATCH", "/v1/kids/{kid}/meals/{entry}", "UpdateMeal", specUpdateMeal, http.StatusOK, Deps.updateMeal},
	{"DELETE", "/v1/kids/{kid}/meals/{entry}", "DeleteMeal", specDeleteMeal, http.StatusNoContent, Deps.deleteMeal},
	{"GET", "/v1/kids/{kid}/pumping", "ListPumping", specListPumping, http.StatusOK, Deps.listPumping},
	{"POST", "/v1/kids/{kid}/pumping", "CreatePumping", specCreatePumping, http.StatusCreated, Deps.createPumping},
	{"GET", "/v1/kids/{kid}/pumping/{entry}", "GetPumping", specGetPumping, http.StatusOK, Deps.getPumping},
	{"PATCH", "/v1/kids/{kid}/pumping/{entry}", "UpdatePumping", specUpdatePumping, http.StatusOK, Deps.updatePumping},
	{"DELETE", "/v1/kids/{kid}/pumping/{entry}", "DeletePumping", specDeletePumping, http.StatusNoContent, Deps.deletePumping},
	{"GET", "/v1/kids/{kid}/sleep", "ListSleep", specListSleep, http.StatusOK, Deps.listSleep},
	{"POST", "/v1/kids/{kid}/sleep", "CreateSleep", specCreateSleep, http.StatusCreated, Deps.createSleep},
	{"GET", "/v1/kids/{kid}/sleep/{entry}", "GetSleep", specGetSleep, http.StatusOK, Deps.getSleep},
	{"PATCH", "/v1/kids/{kid}/sleep/{entry}", "UpdateSleep", specUpdateSleep, http.StatusOK, Deps.updateSleep},
	{"DELETE", "/v1/kids/{kid}/sleep/{entry}", "DeleteSleep", specDeleteSleep, http.StatusNoContent, Deps.deleteSleep},
	{"POST", "/v1/kids/{kid}/sleep/{entry}/end", "EndSleep", specEndSleep, http.StatusOK, Deps.endSleep},
	{"GET", "/v1/kids/{kid}/tummy", "ListTummy", specListTummy, http.StatusOK, Deps.listTummy},
	{"POST", "/v1/kids/{kid}/tummy", "CreateTummy", specCreateTummy, http.StatusCreated, Deps.createTummy},
	{"GET", "/v1/kids/{kid}/tummy/{entry}", "GetTummy", specGetTummy, http.StatusOK, Deps.getTummy},
	{"PATCH", "/v1/kids/{kid}/tummy/{entry}", "UpdateTummy", specUpdateTummy, http.StatusOK, Deps.updateTummy},
	{"DELETE", "/v1/kids/{kid}/tummy/{entry}", "DeleteTummy", specDeleteTummy, http.StatusNoContent, Deps.deleteTummy},
	{"POST", "/v1/kids/{kid}/tummy/{entry}/end", "EndTummy", specEndTummy, http.StatusOK, Deps.endTummy},
	{"GET", "/v1/kids/{kid}/nursing", "ListNursing", specListNursing, http.StatusOK, Deps.listNursing},
	{"POST", "/v1/kids/{kid}/nursing", "CreateNursing", specCreateNursing, http.StatusCreated, Deps.createNursing},
	{"GET", "/v1/kids/{kid}/nursing/{entry}", "GetNursing", specGetNursing, http.StatusOK, Deps.getNursing},
	{"PATCH", "/v1/kids/{kid}/nursing/{entry}", "UpdateNursing", specUpdateNursing, http.StatusOK, Deps.updateNursing},
	{"DELETE", "/v1/kids/{kid}/nursing/{entry}", "DeleteNursing", specDeleteNursing, http.StatusNoContent, Deps.deleteNursing},
	{"POST", "/v1/kids/{kid}/nursing/{entry}/end", "EndNursing", specEndNursing, http.StatusOK, Deps.endNursing},
	{"POST", "/v1/kids/{kid}/nursing/{entry}/side", "SwitchNursingSide", specSwitchNursingSide, http.StatusOK, Deps.switchNursingSide},
	{"GET", "/v1/kids/{kid}/growth", "ListGrowth", specListGrowth, http.StatusOK, Deps.listGrowth},
	{"POST", "/v1/kids/{kid}/growth", "CreateGrowth", specCreateGrowth, http.StatusCreated, Deps.createGrowth},
	{"GET", "/v1/kids/{kid}/growth/curves", "GetGrowthCurves", specGetGrowthCurves, http.StatusOK, Deps.growthCurves},
	{"GET", "/v1/kids/{kid}/growth/{entry}", "GetGrowth", specGetGrowth, http.StatusOK, Deps.getGrowth},
	{"PATCH", "/v1/kids/{kid}/growth/{entry}", "UpdateGrowth", specUpdateGrowth, http.StatusOK, Deps.updateGrowth},
	{"DELETE", "/v1/kids/{kid}/growth/{entry}", "DeleteGrowth", specDeleteGrowth, http.StatusNoContent, Deps.deleteGrowth},
	{"GET", "/v1/kids/{kid}/visits", "ListVisits", specListVisits, http.StatusOK, Deps.listVisits},
	{"POST", "/v1/kids/{kid}/visits", "CreateVisit", specCreateVisit, http.StatusCreated, Deps.createVisit},
	{"GET", "/v1/kids/{kid}/visits/{entry}", "GetVisit", specGetVisit, http.StatusOK, Deps.getVisit},
	{"PATCH", "/v1/kids/{kid}/visits/{entry}", "UpdateVisit", specUpdateVisit, http.StatusOK, Deps.updateVisit},
	{"DELETE", "/v1/kids/{kid}/visits/{entry}", "DeleteVisit", specDeleteVisit, http.StatusNoContent, Deps.deleteVisit},
	{"POST", "/v1/kids/{kid}/visits/{entry}/outcome", "RecordVisitOutcome", specRecordVisitOutcome, http.StatusOK, Deps.recordOutcome},
	{"GET", "/v1/kids/{kid}/symptoms", "ListSymptoms", specListSymptoms, http.StatusOK, Deps.listSymptoms},
	{"POST", "/v1/kids/{kid}/symptoms", "CreateSymptom", specCreateSymptom, http.StatusCreated, Deps.createSymptom},
	{"GET", "/v1/kids/{kid}/symptoms/{entry}", "GetSymptom", specGetSymptom, http.StatusOK, Deps.getSymptom},
	{"PATCH", "/v1/kids/{kid}/symptoms/{entry}", "UpdateSymptom", specUpdateSymptom, http.StatusOK, Deps.updateSymptom},
	{"DELETE", "/v1/kids/{kid}/symptoms/{entry}", "DeleteSymptom", specDeleteSymptom, http.StatusNoContent, Deps.deleteSymptom},
	{"GET", "/v1/kids/{kid}/medications", "ListMedications", specListMedications, http.StatusOK, Deps.listMedications},
	{"POST", "/v1/kids/{kid}/medications", "CreateMedication", specCreateMedication, http.StatusCreated, Deps.createMedication},
	{"GET", "/v1/kids/{kid}/medications/{entry}", "GetMedication", specGetMedication, http.StatusOK, Deps.getMedication},
	{"PATCH", "/v1/kids/{kid}/medications/{entry}", "UpdateMedication", specUpdateMedication, http.StatusOK, Deps.updateMedication},
	{"DELETE", "/v1/kids/{kid}/medications/{entry}", "DeleteMedication", specDeleteMedication, http.StatusNoContent, Deps.deleteMedication},
	{"GET", "/v1/kids/{kid}/medication-doses", "ListDoses", specListDoses, http.StatusOK, Deps.listDoses},
	{"POST", "/v1/kids/{kid}/medication-doses", "CreateDose", specCreateDose, http.StatusCreated, Deps.createDose},
	{"GET", "/v1/kids/{kid}/medication-doses/{entry}", "GetDose", specGetDose, http.StatusOK, Deps.getDose},
	{"PATCH", "/v1/kids/{kid}/medication-doses/{entry}", "UpdateDose", specUpdateDose, http.StatusOK, Deps.updateDose},
	{"DELETE", "/v1/kids/{kid}/medication-doses/{entry}", "DeleteDose", specDeleteDose, http.StatusNoContent, Deps.deleteDose},
	{"GET", "/v1/kids/{kid}/vaccines", "GetKidVaccines", specGetKidVaccines, http.StatusOK, Deps.kidVaccines},
	{"GET", "/v1/kids/{kid}/vaccinations", "ListVaccinations", specListVaccinations, http.StatusOK, Deps.listVaccinations},
	{"POST", "/v1/kids/{kid}/vaccinations", "CreateVaccination", specCreateVaccination, http.StatusCreated, Deps.createVaccination},
	{"GET", "/v1/kids/{kid}/vaccinations/{administration}", "GetVaccination", specGetVaccination, http.StatusOK, Deps.getVaccination},
	{"PATCH", "/v1/kids/{kid}/vaccinations/{administration}", "UpdateVaccination", specUpdateVaccination, http.StatusOK, Deps.updateVaccination},
	{"DELETE", "/v1/kids/{kid}/vaccinations/{administration}", "DeleteVaccination", specDeleteVaccination, http.StatusNoContent, Deps.deleteVaccination},
	{"PUT", "/v1/kids/{kid}/vaccine-dismissals/{line}", "SetVaccineDismissal", specSetVaccineDismissal, http.StatusOK, Deps.setDismissal},
	{"DELETE", "/v1/kids/{kid}/vaccine-dismissals/{line}", "ClearVaccineDismissal", specClearVaccineDismissal, http.StatusOK, Deps.clearDismissal},
	{"POST", "/v1/kids/{kid}/vaccine-dismissals", "DismissVaccinesBefore", specDismissVaccinesBefore, http.StatusOK, Deps.dismissBefore},
	{"GET", "/v1/kids/{kid}/milestones", "GetMilestones", specGetMilestones, http.StatusOK, Deps.kidMilestones},
	{"POST", "/v1/kids/{kid}/milestones", "CreateMilestone", specCreateMilestone, http.StatusCreated, Deps.createMilestone},
	{"GET", "/v1/kids/{kid}/milestones/{entry}", "GetMilestone", specGetMilestone, http.StatusOK, Deps.getMilestone},
	{"PATCH", "/v1/kids/{kid}/milestones/{entry}", "UpdateMilestone", specUpdateMilestone, http.StatusOK, Deps.updateMilestone},
	{"DELETE", "/v1/kids/{kid}/milestones/{entry}", "DeleteMilestone", specDeleteMilestone, http.StatusNoContent, Deps.deleteMilestone},
	{"GET", "/v1/kids/{kid}/timeline", "ListTimeline", specListTimeline, http.StatusOK, Deps.timeline},
	{"GET", "/v1/kids/{kid}/summary", "GetSummary", specGetSummary, http.StatusOK, Deps.summary},
	{"POST", "/v1/kids/{kid}/export", "ExportPdf", specExportPdf, http.StatusOK, Deps.export},
	{"GET", "/v1/kids/{kid}/modules", "ListModules", specListModules, http.StatusOK, Deps.listModules},
	{"PUT", "/v1/kids/{kid}/modules/{module}", "SetModule", specSetModule, http.StatusNoContent, Deps.setModule},
	{"GET", "/v1/kids/{kid}/home", "GetHome", specGetHome, http.StatusOK, Deps.home},
	{"PUT", "/v1/kids/{kid}/push-devices/{device}", "SetPushOptin", specSetPushOptin, http.StatusNoContent, Deps.setOptin},
	{"DELETE", "/v1/kids/{kid}/push-devices/{device}", "ClearPushOptin", specClearPushOptin, http.StatusNoContent, Deps.clearOptin},
	{"PUT", "/v1/kids/{kid}/ntfy", "SetNtfyOptin", specSetNtfyOptin, http.StatusNoContent, Deps.setNtfyOptin},
	{"DELETE", "/v1/kids/{kid}/ntfy", "ClearNtfyOptin", specClearNtfyOptin, http.StatusNoContent, Deps.clearNtfyOptin},
	{"GET", "/v1/kids/{kid}/visits/{entry}/calendar", "GetVisitCalendar", specGetVisitCalendar, http.StatusOK, Deps.visitCalendar},
}
