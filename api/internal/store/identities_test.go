package store

import (
	"database/sql"
	"encoding/hex"
	"errors"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

const testIss = "https://issuer.example"

// mustOIDCIdentity links (iss, sub) to the principal as the store's links do.
func mustOIDCIdentity(t *testing.T, s *Store, principalID, iss, sub string) {
	t.Helper()
	if err := s.inTx(ctx, func(tx *sql.Tx) error { return linkSSO(ctx, tx, principalID, iss, sub, t0) }); err != nil {
		t.Fatal(err)
	}
}

func sessionLabel(t *testing.T, s *Store, hash string) (kind string, label sql.NullString) {
	t.Helper()
	if err := s.r.QueryRow(`SELECT CASE WHEN EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = s.user_id) THEN 'parent' ELSE 'admin' END,
		device_label FROM sessions s WHERE token_hash = ?`, hex.EncodeToString([]byte(hash))).Scan(&kind, &label); err != nil {
		t.Fatal(err)
	}
	return kind, label
}

func TestOIDCLoginParentAndAdmin(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	a := mustAdmin(t, s)
	mustOIDCIdentity(t, s, p.ID, testIss, "sub-ana")
	mustOIDCIdentity(t, s, a.ID, testIss, "sub-admin")
	pExp, aExp := t0.Add(30*24*time.Hour), t0.Add(12*time.Hour)

	kind, exp, err := s.OIDCLogin(ctx, testIss, "sub-ana", []byte("p-tok"), t0, pExp, aExp, "Firefox on Mac")
	if err != nil || kind != "parent" || !exp.Equal(pExp) {
		t.Fatalf("parent: %q %v %v", kind, exp, err)
	}
	got, err := s.SessionByToken(ctx, []byte("p-tok"), t0)
	if err != nil || got.ParentID != p.ID || got.AdminID != "" {
		t.Fatalf("parent session = %+v, %v", got, err)
	}
	if _, label := sessionLabel(t, s, "p-tok"); label.String != "Firefox on Mac" {
		t.Errorf("parent label = %v", label)
	}

	kind, exp, err = s.OIDCLogin(ctx, testIss, "sub-admin", []byte("a-tok"), t0, pExp, aExp, "Firefox on Mac")
	if err != nil || kind != "admin" || !exp.Equal(aExp) {
		t.Fatalf("admin: %q %v %v", kind, exp, err)
	}
	got, err = s.SessionByToken(ctx, []byte("a-tok"), t0)
	if err != nil || got.AdminID != a.ID || got.ParentID != "" {
		t.Fatalf("admin session = %+v, %v", got, err)
	}
	if _, label := sessionLabel(t, s, "a-tok"); label.Valid {
		t.Errorf("admin label = %v, want NULL", label)
	}

	if _, _, err := s.OIDCLogin(ctx, testIss, "sub-unknown", []byte("u-tok"), t0, pExp, aExp, ""); !errors.Is(err, ErrNotLinked) {
		t.Errorf("unknown pair: %v, want ErrNotLinked", err)
	}
	if _, _, err := s.OIDCLogin(ctx, "https://other.example", "sub-ana", []byte("o-tok"), t0, pExp, aExp, ""); !errors.Is(err, ErrNotLinked) {
		t.Errorf("another issuer: %v, want ErrNotLinked", err)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM sessions`); n != 2 {
		t.Errorf("%d sessions, want 2", n)
	}
}

func TestOIDCLoginNeverMatchesALocalRow(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	if err := s.SetPassword(ctx, p.ID, "h", "", t0); err != nil {
		t.Fatal(err)
	}
	mustAdmin(t, s)
	for _, sub := range []string{"ana", "root-admin"} {
		if _, _, err := s.OIDCLogin(ctx, "local", sub, []byte("tok-"+sub), t0, t0.Add(time.Hour), t0.Add(time.Hour), ""); !errors.Is(err, ErrNotLinked) {
			t.Errorf("(local, %s): %v, want ErrNotLinked", sub, err)
		}
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM sessions`); n != 0 {
		t.Errorf("%d sessions, want 0", n)
	}
}

func TestOIDCLoginDisabledParentPurges(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	other := mustParent(t, s, "bob")
	mustOIDCIdentity(t, s, p.ID, testIss, "sub-ana")
	if err := s.SetParentDisabled(ctx, p.ID, true, t0); err != nil {
		t.Fatal(err)
	}
	exp := t0.Add(time.Hour)
	mustSession(t, s, "parent", p.ID, []byte("a1"), exp)
	mustSession(t, s, "parent", p.ID, []byte("a2"), exp)
	mustSession(t, s, "parent", other.ID, []byte("b1"), exp)
	mustDevice(t, s, other.ID, "https://push.example.com/b")
	for q, args := range map[string][]any{
		`INSERT INTO push_subscriptions(id, parent_id, endpoint, p256dh, auth, label, created_at, updated_at) VALUES (?, ?, ?, 'k', 'a', 'Phone', 100, 100)`: {model.NewID(), p.ID, "https://push.example.com/a"},
		`INSERT INTO ntfy_topics(parent_id, topic, created_at) VALUES (?, 'hbt-anatopic', 0)`:                                                                {p.ID},
	} {
		if _, err := s.w.Exec(q, args...); err != nil {
			t.Fatal(err)
		}
	}

	for i := range 2 {
		if _, _, err := s.OIDCLogin(ctx, testIss, "sub-ana", []byte("new"), t0, exp, exp, ""); !errors.Is(err, ErrNotLinked) {
			t.Fatalf("call %d: %v, want ErrNotLinked", i, err)
		}
		for q, want := range map[string]int{
			`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:             0,
			`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`: 0,
			`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`:        0,
		} {
			if n := scalar(t, s, q, p.ID); n != want {
				t.Errorf("call %d: %s = %d, want %d", i, q, n, want)
			}
		}
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM sessions WHERE user_id = ?`, other.ID); n != 1 {
		t.Errorf("the other parent's sessions = %d, want 1", n)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`, other.ID); n != 1 {
		t.Errorf("the other parent's devices = %d, want 1", n)
	}
}

func TestPairBelongsToOnePrincipal(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	bob := mustParent(t, s, "bob")
	a := mustAdmin(t, s)
	if err := s.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: ana.ID}, testIss, "sub-x", t0); err != nil {
		t.Fatal(err)
	}
	if err := s.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: bob.ID}, testIss, "sub-x", t0); !errors.Is(err, ErrAlreadyLinked) {
		t.Errorf("second parent: %v, want ErrAlreadyLinked", err)
	}
	if _, err := s.w.Exec(`INSERT INTO identities(user_id, issuer, subject) VALUES (?, ?, 'sub-x')`, bob.ID, testIss); err == nil {
		t.Error("the identities unique key accepted the pair twice")
	}
	asAdmin := model.Principal{Kind: "admin", AdminID: a.ID}
	if err := s.LinkIdentity(ctx, asAdmin, "https://other.example", "sub-x", t0); err != nil {
		t.Fatalf("the admin, another issuer: %v", err)
	}
	if err := s.LinkIdentity(ctx, asAdmin, testIss, "sub-x", t0); !errors.Is(err, ErrAlreadyLinked) {
		t.Errorf("the parent's pair for the admin: %v, want ErrAlreadyLinked", err)
	}
	if err := s.LinkIdentity(ctx, asAdmin, testIss, "sub-y", t0); err != nil {
		t.Fatal(err)
	}
	if err := s.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: bob.ID}, testIss, "sub-y", t0); !errors.Is(err, ErrAlreadyLinked) {
		t.Errorf("the admin's pair for a parent by link: %v, want ErrAlreadyLinked", err)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM identities WHERE issuer = ? AND subject = 'sub-y' AND user_id <> ?`, testIss, a.ID) +
		scalar(t, s, `SELECT COUNT(*) FROM identities WHERE issuer = ? AND subject = 'sub-x' AND user_id <> ?`, testIss, ana.ID); n != 0 {
		t.Errorf("%d rows hold a pair under a second principal", n)
	}
	for _, c := range []struct {
		iss, sub string
		want     bool
	}{{testIss, "sub-x", true}, {testIss, "sub-y", true}, {testIss, "sub-z", false}, {"local", "ana", false}, {"local", "root-admin", false}} {
		var got bool
		err := s.inTx(ctx, func(tx *sql.Tx) (err error) {
			got, err = pairTaken(ctx, tx, c.iss, c.sub)
			return err
		})
		if err != nil || got != c.want {
			t.Errorf("pairTaken(%s, %s) = %v, %v; want %v", c.iss, c.sub, got, err, c.want)
		}
	}
}

func TestLinkIdentity(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	bob := mustParent(t, s, "bob")
	a := mustAdmin(t, s)
	asAna := model.Principal{Kind: "parent", ParentID: ana.ID}
	asBob := model.Principal{Kind: "parent", ParentID: bob.ID}
	asAdmin := model.Principal{Kind: "admin", AdminID: a.ID}

	if err := s.LinkIdentity(ctx, asAna, testIss, "sub-ana", t0); err != nil {
		t.Fatal(err)
	}
	if err := s.LinkIdentity(ctx, asAdmin, testIss, "sub-admin", t0); err != nil {
		t.Fatal(err)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer = ? AND subject = 'sub-ana' AND secret_hash IS NULL`, ana.ID, testIss); n != 1 {
		t.Errorf("parent identity rows = %d, want 1", n)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer = ? AND subject = 'sub-admin' AND secret_hash IS NULL`, a.ID, testIss); n != 1 {
		t.Errorf("admin identity rows = %d, want 1", n)
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM identities WHERE subject = 'sub-admin' AND user_id <> ?`, a.ID); n != 0 {
		t.Errorf("the admin's pair reached another user (%d rows)", n)
	}

	for _, c := range []struct {
		name     string
		p        model.Principal
		iss, sub string
	}{
		{"pair held by another parent", asBob, testIss, "sub-ana"},
		{"pair held by the admin", asBob, testIss, "sub-admin"},
		{"parent already has the issuer", asAna, testIss, "sub-ana-2"},
		{"parent's pair for the admin", asAdmin, testIss, "sub-ana"},
		{"admin already has the issuer", asAdmin, testIss, "sub-admin-2"},
	} {
		if err := s.LinkIdentity(ctx, c.p, c.iss, c.sub, t0); !errors.Is(err, ErrAlreadyLinked) {
			t.Errorf("%s: %v, want ErrAlreadyLinked", c.name, err)
		}
	}
	if err := s.LinkIdentity(ctx, asAna, "https://other.example", "sub-ana", t0); err != nil {
		t.Errorf("a second issuer: %v", err)
	}
}

func TestParentSSOLinked(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	if err := s.SetPassword(ctx, p.ID, "h", "", t0); err != nil {
		t.Fatal(err)
	}
	if got, err := s.ParentByID(ctx, p.ID); err != nil || got.SSOLinked {
		t.Fatalf("with a password only: %+v, %v; want not linked", got, err)
	}
	if err := s.LinkIdentity(ctx, model.Principal{Kind: "parent", ParentID: p.ID}, testIss, "sub-ana", t0); err != nil {
		t.Fatal(err)
	}
	if got, err := s.ParentByID(ctx, p.ID); err != nil || !got.SSOLinked || !got.HasPassword {
		t.Fatalf("after a link: %+v, %v; want linked with the password kept", got, err)
	}
	list, err := s.ListParents(ctx)
	if err != nil || len(list) != 1 || !list[0].SSOLinked {
		t.Fatalf("ListParents = %+v, %v", list, err)
	}
}

func TestUnlinkParentSSO(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	other := mustParent(t, s, "bob")
	if err := s.SetPassword(ctx, p.ID, "h", "", t0); err != nil {
		t.Fatal(err)
	}
	mustOIDCIdentity(t, s, p.ID, testIss, "sub-ana")
	mustOIDCIdentity(t, s, other.ID, testIss, "sub-bob")
	kid := mustKid(t, s, p.ID, "Kid")
	exp := t0.Add(time.Hour)
	mustSession(t, s, "parent", p.ID, []byte("a1"), exp)
	mustSession(t, s, "parent", p.ID, []byte("a2"), exp)
	mustSession(t, s, "parent", other.ID, []byte("b1"), exp)
	dev := mustDevice(t, s, p.ID, "https://push.example.com/a")
	mustDevice(t, s, other.ID, "https://push.example.com/b")
	if err := s.SetPushOptin(ctx, kid.ID, p.ID, dev.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.SetNtfyTopic(ctx, p.ID, "hbt-", false, t0); err != nil {
		t.Fatal(err)
	}
	if err := s.SetNtfyOptin(ctx, kid.ID, p.ID); err != nil {
		t.Fatal(err)
	}
	if n := scalar(t, s, `SELECT (SELECT COUNT(*) FROM push_kid_optins) + (SELECT COUNT(*) FROM ntfy_kid_optins)`); n != 2 {
		t.Fatalf("seeded opt-ins = %d, want 2", n)
	}

	for i := range 2 {
		if err := s.UnlinkParentSSO(ctx, p.ID); err != nil {
			t.Fatalf("call %d: %v", i, err)
		}
		for q, want := range map[string]int{
			`SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer <> 'local'`: 0,
			`SELECT COUNT(*) FROM identities WHERE user_id = ? AND issuer = 'local'`:  1,
			`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:                         0,
			`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`:             0,
			`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`:                    0,
			`SELECT COUNT(*) FROM ntfy_kid_optins WHERE parent_id = ?`:                0,
		} {
			if n := scalar(t, s, q, p.ID); n != want {
				t.Errorf("call %d: %s = %d, want %d", i, q, n, want)
			}
		}
	}
	if n := scalar(t, s, `SELECT COUNT(*) FROM push_kid_optins`); n != 0 {
		t.Errorf("push opt-ins = %d, want 0", n)
	}
	for q, want := range map[string]int{
		`SELECT COUNT(*) FROM identities WHERE user_id = ?`:           1,
		`SELECT COUNT(*) FROM sessions WHERE user_id = ?`:             1,
		`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`: 1,
	} {
		if n := scalar(t, s, q, other.ID); n != want {
			t.Errorf("the other parent: %s = %d, want %d", q, n, want)
		}
	}
	if _, _, err := s.OIDCLogin(ctx, testIss, "sub-ana", []byte("new"), t0, exp, exp, ""); !errors.Is(err, ErrNotLinked) {
		t.Errorf("login after unlink: %v, want ErrNotLinked", err)
	}
}

func TestUnlinkParentSSOWithoutIdentityStillPurges(t *testing.T) {
	s := openMem(t)
	p := mustParent(t, s, "ana")
	mustSession(t, s, "parent", p.ID, []byte("a1"), t0.Add(time.Hour))
	mustDevice(t, s, p.ID, "https://push.example.com/a")
	if _, _, err := s.SetNtfyTopic(ctx, p.ID, "hbt-", false, t0); err != nil {
		t.Fatal(err)
	}
	if err := s.UnlinkParentSSO(ctx, p.ID); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{
		`SELECT COUNT(*) FROM sessions WHERE user_id = ?`,
		`SELECT COUNT(*) FROM push_subscriptions WHERE parent_id = ?`,
		`SELECT COUNT(*) FROM ntfy_topics WHERE parent_id = ?`,
	} {
		if n := scalar(t, s, q, p.ID); n != 0 {
			t.Errorf("%s = %d, want 0", q, n)
		}
	}
}

func TestUnlinkParentSSOUnknownParent(t *testing.T) {
	s := openMem(t)
	if err := s.UnlinkParentSSO(ctx, "no-such-parent"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("got %v, want ErrNotFound", err)
	}
}
