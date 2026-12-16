package kidapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/constants"
)

// Moved from httpapi's cause_test.go: a store failure's log line names the cause's class, never its text. The REST
// middleware's one line per request is now the chain's line per call plus the bridge's line for an internal error.

// causeLines returns the log lines carrying a cause, and the chain's line for the call.
func causeLines(t *testing.T, k *kit) (withCause []map[string]any, chain map[string]any) {
	t.Helper()
	for _, l := range strings.Split(strings.TrimSpace(k.Log.String()), "\n") {
		var line map[string]any
		if err := json.Unmarshal([]byte(l), &line); err != nil {
			t.Fatalf("log %q: %v", l, err)
		}
		if _, has := line[constants.LogFieldCause]; has {
			withCause = append(withCause, line)
		}
		if _, has := line["procedure"]; has {
			chain = line
		}
	}
	return withCause, chain
}

func plantedDiaper(kid string) map[string]any {
	return map[string]any{"kid_id": kid, "at": ts(t0), "kind": "wet", "note": "planted-note-text"}
}

func TestStoreFailureLogsACauseOnTheSingleLine(t *testing.T) {
	k, db := fileKit(t)
	ana := k.asParent("ana")
	kid := k.createKid(ana, nil)
	if _, err := db.Exec(`DROP TABLE diapers`); err != nil {
		t.Fatal(err)
	}
	k.Log.Reset()
	status, body := k.call(t, "CreateDiaper", ana, plantedDiaper(kid))
	if status != http.StatusInternalServerError || body != `{"code":"internal","message":"internal error"}` {
		t.Fatalf("%d %s", status, body)
	}
	withCause, chain := causeLines(t, k)
	if len(withCause) != 1 || withCause[0][constants.LogFieldCause] != "sqlite(1)" {
		t.Errorf("lines with a cause = %v", withCause)
	}
	if chain["code"] != "internal" {
		t.Errorf("the chain's line = %v", chain)
	}
	for _, secret := range []string{"no such table", "planted-note-text", ana, testInternalToken} {
		if strings.Contains(k.Log.String(), secret) || strings.Contains(body, secret) {
			t.Errorf("the log or the answer holds %q:\n%s", secret, k.Log.String())
		}
	}
}

func TestSQLiteFailureLogsItsCode(t *testing.T) {
	k, db := fileKit(t)
	ana := k.asParent("ana")
	kid := k.createKid(ana, nil)
	if _, err := db.Exec(`CREATE TRIGGER planted BEFORE INSERT ON diapers BEGIN SELECT RAISE(ABORT, 'planted-trigger-text'); END`); err != nil {
		t.Fatal(err)
	}
	k.Log.Reset()
	status, body := k.call(t, "CreateDiaper", ana, plantedDiaper(kid))
	if status != http.StatusInternalServerError {
		t.Fatalf("%d %s", status, body)
	}
	withCause, _ := causeLines(t, k)
	if len(withCause) != 1 || withCause[0][constants.LogFieldCause] != "SQLITE_CONSTRAINT(1811)" {
		t.Errorf("lines with a cause = %v", withCause)
	}
	if strings.Contains(k.Log.String(), "planted-trigger-text") || strings.Contains(body, "planted-trigger-text") {
		t.Errorf("the SQLite message leaked:\nlog %s\nbody %s", k.Log.String(), body)
	}
}

func TestHealthyRequestsLogNoCause(t *testing.T) {
	k := newKit(t)
	ana := k.asParent("ana")
	kid := k.createKid(ana, nil)
	k.Log.Reset()
	if status, body := k.call(t, "CreateDiaper", ana, plantedDiaper(kid)); status != http.StatusOK {
		t.Fatalf("%d %s", status, body)
	}
	withCause, chain := causeLines(t, k)
	if len(withCause) != 0 || chain["code"] != "ok" {
		t.Errorf("lines with a cause = %v, the chain's line = %v", withCause, chain)
	}
}

// Moved from httpapi's testkit_test.go, on this package's allowlist: the chain's fields, the random ids blanked.
func TestLogLeaksCatchesAValueButNotARandomOrMeasuredOne(t *testing.T) {
	for line, leaks := range map[string]int{
		`{"msg":"call","route":"x 4321"}`:                    1,
		`{"msg":"call","extra":"y"}`:                         1,
		`{"msg":"call","trace_id":"a4321","time":"4321"}`:    0,
		`{"msg":"call","duration_ms":4321,"code":"ok"}`:      0,
		`{"msg":"call","user_id":"4321","procedure":"/x/Y"}`: 0,
	} {
		if got := logLeaks(line, "4321"); len(got) != leaks {
			t.Errorf("%s: %v, want %d leaks", line, got, leaks)
		}
	}
}
