package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// timerSession is a session type that shares the sleep timer's wire shape and rules.
type timerSession interface {
	model.SleepSession | model.TummySession
}

type timerView struct {
	ID        string  `json:"id"`
	StartedAt string  `json:"started_at"`
	EndedAt   *string `json:"ended_at"`
	Note      *string `json:"note"`
}

func newTimerView[T timerSession](s T) timerView {
	v := model.TimerSession(s)
	return timerView{ID: v.ID, StartedAt: instantString(v.StartedAt), EndedAt: optionalInstant(v.EndedAt), Note: v.Note}
}

// timerInput is the body of POST and PATCH; on PATCH an absent key keeps the stored value.
type timerInput struct {
	StartedAt *time.Time     `json:"started_at"`
	EndedAt   optionalTime   `json:"ended_at"`
	Note      optionalString `json:"note"`
}

// mergeTimer applies in to s and names the first invalid field in the order started_at, ended_at, note, then the
// session invariants; "" when valid. A null ended_at keeps a running session running and never re-opens one.
func mergeTimer[T timerSession](in timerInput, s T, birth, now time.Time) (T, string) {
	v := model.TimerSession(s)
	stored := v
	if in.StartedAt != nil {
		v.StartedAt = wholeSecond(*in.StartedAt)
	}
	if !startOK(v.StartedAt, stored.StartedAt, v.EndedAt == nil && in.EndedAt.V == nil, birth, now) {
		return T(v), "started_at"
	}
	if in.EndedAt.Set {
		if in.EndedAt.V == nil {
			if v.EndedAt != nil {
				return T(v), "ended_at"
			}
		} else {
			end := wholeSecond(*in.EndedAt.V)
			if endChanged(end, stored.EndedAt) && !instantOK(end, birth, now) {
				return T(v), "ended_at"
			}
			v.EndedAt = &end
		}
	}
	if in.Note.Set {
		v.Note = in.Note.V
	}
	if !noteOK(v.Note) {
		return T(v), "note"
	}
	return T(v), v.InvalidField()
}

func listTimers[T timerSession](d Deps, w http.ResponseWriter, r *http.Request, key string,
	list func(ctx context.Context, kidID string, q store.ListQuery) ([]T, error)) {
	q, bad := parseListQuery(r, d.Now())
	if bad != "" {
		respondInvalid(w, bad)
		return
	}
	rows, err := list(r.Context(), r.PathValue("kid"), pageQuery(q))
	if !entryOK(w, err) {
		return
	}
	respondPage(w, key, rows, q.Limit, newTimerView[T], func(s T) cursor {
		v := model.TimerSession(s)
		return entryCursor(v.StartedAt, v.ID)
	})
}

// createTimer starts a timer when ended_at is absent or null.
func createTimer[T timerSession](d Deps, w http.ResponseWriter, r *http.Request,
	create func(ctx context.Context, kidID, actorID string, v T, now time.Time) (T, error)) {
	var in timerInput
	if !decodeJSON(w, r, &in) {
		return
	}
	birth, ok := d.birthStart(w, r)
	if !ok {
		return
	}
	now := d.Now()
	v, field := mergeTimer(in, T(model.TimerSession{StartedAt: wholeSecond(now)}), birth, now)
	if field != "" {
		respondInvalid(w, field)
		return
	}
	v, err := create(r.Context(), r.PathValue("kid"), PrincipalFrom(r.Context()).ParentID, v, now)
	if entryOK(w, err) {
		respondJSON(w, http.StatusCreated, newTimerView(v))
	}
}

func endTimer[T timerSession](d Deps, w http.ResponseWriter, r *http.Request,
	load func(ctx context.Context, kidID, id string) (T, error),
	end func(ctx context.Context, kidID, actorID, id string, at, now time.Time) (T, error)) {
	var in endInput
	if !decodeJSON(w, r, &in) {
		return
	}
	timerAction(d, w, r, in.At, "", load, end, newTimerView[T])
}

func (d Deps) listSleep(w http.ResponseWriter, r *http.Request) {
	listTimers(d, w, r, "sleep", d.Store.ListSleep)
}

func (d Deps) createSleep(w http.ResponseWriter, r *http.Request) {
	createTimer(d, w, r, d.Store.CreateSleep)
}

func (d Deps) getSleep(w http.ResponseWriter, r *http.Request) {
	getEntry(w, r, d.Store.Sleep, newTimerView[model.SleepSession])
}

func (d Deps) updateSleep(w http.ResponseWriter, r *http.Request) {
	patchInTx(d, w, r, mergeTimer[model.SleepSession], d.Store.UpdateSleep, newTimerView[model.SleepSession])
}

func (d Deps) deleteSleep(w http.ResponseWriter, r *http.Request) {
	deleteEntry(w, r, d.Store.DeleteSleep)
}

func (d Deps) endSleep(w http.ResponseWriter, r *http.Request) {
	endTimer(d, w, r, d.Store.Sleep, d.Store.EndSleep)
}

func (d Deps) listTummy(w http.ResponseWriter, r *http.Request) {
	listTimers(d, w, r, "tummy", d.Store.ListTummy)
}

func (d Deps) createTummy(w http.ResponseWriter, r *http.Request) {
	createTimer(d, w, r, d.Store.CreateTummy)
}

func (d Deps) getTummy(w http.ResponseWriter, r *http.Request) {
	getEntry(w, r, d.Store.Tummy, newTimerView[model.TummySession])
}

func (d Deps) updateTummy(w http.ResponseWriter, r *http.Request) {
	patchInTx(d, w, r, mergeTimer[model.TummySession], d.Store.UpdateTummy, newTimerView[model.TummySession])
}

func (d Deps) deleteTummy(w http.ResponseWriter, r *http.Request) {
	deleteEntry(w, r, d.Store.DeleteTummy)
}

func (d Deps) endTummy(w http.ResponseWriter, r *http.Request) {
	endTimer(d, w, r, d.Store.Tummy, d.Store.EndTummy)
}
