package golden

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
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"connectrpc.com/connect"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
	apiv1connect "github.com/davcs86/happybabytracker/gen/happybabytracker/v1/happybabytrackerv1connect"
	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/httpapi"
	"github.com/davcs86/happybabytracker/api/internal/service/kidapi"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// DBFile is the name the legacy store gave its database in its data dir.
const DBFile = "happybabytracker.db"

// replaced are the legacy tables whose rows LoadLegacy maps onto the kit's tables; every other table is copied as is.
var replaced = []string{"meta", "parents", "admins", "identities", "admin_identities", "sessions", "kid_access"}

// legacyLoad maps the legacy accounts onto the kit's tables as the store reads them: a parent is a user with a profile
// and the parent role, the admin a user with the admin role; a local identity's subject is the user id.
var legacyLoad = []string{
	`INSERT INTO users(id, username, disabled, created_at, updated_at) SELECT id, username, disabled, created_at, updated_at FROM legacy.parents`,
	`INSERT INTO users(id, username, disabled, created_at, updated_at) SELECT id, username, 0, created_at, updated_at FROM legacy.admins`,
	`INSERT INTO profiles(user_id, display_name, unit_weight, unit_length, unit_volume, unit_temp, updated_at)
		SELECT id, display_name, unit_weight, unit_length, unit_volume, unit_temp, updated_at FROM legacy.parents`,
	`INSERT INTO assignments(user_id, role) SELECT id, 'parent' FROM legacy.parents`,
	`INSERT INTO assignments(user_id, role) SELECT id, 'admin' FROM legacy.admins`,
	`INSERT INTO identities(user_id, issuer, subject, secret_hash)
		SELECT parent_id, provider, CASE provider WHEN 'local' THEN parent_id ELSE subject END, secret_hash FROM legacy.identities`,
	`INSERT INTO identities(user_id, issuer, subject, secret_hash)
		SELECT admin_id, provider, CASE provider WHEN 'local' THEN admin_id ELSE subject END, secret_hash FROM legacy.admin_identities`,
	`INSERT INTO directory_roles(user_id, role) SELECT a.user_id, a.role FROM assignments a
		WHERE EXISTS (SELECT 1 FROM identities i WHERE i.user_id = a.user_id AND i.issuer <> 'local')`,
	`INSERT INTO sessions(token_hash, id, user_id, source, device_label, created_at, last_seen_at, expires_at)
		SELECT lower(hex(token_hash)), id, COALESCE(parent_id, admin_id), 'local', device_label, created_at, last_seen_at, expires_at FROM legacy.sessions`,
	`INSERT INTO grants(user_id, resource_type, resource_id, role) SELECT parent_id, 'kid', kid_id, role FROM legacy.kid_access`,
}

// LoadLegacy copies the legacy database at path (schema version 12) into st's empty kit store, for the replay only,
// until the importer (plan 6 Task B11): the accounts through legacyLoad, every other table row for row.
func LoadLegacy(ctx context.Context, st *store.Store, path string) (err error) {
	w := st.DB().Writer()
	if _, err := w.ExecContext(ctx, `ATTACH DATABASE ? AS legacy`, path); err != nil {
		return err
	}
	defer func() {
		if _, derr := w.ExecContext(ctx, `DETACH DATABASE legacy`); err == nil {
			err = derr
		}
	}()
	rows, err := w.QueryContext(ctx, `SELECT name FROM legacy.sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
	if err != nil {
		return err
	}
	var copied []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			rows.Close()
			return err
		}
		if !slices.Contains(replaced, name) {
			copied = append(copied, name)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	tx, err := w.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	// Foreign keys are checked at the commit: a table may reference one copied after it.
	stmts := []string{`PRAGMA defer_foreign_keys = ON`}
	stmts = append(stmts, legacyLoad...)
	for _, name := range copied {
		stmts = append(stmts, `INSERT INTO main."`+name+`" SELECT * FROM legacy."`+name+`"`)
	}
	for _, q := range stmts {
		if _, err := tx.ExecContext(ctx, q); err != nil {
			return fmt.Errorf("load the legacy fixture: %w", err)
		}
	}
	return tx.Commit()
}

// Deps is the API as the edge runs it (AUTH_MODE oidc, no Web Push, no ntfy, no NPI search) on st at the clock now.
func Deps(st *store.Store, now func() time.Time) httpapi.Deps {
	return httpapi.Deps{
		Store:    st,
		Cfg:      config.Config{InternalAPIToken: InternalToken, PublicOrigin: Origin, AuthMode: config.AuthOIDC},
		Limiter:  auth.NewLimiter(constants.LoginAttemptsPerMinute, now),
		Now:      now,
		LastTick: now,
		Log:      slog.New(slog.NewJSONHandler(io.Discard, nil)),
	}
}

// Do sends one request carrying the internal token and, unless token is empty, the session token.
func Do(h http.Handler, method, path, token string, body []byte) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, bytes.NewReader(body))
	r.Header.Set("Authorization", "Bearer "+InternalToken)
	if token != "" {
		r.Header.Set("X-Session-Token", token)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, r)
	return rec
}

// Serve answers g's request on a copy of fixture at T0, as g.As's fixture session; the fixture itself is not opened.
// The copy is loaded into the kit's store (LoadLegacy), which the API reads.
func Serve(fixture string, g *Golden) (Response, []byte, error) {
	dir, err := os.MkdirTemp("", "record-goldens-serve-")
	if err != nil {
		return Response{}, nil, err
	}
	defer os.RemoveAll(dir)
	raw, err := os.ReadFile(fixture)
	if err != nil {
		return Response{}, nil, err
	}
	legacy := filepath.Join(dir, "legacy.db")
	if err := os.WriteFile(legacy, raw, 0o600); err != nil {
		return Response{}, nil, err
	}
	st, err := store.Open(dir)
	if err != nil {
		return Response{}, nil, err
	}
	defer st.Close()
	if err := LoadLegacy(context.Background(), st, legacy); err != nil {
		return Response{}, nil, err
	}
	return serveRPC(st, g)
}

// serveRPC answers g's request with its RPC (ExportPdf or GetVisitCalendar) through the kit's chain as g.As, the API as
// the edge runs it at T0, and writes the file as the UI route serves it: the RPC's content type and file name, as an
// attachment, with no-store and nosniff.
func serveRPC(st *store.Store, g *Golden) (Response, []byte, error) {
	ctx := context.Background()
	u, err := url.Parse(g.Request.Path)
	if err != nil {
		return Response{}, nil, err
	}
	var userID string
	if err := st.DB().Reader().QueryRowContext(ctx, `SELECT id FROM users WHERE username = ?`, g.As).Scan(&userID); err != nil {
		return Response{}, nil, fmt.Errorf("the fixture user %s: %w", g.As, err)
	}
	internal, err := rpc.InternalTokenAuthenticator(InternalToken)
	if err != nil {
		return Response{}, nil, err
	}
	sessions, err := session.NewManager(st.DB(), internal, time.Hour)
	if err != nil {
		return Response{}, nil, err
	}
	token, _, err := sessions.Create(ctx, userID, "local")
	if err != nil {
		return Response{}, nil, err
	}
	discard := slog.New(slog.NewJSONHandler(io.Discard, nil))
	api := kidapi.New(kidapi.Deps{Store: st, Cfg: config.Config{PublicOrigin: Origin}, Now: func() time.Time { return T0 }}, discard)
	chain := rpc.NewHandler(maps.Clone(apiv1.Methods), []rpc.Authenticator{internal, sessions},
		acl.NewAuthorizer(st.DB(), st.Roles()), rpc.WithLogger(discard))
	mux := http.NewServeMux()
	mux.Handle(apiv1connect.NewHappybabytrackerServiceHandler(kidServer{API: api}, chain))
	srv := httptest.NewServer(mux)
	defer srv.Close()
	client := apiv1connect.NewHappybabytrackerServiceClient(srv.Client(), srv.URL)
	parts := strings.Split(strings.Trim(u.Path, "/"), "/") // v1 kids {kid} export | v1 kids {kid} visits {visit} calendar
	var file *apiv1.File
	switch {
	case g.Request.Method == http.MethodPost && len(parts) == 4 && parts[3] == "export":
		var body struct {
			From, To string
			Modules  []string
		}
		if err := json.Unmarshal(g.Request.Body, &body); err != nil {
			return Response{}, nil, err
		}
		res, err := client.ExportPdf(ctx, authorized(&apiv1.ExportPdfRequest{KidId: parts[2], From: body.From, To: body.To,
			Modules: body.Modules}, token))
		if err != nil {
			return Response{}, nil, err
		}
		file = res.Msg.GetFile()
	case g.Request.Method == http.MethodGet && len(parts) == 6 && parts[5] == "calendar":
		req := &apiv1.GetVisitCalendarRequest{KidId: parts[2], EntryId: parts[4]}
		if u.Query().Has("detail") {
			detail := u.Query().Get("detail")
			req.Detail = &detail
		}
		res, err := client.GetVisitCalendar(ctx, authorized(req, token))
		if err != nil {
			return Response{}, nil, err
		}
		file = res.Msg.GetFile()
	default:
		return Response{}, nil, fmt.Errorf("no RPC replays %s %s", g.Request.Method, u.Path)
	}
	return Response{Status: http.StatusOK, Headers: map[string]string{
		"cache-control":          "no-store",
		"content-disposition":    `attachment; filename="` + file.GetFilename() + `"`,
		"content-type":           file.GetContentType(),
		"x-content-type-options": "nosniff",
	}}, file.GetContent(), nil
}

func authorized[T any](msg *T, token string) *connect.Request[T] {
	req := connect.NewRequest(msg)
	req.Header().Set("Authorization", "Bearer "+InternalToken)
	req.Header().Set(rpc.SessionHeader, token)
	return req
}

// kidServer is the service as the kid RPCs implement it; the replay calls no other method.
type kidServer struct {
	*kidapi.API
	unserved
}

type unserved struct {
	apiv1connect.UnimplementedHappybabytrackerServiceHandler
}
