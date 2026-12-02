package httpapi

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
)

// createTummy posts a tummy session and returns its id; the status must be 201.
func (k *kit) createTummy(token, kid string, body map[string]any) string {
	k.t.Helper()
	rec := k.do(http.MethodPost, "/v1/kids/"+kid+"/tummy", token, body)
	if rec.Code != http.StatusCreated {
		k.t.Fatalf("create tummy: %d %q", rec.Code, rec.Body.String())
	}
	return bodyMap(k.t, rec)["id"].(string)
}

func finishedTummyBody() map[string]any {
	return map[string]any{"started_at": ts(t0.Add(-2 * time.Hour)), "ended_at": ts(t0.Add(-time.Hour)), "note": "nap"}
}

func TestTummyLifecycle(t *testing.T) {
	k := newKit(t)
	kid, ana, bo := k.trackerKid()
	base := "/v1/kids/" + kid + "/tummy"

	rec := k.do(http.MethodPost, base, ana, map[string]any{})
	if rec.Code != http.StatusCreated {
		t.Fatalf("start: %d %q", rec.Code, rec.Body.String())
	}
	started := bodyMap(t, rec)
	sameKeys(t, started, "id", "started_at", "ended_at", "note")
	if started["started_at"] != ts(t0) || started["ended_at"] != nil || started["note"] != nil {
		t.Fatalf("started = %v, want started now and running", started)
	}
	one := base + "/" + started["id"].(string)

	wantErr(t, k.do(http.MethodPost, base, bo, map[string]any{}), http.StatusConflict, "already_running")
	// A finished session may still be logged while one runs.
	k.createTummy(bo, kid, finishedTummyBody())

	if rec := k.do(http.MethodGet, one, bo, nil); rec.Code != http.StatusOK || !equalJSON(bodyMap(t, rec), started) {
		t.Errorf("the other parent sees %d %q", rec.Code, rec.Body.String())
	}

	k.now = t0.Add(40 * time.Minute)
	rec = k.do(http.MethodPost, one+"/end", bo, map[string]any{})
	ended := bodyMap(t, rec)
	if rec.Code != http.StatusOK || ended["ended_at"] != ts(k.now) || ended["started_at"] != ts(t0) || ended["id"] != started["id"] {
		t.Fatalf("end: %d %v", rec.Code, ended)
	}
	sameKeys(t, ended, "id", "started_at", "ended_at", "note")
	wantErr(t, k.do(http.MethodPost, one+"/end", ana, map[string]any{}), http.StatusConflict, "not_running")
	if rec := k.do(http.MethodGet, one, ana, nil); !equalJSON(bodyMap(t, rec), ended) {
		t.Errorf("the refused end changed the session: %q", rec.Body.String())
	}

	// Once ended, a new one may start; an explicit start time is kept, truncated to the second.
	rec = k.do(http.MethodPost, base, ana, map[string]any{"started_at": "2026-11-20T12:30:00.9Z"})
	if m := bodyMap(t, rec); rec.Code != http.StatusCreated || m["started_at"] != "2026-11-20T12:30:00Z" {
		t.Fatalf("restart: %d %v", rec.Code, m)
	}
	rec = k.do(http.MethodPost, base+"/"+bodyMap(t, rec)["id"].(string)+"/end", ana, map[string]any{"at": "2026-11-20T12:35:10.999Z"})
	if m := bodyMap(t, rec); rec.Code != http.StatusOK || m["ended_at"] != "2026-11-20T12:35:10Z" {
		t.Errorf("end with at: %d %v", rec.Code, m)
	}

	list := bodyMap(t, k.do(http.MethodGet, base, ana, nil))
	sameKeys(t, list, "tummy", "next_cursor")
	if rows := list["tummy"].([]any); len(rows) != 3 || rows[2].(map[string]any)["note"] != "nap" {
		t.Errorf("list = %v, want three sessions newest start first", rows)
	}
}

func TestTummyEndAt(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	base := "/v1/kids/" + kid + "/tummy"
	start := t0.Add(-time.Hour)
	id := k.createTummy(ana, kid, map[string]any{"started_at": ts(start)})
	end := base + "/" + id + "/end"

	for name, at := range map[string]string{
		"before the start":              ts(start.Add(-time.Second)),
		"more than 5 minutes ahead":     ts(t0.Add(constants.MaxFutureSkew + time.Second)),
		"before the birth date":         "2026-03-03T22:59:59Z",
		"longer than the session limit": ts(start.Add(constants.MaxSessionDuration + time.Second)),
	} {
		wantInvalid2(t, name, k.do(http.MethodPost, end, ana, map[string]any{"at": at}), "at")
	}
	wantErr(t, k.do(http.MethodPost, end, ana, map[string]any{"at": "soon"}), http.StatusBadRequest, "bad_request")
	wantUnknownField(t, k.do(http.MethodPost, end, ana, map[string]any{"side": "left"}), "side")
	if m := bodyMap(t, k.do(http.MethodGet, base+"/"+id, ana, nil)); m["ended_at"] != nil {
		t.Fatalf("a refused end ended the session: %v", m)
	}
	if rec := k.do(http.MethodPost, end, ana, map[string]any{"at": ts(t0.Add(constants.MaxFutureSkew))}); rec.Code != http.StatusOK {
		t.Errorf("end 5 minutes ahead: %d %q", rec.Code, rec.Body.String())
	}
}

func TestTummyCreateValidation(t *testing.T) {
	k := newKit(t)
	kid, ana, _ := k.trackerKid()
	base := "/v1/kids/" + kid + "/tummy"
	start := t0.Add(-30 * time.Hour)
	for name, c := range map[string]struct {
		body  map[string]any
		field string
	}{
		"start ahead":         {map[string]any{"started_at": ts(t0.Add(constants.MaxFutureSkew + time.Second))}, "started_at"},
		"start before birth":  {map[string]any{"started_at": "2026-03-03T22:59:59Z"}, "started_at"},
		"end ahead":           {map[string]any{"started_at": ts(start), "ended_at": ts(t0.Add(constants.MaxFutureSkew + time.Second))}, "ended_at"},
		"end before start":    {map[string]any{"started_at": ts(start), "ended_at": ts(start.Add(-time.Second))}, "ended_at"},
		"longer than a limit": {map[string]any{"started_at": ts(start), "ended_at": ts(start.Add(constants.MaxSessionDuration + time.Second))}, "ended_at"},
		"note over the limit": {map[string]any{"note": strings.Repeat("ñ", constants.MaxNoteLen+1)}, "note"},
	} {
		wantInvalid2(t, name, k.do(http.MethodPost, base, ana, c.body), c.field)
	}
	wantUnknownField(t, k.do(http.MethodPost, base, ana, map[string]any{"side": "left"}), "side")
	if n := len(bodyMap(t, k.do(http.MethodGet, base, ana, nil))["tummy"].([]any)); n != 0 {
		t.Errorf("%d sessions after refused creates", n)
	}
	k.createTummy(ana, kid, map[string]any{"started_at": ts(start), "ended_at": ts(start.Add(constants.MaxSessionDuration))})
	k.createTummy(ana, kid, map[string]any{"started_at": ts(start), "ended_at": nil}) // an explicit null starts a timer
	wantErr(t, k.do(http.MethodPost, base, ana, map[string]any{}), http.StatusConflict, "already_running")
}

func TestTummyPatch(t *testing.T) {
	k := newKit(t)
	kid, ana, bo := k.trackerKid()
	base := "/v1/kids/" + kid + "/tummy"
	runningID := k.createTummy(ana, kid, map[string]any{"started_at": ts(t0.Add(-time.Hour))})
	running := base + "/" + runningID

	rec := k.do(http.MethodPatch, running, bo, map[string]any{"note": "fussy", "ended_at": nil, "started_at": ts(t0.Add(-2 * time.Hour))})
	if m := bodyMap(t, rec); rec.Code != http.StatusOK || m["ended_at"] != nil || m["note"] != "fussy" || m["started_at"] != ts(t0.Add(-2*time.Hour)) {
		t.Fatalf("patch running: %d %v", rec.Code, m)
	}
	wantInvalid2(t, "running end before start", k.do(http.MethodPatch, running, bo, map[string]any{"ended_at": ts(t0.Add(-3 * time.Hour))}), "ended_at")
	rec = k.do(http.MethodPatch, running, bo, map[string]any{"ended_at": ts(t0.Add(-time.Minute))})
	if m := bodyMap(t, rec); rec.Code != http.StatusOK || m["ended_at"] != ts(t0.Add(-time.Minute)) || m["note"] != "fussy" {
		t.Fatalf("end through patch: %d %v", rec.Code, m)
	}
	wantErr(t, k.do(http.MethodPost, running+"/end", ana, map[string]any{}), http.StatusConflict, "not_running")

	// A finished session is never re-opened, but its times stay correctable.
	stored := k.do(http.MethodGet, running, ana, nil).Body.String()
	wantInvalid2(t, "re-open", k.do(http.MethodPatch, running, ana, map[string]any{"ended_at": nil}), "ended_at")
	wantInvalid2(t, "end before start", k.do(http.MethodPatch, running, ana, map[string]any{"ended_at": ts(t0.Add(-3 * time.Hour))}), "ended_at")
	wantInvalid2(t, "start after end", k.do(http.MethodPatch, running, ana, map[string]any{"started_at": ts(t0)}), "ended_at")
	wantInvalid2(t, "too long", k.do(http.MethodPatch, running, ana, map[string]any{"started_at": ts(t0.Add(-constants.MaxSessionDuration - 2*time.Minute))}), "ended_at")
	wantInvalid2(t, "start ahead", k.do(http.MethodPatch, running, ana, map[string]any{"started_at": ts(t0.Add(time.Hour))}), "started_at")
	wantInvalid2(t, "note", k.do(http.MethodPatch, running, ana, map[string]any{"note": strings.Repeat("a", constants.MaxNoteLen+1)}), "note")
	if got := k.do(http.MethodGet, running, ana, nil).Body.String(); got != stored {
		t.Errorf("a refused patch changed the session:\n got %s\nwant %s", got, stored)
	}
	rec = k.do(http.MethodPatch, running, ana, map[string]any{"ended_at": ts(t0)})
	if m := bodyMap(t, rec); rec.Code != http.StatusOK || m["ended_at"] != ts(t0) {
		t.Errorf("correct a finished end: %d %v", rec.Code, m)
	}
	if rec := k.do(http.MethodGet, base, ana, nil); len(bodyMap(t, rec)["tummy"].([]any)) != 1 {
		t.Errorf("list: %q", rec.Body.String())
	}
	// Ended through PATCH, so a new timer may start.
	k.createTummy(ana, kid, map[string]any{})
}

func TestTummyAndSleepExcludeEachOther(t *testing.T) {
	k := newKit(t)
	kid, ana, bo := k.trackerKid()
	k.createTummy(ana, kid, map[string]any{})
	wantErr(t, k.do(http.MethodPost, "/v1/kids/"+kid+"/sleep", bo, map[string]any{}), http.StatusConflict, "other_timer_running")
	k.createSleep(bo, kid, finishedSleepBody())

	other := k.createKid(ana, nil)
	k.createSleep(ana, other, map[string]any{})
	wantErr(t, k.do(http.MethodPost, "/v1/kids/"+other+"/tummy", ana, map[string]any{}), http.StatusConflict, "other_timer_running")
	k.createTummy(ana, other, finishedTummyBody())
}
