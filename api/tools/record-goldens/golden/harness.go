package golden

import (
	"bytes"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/httpapi"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// DBFile is the name store.Open gives the database in its data dir.
const DBFile = "happybabytracker.db"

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
	if err := os.WriteFile(filepath.Join(dir, DBFile), raw, 0o600); err != nil {
		return Response{}, nil, err
	}
	st, err := store.Open(dir)
	if err != nil {
		return Response{}, nil, err
	}
	defer st.Close()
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
