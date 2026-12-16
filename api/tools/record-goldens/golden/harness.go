package golden

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/httpapi"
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
	h := httpapi.NewHandler(Deps(st, func() time.Time { return T0 }))
	rec := Do(h, g.Request.Method, g.Request.Path, SessionToken(g.As), g.Request.Body)
	resp := Response{Status: rec.Code, Headers: map[string]string{}}
	for name, v := range rec.Header() {
		resp.Headers[strings.ToLower(name)] = strings.Join(v, ", ")
	}
	if _, ok := resp.Headers["date"]; ok {
		return Response{}, nil, fmt.Errorf("a date header would make the golden depend on the wall clock")
	}
	return resp, rec.Body.Bytes(), nil
}
