package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/httpapi"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
	"github.com/davcs86/happybabytracker/api/tools/record-goldens/golden"
)

// fixtureT0 is the fake clock's reading when each fixture starts; every fixture is finished before golden.T0.
var fixtureT0 = time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)

var fixtures = []struct {
	name string
	fill func(*fixtureEnv) error
}{
	{"hbt-v12-empty.db", func(*fixtureEnv) error { return nil }},
	{"hbt-v12-full.db", fillFull},
	{"hbt-v12-accounts.db", fillAccounts},
}

// fakeClock is the clock of the store calls and of the API's Deps.Now while a fixture is written.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Set(t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if t.Before(c.t) {
		panic("fake clock moved back")
	}
	c.t = t
}

// fixtureEnv writes one fixture: accounts through the store calls the CLI, the admin routes and the token routes
// make (so tokens are known test values), everything else through today's API in process.
type fixtureEnv struct {
	ctx context.Context
	st  *store.Store
	clk *fakeClock
	h   http.Handler
	ids map[string]string // username → parent or admin id
}

func (e *fixtureEnv) now() time.Time { return e.clk.Now() }

// tick moves the clock a minute, so each write has its own second.
func (e *fixtureEnv) tick() { e.clk.Set(e.now().Add(time.Minute)) }

// writeFixtures writes each fixture with today's store and API; logical.sha256 lists each file's golden.LogicalSum.
func writeFixtures(dir string) error {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	var sums strings.Builder
	for _, f := range fixtures {
		if err := writeFixture(filepath.Join(dir, f.name), f.fill); err != nil {
			return fmt.Errorf("%s: %w", f.name, err)
		}
		sum, err := golden.LogicalSum(filepath.Join(dir, f.name))
		if err != nil {
			return fmt.Errorf("%s: %w", f.name, err)
		}
		fmt.Fprintf(&sums, "%s  %s\n", sum, f.name)
	}
	return os.WriteFile(filepath.Join(dir, "logical.sha256"), []byte(sums.String()), 0o644)
}

func writeFixture(dst string, fill func(*fixtureEnv) error) error {
	tmp, err := os.MkdirTemp("", "hbt-fixture-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	st, err := store.Open(tmp)
	if err != nil {
		return err
	}
	clk := &fakeClock{t: fixtureT0}
	e := &fixtureEnv{ctx: context.Background(), st: st, clk: clk, h: httpapi.NewHandler(golden.Deps(st, clk.Now)),
		ids: map[string]string{}}
	if err := fill(e); err != nil {
		st.Close()
		return err
	}
	if !e.now().Before(golden.T0) {
		st.Close()
		return fmt.Errorf("the fixture ends at %s, not before golden.T0", e.now().Format(time.RFC3339))
	}
	// Closing the last connection checkpoints the WAL into the file and removes it.
	if err := st.Close(); err != nil {
		return err
	}
	db := filepath.Join(tmp, golden.DBFile)
	for _, side := range []string{"-wal", "-shm"} {
		if _, err := os.Stat(db + side); err == nil {
			return fmt.Errorf("%s%s left after close", golden.DBFile, side)
		}
	}
	if err := checkVersion(db); err != nil {
		return err
	}
	return copyFile(db, dst)
}

func checkVersion(path string) error {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro")
	if err != nil {
		return err
	}
	defer db.Close()
	var v string
	if err := db.QueryRow(`SELECT value FROM meta WHERE key = 'schema_version'`).Scan(&v); err != nil {
		return err
	}
	if v != "12" {
		return fmt.Errorf("schema_version %s, want 12", v)
	}
	return nil
}

// tableCounts maps every table to its row count.
func tableCounts(path string) (map[string]int, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&immutable=1")
	if err != nil {
		return nil, err
	}
	defer db.Close()
	rows, err := db.Query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	var names []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			rows.Close()
			return nil, err
		}
		names = append(names, n)
	}
	rows.Close()
	out := map[string]int{}
	for _, n := range names {
		var c int
		if err := db.QueryRow(`SELECT COUNT(*) FROM "` + n + `"`).Scan(&c); err != nil {
			return nil, err
		}
		out[n] = c
	}
	return out, nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}

// ---- accounts, through the store ----

// checkUsername refuses a name today's API would not accept or would change (auth.NormalizeUsername).
func checkUsername(u string) error {
	if n, ok := auth.NormalizeUsername(u); !ok || n != u {
		return fmt.Errorf("username %q is not one today's API accepts as is", u)
	}
	return nil
}

func tokenHash(plain string) []byte { return auth.HashToken(plain) }

// inviteToken and resetToken are the plain one-time tokens the fixtures issue: test values.
func inviteToken(username string) string { return "legacy-fixture-invite-" + username }
func resetToken(username string) string  { return "legacy-fixture-reset-" + username }

func (e *fixtureEnv) admin(username string) error {
	if err := checkUsername(username); err != nil {
		return err
	}
	hash, err := auth.HashAdminPassword(golden.FixturePassword)
	if err != nil {
		return err
	}
	a, err := e.st.CreateFirstAdmin(e.ctx, username, hash, e.now())
	if err != nil {
		return err
	}
	e.ids[username] = a.ID
	e.tick()
	return nil
}

// parent is the admin's "add parent": the parent and an invite (InviteTTL), as POST /v1/admin/parents writes them.
func (e *fixtureEnv) parent(username, displayName string) error {
	if err := checkUsername(username); err != nil {
		return err
	}
	p, err := e.st.CreateParent(e.ctx, username, displayName, e.now())
	if err != nil {
		return fmt.Errorf("parent %s: %w", username, err)
	}
	e.ids[username] = p.ID
	if err := e.st.IssueToken(e.ctx, model.TokenInvite, p.ID, tokenHash(inviteToken(username)), e.now().Add(constants.InviteTTL)); err != nil {
		return err
	}
	e.tick()
	return nil
}

// redeemLocal spends the invite with the fixture password (POST /v1/tokens/{token}/redeem).
func (e *fixtureEnv) redeemLocal(username string) error {
	hash, err := auth.HashPassword(golden.FixturePassword)
	if err != nil {
		return err
	}
	if _, err := e.st.RedeemToken(e.ctx, tokenHash(inviteToken(username)), hash, e.now()); err != nil {
		return fmt.Errorf("redeem %s: %w", username, err)
	}
	e.tick()
	return nil
}

// redeemSSO spends the invite with an SSO identity, which also signs the parent in (POST …/redeem-oidc).
func (e *fixtureEnv) redeemSSO(username, label string) error {
	now := e.now()
	if err := e.st.RedeemInviteOIDC(e.ctx, tokenHash(inviteToken(username)), golden.Issuer, "sub-"+username,
		tokenHash(golden.SessionToken(username)), now, now.Add(constants.ParentSessionTTL), label); err != nil {
		return fmt.Errorf("redeem sso %s: %w", username, err)
	}
	e.tick()
	return nil
}

// signIn stores username's fixture session (golden.SessionToken), as a sign-in does.
func (e *fixtureEnv) signIn(kind, username, label string) error {
	ttl := constants.ParentSessionTTL
	if kind == "admin" {
		ttl, label = constants.AdminSessionTTL, ""
	}
	now := e.now()
	if _, err := e.st.CreateSession(e.ctx, kind, e.ids[username], tokenHash(golden.SessionToken(username)), now, now.Add(ttl), label); err != nil {
		return fmt.Errorf("session %s: %w", username, err)
	}
	e.tick()
	return nil
}

// link adds username's SSO identity sub-<username> at golden.Issuer (Link SSO).
func (e *fixtureEnv) link(kind, username string) error {
	p := model.Principal{Kind: kind, ParentID: e.ids[username]}
	if kind == "admin" {
		p = model.Principal{Kind: kind, AdminID: e.ids[username]}
	}
	if err := e.st.LinkIdentity(e.ctx, p, golden.Issuer, "sub-"+username, e.now()); err != nil {
		return fmt.Errorf("link %s: %w", username, err)
	}
	e.tick()
	return nil
}

func (e *fixtureEnv) disable(username string) error {
	if err := e.st.SetParentDisabled(e.ctx, e.ids[username], true, e.now()); err != nil {
		return fmt.Errorf("disable %s: %w", username, err)
	}
	e.tick()
	return nil
}

// ---- everything else, through the API ----

// api sends body as username's fixture session at the fake clock and decodes a JSON answer; anything but 2xx fails.
func (e *fixtureEnv) api(username, method, path string, body any) (map[string]any, error) {
	var raw []byte
	if body != nil {
		var err error
		if raw, err = json.Marshal(body); err != nil {
			return nil, err
		}
	}
	rec := golden.Do(e.h, method, path, golden.SessionToken(username), raw)
	if rec.Code < 200 || rec.Code > 299 {
		return nil, fmt.Errorf("%s %s: %d %s", method, path, rec.Code, rec.Body.String())
	}
	e.tick()
	out := map[string]any{}
	if strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") && rec.Body.Len() > 0 {
		if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
			return nil, err
		}
	}
	return out, nil
}

// create posts body and returns the new row's id.
func (e *fixtureEnv) create(username, path string, body any) (string, error) {
	m, err := e.api(username, http.MethodPost, path, body)
	if err != nil {
		return "", err
	}
	id, ok := m["id"].(string)
	if !ok {
		return "", fmt.Errorf("POST %s: no id in the answer", path)
	}
	return id, nil
}

// at is a kid-local wall time in zone, as the API's RFC 3339 input.
func at(zone *time.Location, s string) string {
	t, err := time.ParseInLocation("2006-01-02 15:04", s, zone)
	if err != nil {
		panic(err)
	}
	return t.UTC().Format(time.RFC3339)
}

func amount(unit string, n int) map[string]any { return map[string]any{"unit": unit, "amount": n} }
