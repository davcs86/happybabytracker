package tasks_test

import (
	"bytes"
	"context"
	"crypto/ecdh"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/app"
	"github.com/davcs86/homelab-tenant-kit/go/health"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
	"github.com/davcs86/happybabytracker/api/internal/service"
	"github.com/davcs86/happybabytracker/api/internal/store"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
	"github.com/davcs86/happybabytracker/api/internal/tasks"
)

var now = time.Date(2026, 11, 20, 12, 0, 0, 0, time.UTC)

func baseEnv() map[string]string {
	return map[string]string{
		"INTERNAL_API_TOKEN": "internal-token-0123456789abcdef0123456789abcdef", "PUBLIC_ORIGIN": "http://localhost:9212",
	}
}

func testVAPIDKey(t *testing.T) string {
	t.Helper()
	k, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	return base64.RawURLEncoding.EncodeToString(k.Bytes())
}

// openDB is serve's database before tasks.List: opened and migrated.
func openDB(t *testing.T) (*kitstore.DB, acl.RoleSet) {
	t.Helper()
	ctx := context.Background()
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: t.TempDir(), Name: "happybabytracker"})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := migrations.Run(ctx, db, roles); err != nil {
		t.Fatal(err)
	}
	return db, roles
}

// list is serve's call: tasks.List with the environment env and a log into out.
func list(t *testing.T, db *kitstore.DB, env map[string]string, out *bytes.Buffer) ([]app.Task, []health.Check) {
	t.Helper()
	log := slog.New(slog.NewJSONHandler(out, nil))
	jobs, checks, err := tasks.List(service.New(db, log), app.Deps{DB: db, Log: log, Getenv: func(k string) string { return env[k] }})
	if err != nil {
		t.Fatal(err)
	}
	return jobs, checks
}

// TestListRunsTheReminderWorkerAndMarksSendingRowsUnconfirmed is legacy main's
// TestStartWithFakePushMarksSendingRowsUnconfirmed: a delivery a crashed process left mid-send is unconfirmed before
// the worker's first tick, so it is never resent.
func TestListRunsTheReminderWorkerAndMarksSendingRowsUnconfirmed(t *testing.T) {
	ctx := context.Background()
	db, roles := openDB(t)
	s := store.New(db, roles)
	p, err := s.CreateParent(ctx, "ana", "Ana", now)
	if err != nil {
		t.Fatal(err)
	}
	kid, err := s.CreateKid(ctx, model.Kid{Name: "Mia", BirthDate: "2026-01-02", Sex: "female", TimeZone: "UTC", GrowthSource: "who",
		ReminderOverdueMinutes: constants.DefaultReminderOverdueMinutes, TummyGoalMinutes: constants.DefaultTummyGoalMinutes}, p.ID, now)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateMedication(ctx, kid.ID, p.ID, model.Medication{Name: "Amoxicillin", Dose: "2.5 ml", Active: true, StartAt: now,
		Schedule: schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 1}}, now); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Writer().Exec(`INSERT INTO reminder_deliveries(id, reminder_id, channel, target_id, parent_id, state, attempts, next_attempt_at)
		SELECT 'left-sending', id, 'push', 'dev', ?, 'sending', 1, 0 FROM reminders LIMIT 1`, p.ID); err != nil {
		t.Fatal(err)
	}
	env := baseEnv()
	env["VAPID_PRIVATE_KEY"], env["VAPID_SUBJECT"], env["HBT_ALLOW_FAKE_PUSH"] = testVAPIDKey(t), "https://example.test", "1"
	jobs, checks := list(t, db, env, &bytes.Buffer{})
	var state string
	if err := db.Reader().QueryRow(`SELECT state FROM reminder_deliveries WHERE id = 'left-sending'`).Scan(&state); err != nil || state != "unconfirmed" {
		t.Fatalf("left-sending row is %q (%v), want unconfirmed before the first tick", state, err)
	}
	if len(jobs) != 1 || jobs[0].Name != "reminders" {
		t.Fatalf("tasks %+v, want the reminder worker", jobs)
	}
	if len(checks) != 1 || checks[0].Name != "reminders" {
		t.Fatalf("checks %+v, want the worker's staleness", checks)
	}
	rctx, cancel := context.WithCancel(ctx)
	done := make(chan error, 1)
	go func() { done <- jobs[0].Run(rctx) }()
	deadline := time.Now().Add(5 * time.Second)
	for {
		var ticked int
		if err := db.Reader().QueryRow(`SELECT count(*) FROM reminders WHERE state <> 'pending' OR due_at > ?`, now.Unix()).Scan(&ticked); err != nil {
			t.Fatal(err)
		}
		if checks[0].Func(ctx) == nil && ticked > 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the worker never ticked")
		}
		time.Sleep(10 * time.Millisecond)
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("the task returned %v on shutdown", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the task did not return on shutdown")
	}
}

// TestHealthzJoinsTheWorkerCheck is legacy httpapi TestHealth and main TestStartRunsTheWorkerWithNeitherChannel: the
// API's /healthz, the store's check then List's, is 200 with no channel configured and 503 once the store is closed.
func TestHealthzJoinsTheWorkerCheck(t *testing.T) {
	db, _ := openDB(t)
	_, checks := list(t, db, baseEnv(), &bytes.Buffer{})
	h := health.Handler(append([]health.Check{db.Check()}, checks...)...)
	get := func() *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
		return rec
	}
	if rec := get(); rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != `{"status":"ok"}` {
		t.Fatalf("fresh start: %d %q", rec.Code, rec.Body.String())
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	if rec := get(); rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("closed store with a fresh worker: %d, want 503", rec.Code)
	}
}

// TestListLogsTheChannels is legacy main's TestStartLogsNtfyOffAndOn: one line names each channel on or off, and no
// setting's value.
func TestListLogsTheChannels(t *testing.T) {
	for _, tc := range []struct {
		name       string
		set        map[string]string
		push, ntfy string
	}{
		{"off", nil, "off", "off"},
		{"ntfy on", map[string]string{"NTFY_URL": "http://zqntfy:2586", "NTFY_TOPIC_PREFIX": "zqprefix", "NTFY_TOKEN": "tk_zqsecret",
			"NTFY_PUBLIC_URL": "https://zqpublic.example.org"}, "off", "on"},
		{"push on", map[string]string{"VAPID_PRIVATE_KEY": "", "VAPID_SUBJECT": "https://zqsubject.example.org"}, "on", "off"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			db, _ := openDB(t)
			env := baseEnv()
			for k, v := range tc.set {
				env[k] = v
			}
			if _, ok := tc.set["VAPID_SUBJECT"]; ok {
				env["VAPID_PRIVATE_KEY"] = testVAPIDKey(t)
			}
			var out bytes.Buffer
			list(t, db, env, &out)
			var lines []map[string]any
			for _, line := range strings.Split(strings.TrimSpace(out.String()), "\n") {
				var m map[string]any
				if err := json.Unmarshal([]byte(line), &m); err != nil {
					t.Fatalf("log line %q: %v", line, err)
				}
				if m["msg"] == "channels" {
					lines = append(lines, m)
				}
			}
			if len(lines) != 1 || lines[0]["push"] != tc.push || lines[0]["ntfy"] != tc.ntfy {
				t.Fatalf("channels lines %v, want one with push %s and ntfy %s", lines, tc.push, tc.ntfy)
			}
			if strings.Contains(out.String(), "zq") || (env["VAPID_PRIVATE_KEY"] != "" && strings.Contains(out.String(), env["VAPID_PRIVATE_KEY"])) {
				t.Fatalf("List logged a setting's value: %s", out.String())
			}
		})
	}
}
