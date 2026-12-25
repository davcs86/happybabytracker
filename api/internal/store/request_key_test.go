package store

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
)

// keyed is ctx with a request's key and a hash of the content.
func keyed(key, content string) context.Context { return WithRequestKey(ctx, key, []byte(content)) }

// adds is one kind of entry: its table, and a call that adds one for a person and returns it.
type adds struct {
	table string
	add   func(ctx context.Context, actorID string, now time.Time) (any, error)
}

// everyAdd is every kind of entry of k; the timers are finished sessions.
func everyAdd(t *testing.T, s *Store, k model.Kid, actorID string) []adds {
	t.Helper()
	course := mustCourse(t, s, k.ID, actorID, timesCourse(t0.Add(-time.Hour), "20:00"), t0)
	bottle, pumping, growth := newBottle(t, t0, "breast_milk"), newPumping(t, t0), newGrowth(t, "2026-11-20")
	end := t0.Add(-time.Minute)
	return []adds{
		{"bottle_feeds", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateBottle(ctx, k.ID, by, bottle, now)
		}},
		{"diapers", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateDiaper(ctx, k.ID, by, model.Diaper{At: t0, Kind: "wet"}, now)
		}},
		{"meals", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateMeal(ctx, k.ID, by, model.Meal{At: t0, What: "Pear"}, now)
		}},
		{"pumping_sessions", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreatePumping(ctx, k.ID, by, pumping, now)
		}},
		{"sleep_sessions", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateSleep(ctx, k.ID, by, model.SleepSession{StartedAt: t0.Add(-time.Hour), EndedAt: &end}, now)
		}},
		{"tummy_sessions", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateTummy(ctx, k.ID, by, model.TummySession{StartedAt: t0.Add(-time.Hour), EndedAt: &end}, now)
		}},
		{"nursing_sessions", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateNursing(ctx, k.ID, by, finishedNursing(t0.Add(-time.Hour), end, 60, 60), now)
		}},
		{"growth_measurements", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateGrowth(ctx, k.ID, by, growth, now)
		}},
		{"visits", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateVisit(ctx, k.ID, by, newVisit(t0), now)
		}},
		{"symptoms", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateSymptom(ctx, k.ID, by, newFever(t, t0), now)
		}},
		{"medications", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateMedication(ctx, k.ID, by, timesCourse(t0, "08:00", "20:00"), now)
		}},
		{"medication_doses", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateDose(ctx, k.ID, by, doseOf(course.ID, t0), now)
		}},
		{"milestones_reached", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateMilestone(ctx, k.ID, by, textMilestone("First word", "2026-03-01"), now)
		}},
		// Only "other" may come twice on one day.
		{"vaccine_doses", func(ctx context.Context, by string, now time.Time) (any, error) {
			return s.CreateAdministration(ctx, k.ID, by, newAdministration("2026-03-12", "other"), now)
		}},
	}
}

func TestARepeatedRequestAddsNoSecondEntry(t *testing.T) {
	s := openMem(t)
	ana, bo := mustParent(t, s, "ana"), mustParent(t, s, "bo")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)
	for _, kind := range everyAdd(t, s, k, ana.ID) {
		t.Run(kind.table, func(t *testing.T) {
			before := countRows(t, s, kind.table, k.ID)
			added := func(want int, after string) {
				t.Helper()
				if n := countRows(t, s, kind.table, k.ID) - before; n != want {
					t.Fatalf("%d added after %s, want %d", n, after, want)
				}
			}
			first, err := kind.add(keyed("key-1", "one"), ana.ID, t0)
			if err != nil {
				t.Fatal(err)
			}
			again, err := kind.add(keyed("key-1", "one"), ana.ID, t0.Add(time.Minute))
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(again, first) {
				t.Errorf("the repeat got %+v, want the stored %+v", again, first)
			}
			added(1, "a repeat")
			if _, err := kind.add(keyed("key-1", "two"), ana.ID, t0); !errors.Is(err, ErrKeyReused) {
				t.Errorf("the same key with other content: %v, want ErrKeyReused", err)
			}
			added(1, "other content")
			for _, next := range []struct {
				what string
				ctx  context.Context
				by   string
			}{{"another key", keyed("key-2", "one"), ana.ID}, {"another person's", keyed("key-1", "one"), bo.ID},
				{"no key", ctx, ana.ID}, {"no key again", ctx, ana.ID}} {
				if _, err := kind.add(next.ctx, next.by, t0); err != nil {
					t.Fatalf("%s: %v", next.what, err)
				}
			}
			added(5, "four other requests")
		})
	}
}

// TestARepeatedRequestIsNotRefused: what the first request stored does not refuse its repeat.
func TestARepeatedRequestIsNotRefused(t *testing.T) {
	for _, c := range []struct {
		name  string
		table string
		want  error // what the same content gets with another key
		add   func(ctx context.Context, s *Store, kidID, actorID string) error
	}{
		{"a running sleep", "sleep_sessions", ErrAlreadyRunning, func(ctx context.Context, s *Store, kidID, by string) error {
			_, err := s.CreateSleep(ctx, kidID, by, model.SleepSession{StartedAt: t0}, t0)
			return err
		}},
		{"a running nursing session", "nursing_sessions", ErrAlreadyRunning, func(ctx context.Context, s *Store, kidID, by string) error {
			_, err := s.CreateNursing(ctx, kidID, by, model.NursingSession{StartedAt: t0, Side: strp("left")}, t0)
			return err
		}},
		{"a reached milestone", "milestones_reached", ErrDuplicate, func(ctx context.Context, s *Store, kidID, by string) error {
			_, err := s.CreateMilestone(ctx, kidID, by, itemMilestone("m2-social-1", "2026-02-01"), t0)
			return err
		}},
		{"a recorded vaccine", "vaccine_doses", ErrRecorded, func(ctx context.Context, s *Store, kidID, by string) error {
			_, err := s.CreateAdministration(ctx, kidID, by, newAdministration("2026-03-12", "polio", "hib"), t0)
			return err
		}},
	} {
		t.Run(c.name, func(t *testing.T) {
			s := openMem(t)
			ana := mustParent(t, s, "ana")
			k := mustKid(t, s, ana.ID, "Lía")
			if err := c.add(keyed("key-1", "one"), s, k.ID, ana.ID); err != nil {
				t.Fatal(err)
			}
			rows := countRows(t, s, c.table, k.ID)
			if err := c.add(keyed("key-1", "one"), s, k.ID, ana.ID); err != nil {
				t.Errorf("the repeat: %v", err)
			}
			if err := c.add(keyed("key-2", "one"), s, k.ID, ana.ID); !errors.Is(err, c.want) {
				t.Errorf("another request: %v, want %v", err, c.want)
			}
			if n := countRows(t, s, c.table, k.ID); n != rows {
				t.Errorf("%d rows, want %d", n, rows)
			}
		})
	}
}

// TestARepeatedOutcomeIsStoredOnce: also at the revision that the first one left behind, and with entries of other modules.
func TestARepeatedOutcomeIsStoredOnce(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	v := mustVisit(t, s, k.ID, ana.ID, newVisit(t0.Add(-time.Hour)))
	growth := newGrowth(t, "2026-11-20")
	record := func(ctx context.Context, revision int, now time.Time) (VisitDetail, error) {
		return s.RecordOutcome(ctx, k.ID, ana.ID, v.ID, revision, VisitOutcome{NotesSet: true, Notes: strp("Healthy"), Growth: &growth,
			Vaccinations: []model.Administration{newAdministration("2026-11-20", "polio")}, Medications: []model.Medication{timesCourse(t0, "08:00")}}, now)
	}
	first, err := record(keyed("key-1", "one"), 0, t0)
	if err != nil {
		t.Fatal(err)
	}
	again, err := record(keyed("key-1", "one"), 0, t0.Add(time.Minute))
	if err != nil || !reflect.DeepEqual(again, first) {
		t.Errorf("the repeat got %+v, %v; want the stored %+v", again, err, first)
	}
	if _, err := record(keyed("key-1", "two"), 1, t0); !errors.Is(err, ErrKeyReused) {
		t.Errorf("the same key with other content: %v, want ErrKeyReused", err)
	}
	if _, err := record(keyed("key-2", "one"), 0, t0); !errors.Is(err, ErrStale) {
		t.Errorf("another request at the revision of before: %v, want ErrStale", err)
	}
	for _, table := range []string{"growth_measurements", "vaccine_doses", "medications"} {
		if n := countRows(t, s, table, k.ID); n != 1 {
			t.Errorf("%d rows in %s, want 1", n, table)
		}
	}
	if _, err := s.RecordOutcome(keyed("key-2", "three"), k.ID, ana.ID, v.ID, 1, VisitOutcome{Medications: []model.Medication{timesCourse(t0, "08:00")}}, t0); err != nil {
		t.Errorf("another outcome: %v", err)
	}
	if n := countRows(t, s, "medications", k.ID); n != 2 {
		t.Errorf("%d courses after another outcome, want 2", n)
	}
}

// TestAnOutcomeIsFoundAfterAnotherOne: Ana's answer is lost, Ben records an outcome of the same visit, and Ana saves again,
// at the revision of before and at the one that Ben left.
func TestAnOutcomeIsFoundAfterAnotherOne(t *testing.T) {
	s := openMem(t)
	ana, ben := mustParent(t, s, "ana"), mustParent(t, s, "ben")
	k := mustKid(t, s, ana.ID, "Lía")
	mustGrant(t, s, k.ID, ana.ID, "ben", "caregiver")
	v, other := mustVisit(t, s, k.ID, ana.ID, newVisit(t0.Add(-time.Hour))), mustVisit(t, s, k.ID, ana.ID, newVisit(t0.Add(-2*time.Hour)))
	course := VisitOutcome{Medications: []model.Medication{timesCourse(t0, "08:00")}}
	if _, err := s.RecordOutcome(keyed("key-1", "one"), k.ID, ana.ID, v.ID, 0, course, t0); err != nil {
		t.Fatal(err)
	}
	bens, err := s.RecordOutcome(keyed("key-2", "two"), k.ID, ben.ID, v.ID, 1, VisitOutcome{NotesSet: true, Notes: strp("Ear infection")}, t0)
	if err != nil {
		t.Fatal(err)
	}
	for _, revision := range []int{0, 1, 2} {
		got, err := s.RecordOutcome(keyed("key-1", "one"), k.ID, ana.ID, v.ID, revision, course, t0.Add(time.Minute))
		if err != nil || !reflect.DeepEqual(got, bens) {
			t.Errorf("the repeat at revision %d got %+v, %v; want the visit as it is now, %+v", revision, got, err, bens)
		}
		if _, err := s.RecordOutcome(keyed("key-1", "changed"), k.ID, ana.ID, v.ID, revision, course, t0); !errors.Is(err, ErrKeyReused) {
			t.Errorf("the same key with other content at revision %d: %v, want ErrKeyReused", revision, err)
		}
	}
	if n := countRows(t, s, "medications", k.ID); n != 1 {
		t.Errorf("%d courses, want 1", n)
	}
	if _, err := s.RecordOutcome(keyed("key-1", "one"), k.ID, ana.ID, other.ID, 0, course, t0); err != nil {
		t.Errorf("the key at another visit: %v", err)
	}
	keys := func(want int) {
		t.Helper()
		var n int
		if err := s.w.QueryRow(`SELECT COUNT(*) FROM visit_outcome_requests`).Scan(&n); err != nil || n != want {
			t.Errorf("%d keys, %v, want %d", n, err, want)
		}
	}
	keys(3)
	if err := s.DeleteVisit(ctx, k.ID, ana.ID, v.ID, true); err != nil {
		t.Fatal(err)
	}
	keys(1)
	if err := s.DeleteKid(ctx, k.ID, ana.ID); err != nil {
		t.Fatal(err)
	}
	keys(0)
}

// TestARefusedRequestKeepsNoKey: a save that was refused is sent again with the same key and a correction.
func TestARefusedRequestKeepsNoKey(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	if _, err := s.CreateDose(keyed("key-1", "one"), k.ID, ana.ID, doseOf(model.NewID(), clock(8, 0)), clock(10, 0)); !errors.Is(err, ErrInvalidMedication) {
		t.Fatalf("got %v, want ErrInvalidMedication", err)
	}
	if _, err := s.CreateDose(keyed("key-1", "two"), k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(10, 0)); err != nil {
		t.Fatal(err)
	}
	if n := countRows(t, s, "medication_doses", k.ID); n != 1 {
		t.Errorf("%d doses, want 1", n)
	}
}

// TestARepeatedRequestNeedsItsGrant: a person who has lost the child gets nothing by a key of before.
func TestARepeatedRequestNeedsItsGrant(t *testing.T) {
	s := openMem(t)
	ana, bo := mustParent(t, s, "ana"), mustParent(t, s, "bo")
	k := mustKid(t, s, ana.ID, "Lía")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)
	add := func() error {
		_, err := s.CreateMeal(keyed("key-1", "one"), k.ID, bo.ID, model.Meal{At: t0, What: "Pear"}, t0)
		return err
	}
	if err := add(); err != nil {
		t.Fatal(err)
	}
	if err := s.RemoveAccess(ctx, k.ID, ana.ID, bo.ID, t0); err != nil {
		t.Fatal(err)
	}
	if err := add(); !errors.Is(err, ErrNotFound) {
		t.Errorf("without a grant: %v, want ErrNotFound", err)
	}
}

// TestAnEditKeepsTheRequestKey: the entry is still the one that the request added, also with every antigen changed.
func TestAnEditKeepsTheRequestKey(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	add := func() (model.Administration, error) {
		return s.CreateAdministration(keyed("key-1", "one"), k.ID, ana.ID, newAdministration("2026-03-12", "polio"), t0)
	}
	first, err := add()
	if err != nil {
		t.Fatal(err)
	}
	first.Antigens = []string{"hib", "measles"}
	if err := s.UpdateAdministration(ctx, k.ID, ana.ID, first, t0); err != nil {
		t.Fatal(err)
	}
	if again, err := add(); err != nil || again.ID != first.ID || !reflect.DeepEqual(again.Antigens, first.Antigens) {
		t.Errorf("the repeat got %+v, %v; want %+v", again, err, first)
	}
	if n := countRows(t, s, "vaccine_doses", k.ID); n != 2 {
		t.Errorf("%d rows, want 2", n)
	}
}

// TestARepeatedRequestPastTheLimit: the entry that filled the list is found by its repeat.
func TestARepeatedRequestPastTheLimit(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	for range constants.MaxMilestonesPerKid - 1 {
		execOK(t, s, insertMilestone, model.NewID(), k.ID, nil, "First word", "2026-03-01", nil, ana.ID, ana.ID)
	}
	add := func(key string) error {
		_, err := s.CreateMilestone(keyed(key, "one"), k.ID, ana.ID, textMilestone("First step", "2026-03-01"), t0)
		return err
	}
	if err := add("key-1"); err != nil {
		t.Fatal(err)
	}
	if err := add("key-1"); err != nil {
		t.Errorf("the repeat: %v", err)
	}
	if err := add("key-2"); !errors.Is(err, ErrConflict) {
		t.Errorf("another request: %v, want ErrConflict", err)
	}
}
