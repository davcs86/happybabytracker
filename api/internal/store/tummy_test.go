package store

import (
	"errors"
	"reflect"
	"sync"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/kidtime"
	"github.com/davcs86/happybabytracker/api/internal/model"
)

func mustTummy(t *testing.T, s *Store, kidID, actorID string, v model.TummySession) model.TummySession {
	t.Helper()
	got, err := s.CreateTummy(ctx, kidID, actorID, v, t0)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

func TestTummyCRUD(t *testing.T) {
	s := openMem(t)
	ana, bo := mustParent(t, s, "ana"), mustParent(t, s, "bo")
	k := mustKid(t, s, ana.ID, "Lía")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)

	in := model.TummySession{StartedAt: t0.Add(-2 * time.Hour), EndedAt: timep(t0.Add(-time.Hour))}
	in.Note = strp("mat")
	created, err := s.CreateTummy(ctx, k.ID, ana.ID, in, t0)
	if err != nil {
		t.Fatal(err)
	}
	if created.ID == "" || created.KidID != k.ID || created.CreatedBy != ana.ID || !created.StartedAt.Equal(in.StartedAt) ||
		created.EndedAt == nil || !created.EndedAt.Equal(*in.EndedAt) {
		t.Fatalf("created = %+v", created)
	}
	if got, err := s.Tummy(ctx, k.ID, created.ID); err != nil || !reflect.DeepEqual(got, created) {
		t.Fatalf("Tummy = %+v, %v; want %+v", got, err, created)
	}
	later := t0.Add(time.Hour)
	updated, err := s.UpdateTummy(ctx, k.ID, bo.ID, created.ID, later, func(v model.TummySession) (model.TummySession, error) {
		v.StartedAt, v.Note = t0.Add(-3*time.Hour), nil
		return v, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	want := created
	want.StartedAt, want.Note, want.UpdatedBy, want.UpdatedAt = t0.Add(-3*time.Hour), nil, bo.ID, later
	if !reflect.DeepEqual(updated, want) {
		t.Fatalf("updated = %+v, want %+v", updated, want)
	}
	if list, err := s.ListTummy(ctx, k.ID, wideQuery()); err != nil || len(list) != 1 || list[0].ID != created.ID {
		t.Fatalf("ListTummy = %+v, %v", list, err)
	}
	if err := s.DeleteTummy(ctx, k.ID, bo.ID, created.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Tummy(ctx, k.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("after delete: %v", err)
	}
}

func TestTummyBelongsToItsKidAndItsWriter(t *testing.T) {
	s := openMem(t)
	ana, cy := mustParent(t, s, "ana"), mustParent(t, s, "cy")
	mine, other := mustKid(t, s, ana.ID, "Mine"), mustKid(t, s, ana.ID, "Other")
	v := mustTummy(t, s, mine.ID, ana.ID, model.TummySession{StartedAt: t0})
	if _, err := s.Tummy(ctx, other.ID, v.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("read through another kid: %v", err)
	}
	if _, err := s.EndTummy(ctx, other.ID, ana.ID, v.ID, t0, t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("end through another kid: %v", err)
	}
	if _, err := s.CreateTummy(ctx, mine.ID, cy.ID, model.TummySession{StartedAt: t0, EndedAt: timep(t0)}, t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("no grant create: %v", err)
	}
	if err := s.DeleteTummy(ctx, mine.ID, cy.ID, v.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("no grant delete: %v", err)
	}
}

func TestSecondTummyStartIsAlreadyRunning(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	running := mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-time.Minute)})
	if _, err := s.CreateTummy(ctx, k.ID, ana.ID, model.TummySession{StartedAt: t0}, t0); !errors.Is(err, ErrAlreadyRunning) {
		t.Fatalf("second start: %v, want ErrAlreadyRunning", err)
	}
	if got, err := s.RunningTummy(ctx, k.ID); err != nil || got == nil || got.ID != running.ID {
		t.Fatalf("RunningTummy = %+v, %v", got, err)
	}
	ended, err := s.EndTummy(ctx, k.ID, ana.ID, running.ID, t0, t0)
	if err != nil || ended.EndedAt == nil {
		t.Fatalf("EndTummy = %+v, %v", ended, err)
	}
	if _, err := s.EndTummy(ctx, k.ID, ana.ID, running.ID, t0, t0); !errors.Is(err, ErrNotRunning) {
		t.Errorf("second end: %v, want ErrNotRunning", err)
	}
	if got, err := s.RunningTummy(ctx, k.ID); err != nil || got != nil {
		t.Errorf("RunningTummy after end = %+v, %v; want nil", got, err)
	}
}

func TestFinishedTummyIsNeverReopened(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	v := mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-time.Hour), EndedAt: timep(t0)})
	_, err := s.UpdateTummy(ctx, k.ID, ana.ID, v.ID, t0, func(v model.TummySession) (model.TummySession, error) {
		v.EndedAt = nil
		return v, nil
	})
	if !errors.Is(err, ErrInvalidSession) {
		t.Errorf("re-open: %v, want ErrInvalidSession", err)
	}
}

func TestTummyListByStart(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	older := mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-3 * time.Hour), EndedAt: timep(t0.Add(-170 * time.Minute))})
	newer := mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-time.Hour)})
	got, err := s.ListTummy(ctx, k.ID, wideQuery())
	if err != nil || len(got) != 2 || got[0].ID != newer.ID || got[1].ID != older.ID {
		t.Fatalf("wide = %+v, %v; want newest start first", got, err)
	}
}

func TestTummyRefusedWhileSleepRuns(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	mustSleep(t, s, k.ID, ana.ID, model.SleepSession{StartedAt: t0.Add(-time.Hour)})
	if _, err := s.CreateTummy(ctx, k.ID, ana.ID, model.TummySession{StartedAt: t0}, t0); !errors.Is(err, ErrOtherTimerRunning) {
		t.Fatalf("tummy start while asleep: %v, want ErrOtherTimerRunning", err)
	}
	mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-3 * time.Hour), EndedAt: timep(t0.Add(-170 * time.Minute))})
}

func TestSleepRefusedWhileTummyRuns(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-time.Minute)})
	if _, err := s.CreateSleep(ctx, k.ID, ana.ID, model.SleepSession{StartedAt: t0}, t0); !errors.Is(err, ErrOtherTimerRunning) {
		t.Fatalf("sleep start during tummy time: %v, want ErrOtherTimerRunning", err)
	}
	mustSleep(t, s, k.ID, ana.ID, model.SleepSession{StartedAt: t0.Add(-5 * time.Hour), EndedAt: timep(t0.Add(-4 * time.Hour))})
}

func TestConcurrentTummyAndSleepStarts(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	for range 20 {
		k := mustKid(t, s, ana.ID, "Lía")
		var (
			wg   sync.WaitGroup
			errs [2]error
		)
		wg.Go(func() { _, errs[0] = s.CreateTummy(ctx, k.ID, ana.ID, model.TummySession{StartedAt: t0}, t0) })
		wg.Go(func() { _, errs[1] = s.CreateSleep(ctx, k.ID, ana.ID, model.SleepSession{StartedAt: t0}, t0) })
		wg.Wait()
		ok, other := 0, 0
		for _, err := range errs {
			switch {
			case err == nil:
				ok++
			case errors.Is(err, ErrOtherTimerRunning):
				other++
			default:
				t.Errorf("unexpected error %v", err)
			}
		}
		if ok != 1 || other != 1 {
			t.Fatalf("%d started and %d got ErrOtherTimerRunning, want 1 and 1", ok, other)
		}
	}
}

func TestKidTummyGoalDefaultAndUpdate(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	got, err := s.Kid(ctx, k.ID)
	if err != nil || got.TummyGoalMinutes != constants.DefaultTummyGoalMinutes {
		t.Fatalf("new kid goal = %d, %v; want %d", got.TummyGoalMinutes, err, constants.DefaultTummyGoalMinutes)
	}
	got.TummyGoalMinutes = 45
	if err := s.UpdateKid(ctx, got, ana.ID, t0); err != nil {
		t.Fatal(err)
	}
	if got, err := s.Kid(ctx, k.ID); err != nil || got.TummyGoalMinutes != 45 {
		t.Fatalf("after update = %d, %v; want 45", got.TummyGoalMinutes, err)
	}
}

func TestTummyIsOnlyOnByDefaultInTheFirstYear(t *testing.T) {
	for b, want := range map[kidtime.Band]bool{kidtime.Band0to11: true, kidtime.Band12to23: false, kidtime.Band24Plus: false} {
		if got := DefaultEnabled("tummy", b); got != want {
			t.Errorf("DefaultEnabled(tummy, %d) = %v, want %v", b, got, want)
		}
	}
}

// yearling is 12 months old at t0: it entered Band12to23 on 2026-11-02.
func yearling(t *testing.T, s *Store, creator string) (model.Kid, *time.Location, time.Time) {
	t.Helper()
	k := newKid("Yearling")
	k.BirthDate = "2025-11-02"
	k, err := s.CreateKid(ctx, k, creator, t0)
	if err != nil {
		t.Fatal(err)
	}
	loc := mustLoc(t, "Europe/Madrid")
	return k, loc, time.Date(2026, 11, 2, 0, 0, 0, 0, loc)
}

func TestRunningTummyKeepsTheModuleOnPastTheFirstYear(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k, loc, start := yearling(t, s, ana.ID)
	mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: start.Add(-60 * 24 * time.Hour)})
	if st := mustModules(t, s, k.ID, loc, t0)["tummy"]; st != (ModuleState{Module: "tummy", Enabled: true, Default: false, Overridden: true}) {
		t.Errorf("tummy = %+v, want kept on by an override", st)
	}
	bare, _, _ := yearling(t, s, ana.ID)
	if st := mustModules(t, s, bare.ID, loc, t0)["tummy"]; st.Enabled || st.Overridden {
		t.Errorf("tummy without entries = %+v, want off by default", st)
	}
}

func TestEntryCountIncludesTummy(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	mustTummy(t, s, k.ID, ana.ID, model.TummySession{StartedAt: t0.Add(-time.Hour), EndedAt: timep(t0.Add(-50 * time.Minute))})
	if n, err := s.EntryCount(ctx, k.ID); err != nil || n != 1 {
		t.Fatalf("count = %d, %v; want 1", n, err)
	}
}
