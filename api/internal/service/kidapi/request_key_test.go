package kidapi

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

const (
	keyOne = "0123456789abcdef0123456789abcdef"
	keyTwo = "fedcba9876543210fedcba9876543210"
)

// TestEveryNewEntryTakesARequestKey: through the kit's chain, a repeat of a save gets the entry of the first, and other
// content under its key is refused. Which methods take a key is the contract's own list.
func TestEveryNewEntryTakesARequestKey(t *testing.T) {
	bodies := map[string]struct {
		path string
		body map[string]any
	}{
		"CreateBottle":  {"bottles", bottleBody(nil)},
		"CreateDiaper":  {"diapers", diaperBody(nil)},
		"CreateMeal":    {"meals", mealBody(nil)},
		"CreatePumping": {"pumping", pumpingBody(nil)},
		// These two start a timer, and a second start is refused while the first runs.
		"CreateSleep":       {"sleep", map[string]any{}},
		"CreateNursing":     {"nursing", map[string]any{"side": "left"}},
		"CreateTummy":       {"tummy", finishedTummyBody()},
		"CreateGrowth":      {"growth", growthBody(nil)},
		"CreateVisit":       {"visits", visitBody(nil)},
		"CreateSymptom":     {"symptoms", symptomBody(nil)},
		"CreateMedication":  {"medications", medBody(nil)},
		"CreateDose":        {"medication-doses", nil}, // of a course of its own
		"CreateVaccination": {"vaccinations", map[string]any{"given_on": "2026-11-20", "antigens": []string{"polio", "hib"}}},
		"CreateMilestone":   {"milestones", map[string]any{"item": firstItem(t, 2).ID, "reached_on": "2026-11-01"}},
		// It adds entries to a visit of its own.
		"RecordVisitOutcome": {"", map[string]any{"medications": []any{medBody(nil)}}},
	}
	var marked []string
	for procedure, rule := range apiv1.Methods {
		if rule.OwnIdempotencyKey {
			marked = append(marked, procedure[strings.LastIndex(procedure, "/")+1:])
		}
	}
	slices.Sort(marked)
	if len(marked) != len(bodies) {
		t.Fatalf("methods that take a key: %v; the test knows %d", marked, len(bodies))
	}
	for _, rpc := range marked {
		t.Run(rpc, func(t *testing.T) {
			c, ok := bodies[rpc]
			if !ok {
				t.Fatal("the test has no body for it")
			}
			k := newKit(t)
			kid, ana, _ := k.trackerKid()
			path, body, status, note := "/v1/kids/"+kid+"/"+c.path, c.body, http.StatusCreated, "note"
			switch rpc {
			case "CreateDose":
				body = map[string]any{"medication": k.createMedication(ana, kid, medBody(nil))["id"]}
			case "RecordVisitOutcome":
				one, revision := k.pastVisit(ana, kid, t0.Add(-2*time.Hour))
				path, status, note = one+"/outcome", http.StatusOK, "outcome_notes"
				body = withOverrides(body, map[string]any{"revision": revision})
			}
			k.key = keyOne
			first := k.do(http.MethodPost, path, ana, body)
			if first.Code != status {
				t.Fatalf("first: %d %s", first.Code, first.Body)
			}
			if again := k.do(http.MethodPost, path, ana, body); again.Code != status || again.Body.String() != first.Body.String() {
				t.Errorf("the repeat got %d %s, want the stored %s", again.Code, again.Body, first.Body)
			}
			wantErr(t, k.do(http.MethodPost, path, ana, withOverrides(body, map[string]any{note: "another"})), http.StatusConflict, "idempotency_key_reused")
			// The kit passes the header on unread.
			for _, bad := range []string{"short", keyOne + "!", strings.Repeat("a", 65)} {
				k.key = bad
				if b := bodyMap(t, k.do(http.MethodPost, path, ana, body)); b["error"] != "idempotency_key_not_supported" {
					t.Errorf("key %q: %v, want idempotency_key_not_supported", bad, b)
				}
			}
		})
	}
}

// TestARepeatedOutcomeLogsNoNewRows: the log line counts what an outcome added.
func TestARepeatedOutcomeLogsNoNewRows(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	one, revision := k.pastVisit(ana, kid, t0.Add(-2*time.Hour))
	k.key = keyOne
	for range 2 {
		if rec := k.do(http.MethodPost, one+"/outcome", ana, map[string]any{"revision": revision, "medications": []any{medBody(nil)}}); rec.Code != http.StatusOK {
			t.Fatalf("outcome: %d %s", rec.Code, rec.Body)
		}
	}
	if n := strings.Count(k.Log.String(), `"`+constants.LogFieldOutcomeMedications+`"`); n != 1 {
		t.Errorf("%d log lines say what was added, want 1", n)
	}
}

// TestAnOutcomeIsRepeatedAtANewerRevision: a form that shows the visit as it is now sends its revision, and the same outcome.
func TestAnOutcomeIsRepeatedAtANewerRevision(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	one, revision := k.pastVisit(ana, kid, t0.Add(-2*time.Hour))
	outcome := func(revision float64, dose string) *httptest.ResponseRecorder {
		k.key = keyOne
		return k.do(http.MethodPost, one+"/outcome", ana, map[string]any{"revision": revision, "medications": []any{medBody(map[string]any{"dose": dose})}})
	}
	first := outcome(revision, "5 ml")
	if first.Code != http.StatusOK {
		t.Fatalf("outcome: %d %s", first.Code, first.Body)
	}
	if again := outcome(revision+1, "5 ml"); again.Code != http.StatusOK || again.Body.String() != first.Body.String() {
		t.Errorf("the repeat got %d %s, want the stored %s", again.Code, again.Body, first.Body)
	}
	wantErr(t, outcome(revision+1, "7 ml"), http.StatusConflict, "idempotency_key_reused")
}

// TestALateRepeatOfADose: a dose's time is the API's own, so a repeat gets the time of the first.
func TestALateRepeatOfADose(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	body := map[string]any{"medication": k.createMedication(ana, kid, medBody(nil))["id"]}
	log := func() any {
		t.Helper()
		return k.createDose(ana, kid, body)["given_at"]
	}
	k.key = keyOne
	first := log()
	k.now = k.now.Add(10 * time.Minute)
	if again := log(); again != first {
		t.Errorf("the repeat is a dose of %v, want %v", again, first)
	}
	k.key = keyTwo
	if next := log(); next == first {
		t.Errorf("another request got the dose of %v", first)
	}
}
