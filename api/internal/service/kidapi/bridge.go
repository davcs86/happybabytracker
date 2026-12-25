package kidapi

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/reflect/protoreflect"

	"github.com/davcs86/happybabytracker/api/internal/cause"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// place is where a request's fields other than the path's go: the handler's JSON body or its query.
type place int

const (
	placeNone place = iota
	placeBody
	placeQuery
)

// out is the shape of a handler's answer.
type out int

const (
	outJSON  out = iota // the JSON body is the response, or its field wrap
	outEmpty            // no body
	outFile             // the body is a file: the response's File
)

// pathValue names the request field that fills the path value name; field "" fills it with the caller's id.
type pathValue struct{ field, name string }

// spec is how one RPC reaches its handler.
type spec struct {
	route string // "METHOD /pattern", the handler's request line
	path  []pathValue
	place place
	wrap  string
	out   out
}

// clearField names the request fields an update sets to null.
const clearField = "clear"

// serve runs h for the RPC's request msg as the handler always ran: the caller as a parent, their role on the kid,
// the path values, the body or query built from msg's fields; it turns the handler's answer into the response.
func serve[Res any, PRes interface {
	*Res
	proto.Message
}](ctx context.Context, a *API, msg proto.Message, sp *spec, h func(Deps, http.ResponseWriter, *http.Request)) (*connect.Response[Res], error) {
	p := principal.FromContext(ctx)
	ctx = context.WithValue(ctx, principalKey, model.Principal{Kind: "parent", ParentID: p.UserID})
	fields := msg.ProtoReflect()
	method, pattern, _ := strings.Cut(sp.route, " ")
	path := pattern
	values := map[string]string{}
	for _, pv := range sp.path {
		v := p.UserID
		if pv.field != "" {
			v = fields.Get(fields.Descriptor().Fields().ByName(protoreflect.Name(pv.field))).String()
		}
		values[pv.name] = v
		path = strings.Replace(path, "{"+pv.name+"}", url.PathEscape(v), 1)
	}
	if kid, ok := values["kid"]; ok {
		role, err := a.d.Store.RoleFor(ctx, kid, p.UserID)
		if errors.Is(err, store.ErrNotFound) {
			return nil, notFound()
		}
		if err != nil {
			return nil, a.internal(ctx, sp.route, err)
		}
		ctx = context.WithValue(ctx, kidRoleKey, role)
	}
	legacy := legacyMessage(fields, sp.path)
	var body []byte
	switch sp.place {
	case placeBody:
		b, err := json.Marshal(legacy)
		if err != nil {
			return nil, a.internal(ctx, sp.route, err)
		}
		body = b
	case placeQuery:
		q := url.Values{}
		for k, v := range legacy {
			q.Set(k, queryValue(v))
		}
		if len(q) > 0 {
			path += "?" + q.Encode()
		}
	}
	r, err := http.NewRequestWithContext(ctx, method, path, bytes.NewReader(body))
	if err != nil {
		return nil, a.internal(ctx, sp.route, err)
	}
	for name, v := range values {
		r.SetPathValue(name, v)
	}
	rec := &answer{header: http.Header{}, status: http.StatusOK}
	r.Body = http.MaxBytesReader(rec, r.Body, constants.MaxBodyBytes)
	h(a.d, rec, r)
	if n := rec.outcome; n != nil {
		a.log.InfoContext(ctx, "visit outcome", constants.LogFieldOutcomeGrowth, n[0], constants.LogFieldOutcomeVaccinations, n[1],
			constants.LogFieldOutcomeMedications, n[2])
	}
	if rec.status >= 300 {
		return nil, a.refusal(ctx, sp.route, rec)
	}
	res := PRes(new(Res))
	switch sp.out {
	case outEmpty:
	case outFile:
		_, params, err := mime.ParseMediaType(rec.header.Get("Content-Disposition"))
		if err != nil {
			return nil, a.internal(ctx, sp.route, err)
		}
		file := &apiv1.File{Content: rec.body.Bytes(), ContentType: rec.header.Get("Content-Type"), Filename: params["filename"]}
		rf := res.ProtoReflect()
		rf.Set(rf.Descriptor().Fields().ByName("file"), protoreflect.ValueOfMessage(file.ProtoReflect()))
	default:
		if err := fromLegacyJSON(rec.body.Bytes(), sp.wrap, res); err != nil {
			return nil, a.internal(ctx, sp.route, err)
		}
	}
	return connect.NewResponse((*Res)(res)), nil
}

// requestKeyPattern is what a key may be: the kit passes the header of these methods on unread.
var requestKeyPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{22,64}$`)

// serveOnce is serve for a method that adds an entry: the store keeps the request's Idempotency-Key, if it has one, with
// the entry (an outcome's with its visit), and answers a repeat with it.
func serveOnce[Res any, PRes interface {
	*Res
	proto.Message
}](ctx context.Context, a *API, req connect.AnyRequest, sp *spec, h func(Deps, http.ResponseWriter, *http.Request)) (*connect.Response[Res], error) {
	msg := req.Any().(proto.Message)
	if keys := req.Header().Values("Idempotency-Key"); len(keys) > 0 {
		if len(keys) > 1 || !requestKeyPattern.MatchString(keys[0]) {
			return nil, rpc.Refuse(connect.CodeInvalidArgument, "idempotency_key_not_supported")
		}
		// The same outcome may come from a form that shows a newer revision: the store finds the key before it compares that.
		content := proto.Clone(msg)
		if revision := msg.ProtoReflect().Descriptor().Fields().ByName("revision"); revision != nil {
			content.ProtoReflect().Clear(revision)
		}
		sent, err := proto.MarshalOptions{Deterministic: true}.Marshal(content)
		if err != nil {
			return nil, a.internal(ctx, sp.route, err)
		}
		hash := sha256.Sum256(sent)
		ctx = store.WithRequestKey(ctx, keys[0], hash[:])
	}
	return serve[Res, PRes](ctx, a, msg, sp, h)
}

// answer holds the handler's answer, and the facts its log line carried.
type answer struct {
	header  http.Header
	status  int
	wrote   bool
	body    bytes.Buffer
	cause   string
	outcome *[3]int // growth, vaccinations, medications created by a visit outcome
}

func (r *answer) Header() http.Header { return r.header }

func (r *answer) WriteHeader(code int) {
	if !r.wrote {
		r.status, r.wrote = code, true
	}
}

func (r *answer) Write(b []byte) (int, error) {
	r.WriteHeader(http.StatusOK)
	return r.body.Write(b)
}

// recorder is w's answer; nil when w did not come from serve.
func recorder(w http.ResponseWriter) *answer {
	a, _ := w.(*answer)
	return a
}

// noteCause hands the cause of an internal error to the call's log line; the first one wins.
func noteCause(w http.ResponseWriter, err error) {
	if rec := recorder(w); rec != nil && rec.cause == "" {
		rec.cause = cause.Of(err)
	}
}

func notFound() error { return connect.NewError(connect.CodeNotFound, errors.New("not found")) }

// internal logs the cause's class and returns an opaque error; the cause may name a table or a file.
func (a *API) internal(ctx context.Context, route string, err error) error {
	a.log.ErrorContext(ctx, "kidapi: call failed", slog.String("route", route), slog.String(constants.LogFieldCause, cause.Of(err)))
	return connect.NewError(connect.CodeInternal, errors.New("internal error"))
}

// refusal turns the handler's refusal into the Connect error with the same name; a 404 is the kit's own not found.
func (a *API) refusal(ctx context.Context, route string, rec *answer) error {
	var b struct {
		Error string `json:"error"`
		Field string `json:"field"`
	}
	_ = json.Unmarshal(rec.body.Bytes(), &b)
	var opts []rpc.RefusalOption
	if b.Field != "" {
		opts = append(opts, rpc.WithField(b.Field))
	}
	switch {
	case rec.status == http.StatusNotFound && b.Error == "not_found":
		return notFound()
	case rec.status == http.StatusNotFound:
		return rpc.Refuse(connect.CodeNotFound, b.Error, opts...)
	case rec.status == http.StatusBadRequest || rec.status == http.StatusUnprocessableEntity:
		return rpc.Refuse(connect.CodeInvalidArgument, b.Error, opts...)
	case rec.status == http.StatusRequestEntityTooLarge:
		return rpc.Refuse(connect.CodeResourceExhausted, b.Error, opts...)
	case rec.status == http.StatusConflict:
		return rpc.Refuse(connect.CodeFailedPrecondition, b.Error, opts...)
	case rec.status == http.StatusForbidden:
		return connect.NewError(connect.CodePermissionDenied, errors.New("permission denied"))
	case rec.status == http.StatusUnauthorized:
		return connect.NewError(connect.CodeUnauthenticated, errors.New("authentication required"))
	case rec.status == http.StatusServiceUnavailable:
		return rpc.Refuse(connect.CodeUnavailable, b.Error, opts...)
	}
	cause := rec.cause
	if cause == "" {
		cause = "status " + strconv.Itoa(rec.status)
	}
	a.log.ErrorContext(ctx, "kidapi: call failed", slog.String("route", route), slog.String(constants.LogFieldCause, cause))
	return connect.NewError(connect.CodeInternal, errors.New("internal error"))
}

// legacyMessage is m's set fields as the handler's JSON took them, leaving out the path's: a StringList is its
// values, and each name in a message's clear field becomes a null.
func legacyMessage(m protoreflect.Message, path []pathValue) map[string]any {
	out := map[string]any{}
	m.Range(func(fd protoreflect.FieldDescriptor, v protoreflect.Value) bool {
		name := string(fd.Name())
		for _, pv := range path {
			if pv.field == name {
				return true
			}
		}
		if name == clearField && fd.IsList() {
			for i := range v.List().Len() {
				out[v.List().Get(i).String()] = nil
			}
			return true
		}
		out[name] = legacyValue(fd, v)
		return true
	})
	return out
}

func legacyValue(fd protoreflect.FieldDescriptor, v protoreflect.Value) any {
	switch {
	case fd.IsList():
		l := v.List()
		items := make([]any, l.Len())
		for i := range l.Len() {
			items[i] = legacyScalar(fd, l.Get(i))
		}
		return items
	case fd.IsMap():
		m := map[string]any{}
		v.Map().Range(func(k protoreflect.MapKey, mv protoreflect.Value) bool {
			m[k.String()] = legacyScalar(fd.MapValue(), mv)
			return true
		})
		return m
	}
	return legacyScalar(fd, v)
}

func legacyScalar(fd protoreflect.FieldDescriptor, v protoreflect.Value) any {
	if fd.Kind() != protoreflect.MessageKind {
		return v.Interface()
	}
	if fd.Message().FullName() == stringListName {
		l := v.Message().Get(fd.Message().Fields().ByName("values")).List()
		items := make([]any, l.Len())
		for i := range l.Len() {
			items[i] = l.Get(i).String()
		}
		return items
	}
	return legacyMessage(v.Message(), nil)
}

var stringListName = (&apiv1.StringList{}).ProtoReflect().Descriptor().FullName()

// queryValue spells a query field as the handler parses it.
func queryValue(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case float64:
		return strconv.FormatFloat(x, 'f', -1, 64)
	}
	return fmt.Sprint(v)
}

// unions are the messages whose handler JSON is flat: the discriminator names the oneof field that holds the rest.
var unions = map[protoreflect.FullName]string{
	(&apiv1.TimelineItem{}).ProtoReflect().Descriptor().FullName(): "type",
	(&apiv1.DueItem{}).ProtoReflect().Descriptor().FullName():      "kind",
}

var latestEntryName = (&apiv1.LatestEntry{}).ProtoReflect().Descriptor().FullName()

// fromLegacyJSON reads the handler's JSON body into res, under its field wrap when one is named.
func fromLegacyJSON(body []byte, wrap string, res proto.Message) error {
	dec := json.NewDecoder(bytes.NewReader(body))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return err
	}
	if wrap != "" {
		v = map[string]any{wrap: v}
	}
	b, err := json.Marshal(toProtoShape(v, res.ProtoReflect().Descriptor()))
	if err != nil {
		return err
	}
	return protojson.Unmarshal(b, res)
}

// toProtoShape rewrites the handler's JSON for md: a union's flat object nests under its oneof field, and a map of
// LatestEntry wraps each value as item (a null as an empty entry).
func toProtoShape(v any, md protoreflect.MessageDescriptor) any {
	obj, ok := v.(map[string]any)
	if !ok {
		return v
	}
	if key, ok := unions[md.FullName()]; ok {
		kind, _ := obj[key].(string)
		fd := md.Fields().ByName(protoreflect.Name(kind))
		if fd == nil || fd.ContainingOneof() == nil {
			return obj // protojson refuses the unknown keys
		}
		// The union's own at (the row's time) is also the entry's at when the entry has one.
		outerAt := md.Fields().ByName("at") != nil
		inner := map[string]any{}
		for k, x := range obj {
			if k == key || k == "at" && outerAt && fd.Message().Fields().ByName("at") == nil {
				continue
			}
			inner[k] = x
		}
		out := map[string]any{key: kind, kind: toProtoShape(inner, fd.Message())}
		if at, ok := obj["at"]; ok && outerAt {
			out["at"] = at
		}
		return out
	}
	for k, x := range obj {
		fd := md.Fields().ByName(protoreflect.Name(k))
		if fd == nil || fd.Kind() != protoreflect.MessageKind && !fd.IsMap() {
			continue
		}
		switch {
		case fd.IsMap():
			vd := fd.MapValue()
			m, ok := x.(map[string]any)
			if !ok || vd.Kind() != protoreflect.MessageKind {
				continue
			}
			for mk, mv := range m {
				if vd.Message().FullName() == latestEntryName {
					if mv == nil {
						m[mk] = map[string]any{}
					} else {
						m[mk] = map[string]any{"item": toProtoShape(mv, vd.Message().Fields().ByName("item").Message())}
					}
					continue
				}
				m[mk] = toProtoShape(mv, vd.Message())
			}
		case fd.IsList():
			if l, ok := x.([]any); ok {
				for i := range l {
					l[i] = toProtoShape(l[i], fd.Message())
				}
			}
		default:
			obj[k] = toProtoShape(x, fd.Message())
		}
	}
	return obj
}
