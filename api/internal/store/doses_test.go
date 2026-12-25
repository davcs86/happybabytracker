package store

import (
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
)

var day = time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC)

func clock(h, m int) time.Time {
	return day.Add(time.Duration(h)*time.Hour + time.Duration(m)*time.Minute)
}

func doseOf(medicationID string, givenAt time.Time) model.MedicationDose {
	return model.MedicationDose{MedicationID: medicationID, GivenAt: givenAt}
}

func mustDose(t *testing.T, s *Store, kidID, actorID string, v model.MedicationDose, now time.Time) model.MedicationDose {
	t.Helper()
	got, err := s.CreateDose(ctx, kidID, actorID, v, now)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

// doseCourse is a UTC kid with a 08:00 and 14:00 course created at 10:00 (so 14:00 is materialised) and the 08:00 row
// of the day inserted by hand.
func doseCourse(t *testing.T) (s *Store, kid model.Kid, parent model.Parent, course model.Medication) {
	t.Helper()
	s = openMem(t)
	parent = mustParent(t, s, "ana")
	kid = mustKidIn(t, s, parent.ID, "Lía", "UTC")
	course = mustCourse(t, s, kid.ID, parent.ID, timesCourse(clock(0, 0), "08:00", "14:00"), clock(10, 0))
	execOK(t, s, `INSERT INTO reminders(id, kid_id, medication_id, due_at, state, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`,
		model.NewID(), kid.ID, course.ID, clock(8, 0).Unix(), clock(8, 0).Unix())
	return
}

func states(t *testing.T, s *Store, medicationID string) map[time.Time]string {
	t.Helper()
	out := map[time.Time]string{}
	for _, r := range reminderRows(t, s, medicationID) {
		out[unixTime(r.DueAt)] = r.State
	}
	return out
}

func TestDoseCRUD(t *testing.T) {
	s := openMem(t)
	ana, bo := mustParent(t, s, "ana"), mustParent(t, s, "bo")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)
	course := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))

	in := doseOf(course.ID, clock(9, 0).Add(500*time.Millisecond))
	in.Amount, in.Note = strp("2.5 ml"), strp("after food")
	got := mustDose(t, s, k.ID, bo.ID, in, clock(10, 0))
	want := model.MedicationDose{Entry: model.Entry{ID: got.ID, KidID: k.ID, Note: strp("after food"), CreatedBy: bo.ID, UpdatedBy: bo.ID,
		CreatedAt: clock(10, 0), UpdatedAt: clock(10, 0)}, MedicationID: course.ID, GivenAt: clock(9, 0), Amount: strp("2.5 ml")}
	if got.ID == "" || !reflect.DeepEqual(got, want) {
		t.Fatalf("created = %+v, want %+v", got, want)
	}
	if read, err := s.Dose(ctx, k.ID, got.ID); err != nil || !reflect.DeepEqual(read, want) {
		t.Fatalf("read = %+v, %v", read, err)
	}

	edit := got
	edit.GivenAt, edit.Amount, edit.Note = clock(9, 30), nil, nil
	if err := s.UpdateDose(ctx, k.ID, ana.ID, edit, clock(11, 0)); err != nil {
		t.Fatal(err)
	}
	read, err := s.Dose(ctx, k.ID, got.ID)
	if err != nil || !read.GivenAt.Equal(clock(9, 30)) || read.Amount != nil || read.Note != nil || read.UpdatedBy != ana.ID ||
		!read.UpdatedAt.Equal(clock(11, 0)) || read.CreatedBy != bo.ID || read.MedicationID != course.ID {
		t.Errorf("after update = %+v, %v", read, err)
	}
	if err := s.DeleteDose(ctx, k.ID, bo.ID, got.ID, clock(11, 0)); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Dose(ctx, k.ID, got.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("read after delete: %v", err)
	}
	if err := s.DeleteDose(ctx, k.ID, bo.ID, got.ID, clock(11, 0)); !errors.Is(err, ErrNotFound) {
		t.Errorf("second delete: %v", err)
	}
}

func TestDoseUpdateKeepsTheCourse(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	a := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	b := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "21:00"), clock(10, 0))
	d := mustDose(t, s, k.ID, ana.ID, doseOf(a.ID, clock(9, 0)), clock(10, 0))
	edit := d
	edit.MedicationID = b.ID
	if err := s.UpdateDose(ctx, k.ID, ana.ID, edit, clock(10, 0)); err != nil {
		t.Fatal(err)
	}
	if read, err := s.Dose(ctx, k.ID, d.ID); err != nil || read.MedicationID != a.ID {
		t.Errorf("the dose moved to course %q (%v), want %q", read.MedicationID, err, a.ID)
	}
}

func TestDoseBelongsToItsKid(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	mine, other := mustKidIn(t, s, ana.ID, "Mine", "UTC"), mustKidIn(t, s, ana.ID, "Other", "UTC")
	mineCourse := mustCourse(t, s, mine.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	otherCourse := mustCourse(t, s, other.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	d := mustDose(t, s, mine.ID, ana.ID, doseOf(mineCourse.ID, clock(9, 0)), clock(10, 0))

	if _, err := s.Dose(ctx, other.ID, d.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("read through another kid: %v", err)
	}
	if err := s.UpdateDose(ctx, other.ID, ana.ID, d, clock(10, 0)); !errors.Is(err, ErrNotFound) {
		t.Errorf("update through another kid: %v", err)
	}
	if err := s.DeleteDose(ctx, other.ID, ana.ID, d.ID, clock(10, 0)); !errors.Is(err, ErrNotFound) {
		t.Errorf("delete through another kid: %v", err)
	}
	if list, err := s.ListDoses(ctx, other.ID, "", dayQuery()); err != nil || len(list) != 0 {
		t.Errorf("other kid's list = %+v, %v", list, err)
	}
	for name, id := range map[string]string{"another kid's course": otherCourse.ID, "an unknown course": model.NewID(), "no course": "", "a malformed id": "x'; DROP"} {
		if _, err := s.CreateDose(ctx, mine.ID, ana.ID, doseOf(id, clock(9, 0)), clock(10, 0)); !errors.Is(err, ErrInvalidMedication) {
			t.Errorf("a dose for %s: %v, want ErrInvalidMedication", name, err)
		}
	}
	if n := countOf(t, s, "medication_doses"); n != 1 {
		t.Errorf("%d doses stored, want the one", n)
	}
}

func TestDoseWriteByDisabledActor(t *testing.T) {
	s := openMem(t)
	ana, bo, cy := mustParent(t, s, "ana"), mustParent(t, s, "bo"), mustParent(t, s, "cy")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)
	course := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(9, 0)), clock(10, 0))
	if err := s.SetParentDisabled(ctx, bo.ID, true, clock(10, 0)); err != nil {
		t.Fatal(err)
	}
	for name, actor := range map[string]string{"disabled caregiver": bo.ID, "no grant": cy.ID} {
		if _, err := s.CreateDose(ctx, k.ID, actor, doseOf(course.ID, clock(9, 0)), clock(10, 0)); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s create: %v", name, err)
		}
		if err := s.UpdateDose(ctx, k.ID, actor, d, clock(10, 0)); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s update: %v", name, err)
		}
		if err := s.DeleteDose(ctx, k.ID, actor, d.ID, clock(10, 0)); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s delete: %v", name, err)
		}
	}
	if n := countOf(t, s, "medication_doses"); n != 1 {
		t.Errorf("%d doses stored, want the one", n)
	}
}

func TestDoseCap(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k, other := mustKidIn(t, s, ana.ID, "Lía", "UTC"), mustKidIn(t, s, ana.ID, "Otro", "UTC")
	course := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	otherCourse := mustCourse(t, s, other.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	given := make([]time.Time, constants.MaxMedicationDosesPerKid)
	for i := range given {
		given[i] = clock(0, 0).Add(time.Duration(i) * time.Second)
	}
	seedDoses(t, s, k.ID, course.ID, ana.ID, given)
	if _, err := s.CreateDose(ctx, k.ID, ana.ID, doseOf(course.ID, clock(9, 0)), clock(10, 0)); !errors.Is(err, ErrConflict) {
		t.Errorf("dose %d: %v, want ErrConflict", constants.MaxMedicationDosesPerKid+1, err)
	}
	if _, err := s.CreateDose(ctx, other.ID, ana.ID, doseOf(otherCourse.ID, clock(9, 0)), clock(10, 0)); err != nil {
		t.Errorf("another kid's first dose: %v", err)
	}
}

func dayQuery() ListQuery {
	return ListQuery{From: day.Add(-24 * time.Hour), To: day.Add(48 * time.Hour), Limit: 100}
}

func TestListDosesFilterAndCursor(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	a := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	b := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "21:00"), clock(10, 0))
	var ids []string
	for i := range 5 {
		course := a.ID
		if i%2 == 1 {
			course = b.ID
		}
		ids = append(ids, mustDose(t, s, k.ID, ana.ID, doseOf(course, clock(1+i, 0)), clock(10, 0)).ID)
	}

	all, err := s.ListDoses(ctx, k.ID, "", dayQuery())
	if err != nil || len(all) != 5 {
		t.Fatalf("all = %d, %v", len(all), err)
	}
	for i, d := range all {
		if d.ID != ids[4-i] {
			t.Errorf("all[%d] = %s, want newest first (%s)", i, d.ID, ids[4-i])
		}
	}
	only, err := s.ListDoses(ctx, k.ID, b.ID, dayQuery())
	if err != nil || len(only) != 2 || only[0].ID != ids[3] || only[1].ID != ids[1] {
		t.Errorf("course b = %+v, %v; want doses 3 and 1", only, err)
	}
	if none, err := s.ListDoses(ctx, k.ID, model.NewID(), dayQuery()); err != nil || none == nil || len(none) != 0 {
		t.Errorf("unknown course = %#v, %v; want an empty, non-nil list", none, err)
	}
	q := dayQuery()
	q.Limit = 2
	q.After = &Cursor{At: all[1].GivenAt.Unix(), ID: all[1].ID}
	page, err := s.ListDoses(ctx, k.ID, "", q)
	if err != nil || len(page) != 2 || page[0].ID != ids[2] || page[1].ID != ids[1] {
		t.Errorf("after the second = %+v, %v", page, err)
	}
	q = dayQuery()
	q.From, q.To = clock(2, 0), clock(4, 0)
	if win, err := s.ListDoses(ctx, k.ID, "", q); err != nil || len(win) != 2 || win[0].ID != ids[2] || win[1].ID != ids[1] {
		t.Errorf("window [2:00, 4:00) = %+v, %v", win, err)
	}
}

func TestDoseMarksOneReminderDone(t *testing.T) {
	type tc struct {
		name  string
		setup func(t *testing.T, s *Store, kid model.Kid, course model.Medication)
		given time.Time
		now   time.Time
		want  map[time.Time]string // reminders after the dose, by due time
	}
	pend := func(h, m int) time.Time { return clock(h, m) }
	next := day.Add(24*time.Hour + 8*time.Hour)
	for _, c := range []tc{
		{name: "07:31 marks 08:00", given: clock(7, 31), now: clock(10, 0),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "08:01 marks 08:00", given: clock(8, 1), now: clock(10, 0),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "03:00 marks 08:00, the first of the course", given: clock(3, 0), now: clock(10, 0),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "13:40 marks only 14:00 and keeps a next row, 08:00 was missed", given: clock(13, 40), now: clock(13, 45),
			want: map[time.Time]string{pend(8, 0): "expired", pend(14, 0): "done", next: "pending"}},
		{name: "12:31 marks 14:00, 08:00 was missed", given: clock(12, 31), now: clock(12, 31),
			want: map[time.Time]string{pend(8, 0): "expired", pend(14, 0): "done", next: "pending"}},
		{name: "12:30 marks 08:00", given: clock(12, 30), now: clock(12, 30),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "an expired row becomes done", given: clock(8, 5), now: clock(10, 0),
			setup: func(t *testing.T, s *Store, _ model.Kid, course model.Medication) {
				execOK(t, s, `UPDATE reminders SET state = 'expired' WHERE medication_id = ? AND due_at = ?`, course.ID, clock(8, 0).Unix())
			},
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "a cancelled row stays cancelled", given: clock(8, 5), now: clock(10, 0),
			setup: func(t *testing.T, s *Store, _ model.Kid, course model.Medication) {
				execOK(t, s, `UPDATE reminders SET state = 'cancelled' WHERE medication_id = ? AND due_at = ?`, course.ID, clock(8, 0).Unix())
			},
			want: map[time.Time]string{pend(8, 0): "cancelled", pend(14, 0): "pending"}},
		{name: "a dose between two occurrences marks only one", given: clock(11, 0), now: clock(11, 0),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
		{name: "a dose for the previous occurrence", given: clock(8, 5), now: clock(13, 50),
			want: map[time.Time]string{pend(8, 0): "done", pend(14, 0): "pending"}},
	} {
		t.Run(c.name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			if c.setup != nil {
				c.setup(t, s, k, course)
			}
			mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, c.given), c.now)
			if got := states(t, s, course.ID); !reflect.DeepEqual(got, c.want) {
				t.Errorf("reminders = %v, want %v", got, c.want)
			}
		})
	}
}

func TestDoseDoneWindowBoundary(t *testing.T) {
	for name, c := range map[string]struct {
		before time.Duration
		done   bool
	}{
		"29 minutes before due":   {29 * time.Minute, true},
		"exactly the lead":        {constants.DoseDoneLead, true},
		"31 minutes before due":   {31 * time.Minute, false},
		"one second inside lead":  {constants.DoseDoneLead - time.Second, true},
		"one second outside lead": {constants.DoseDoneLead + time.Second, false},
	} {
		t.Run(name, func(t *testing.T) {
			// 40 minutes apart, the lead reaches further than the middle.
			s, k, ana, course := liveCourse(t, clock(8, 0), "08:00", "08:40")
			mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(8, 0))
			mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 40).Add(-c.before)), clock(8, 30))
			want := "pending"
			if c.done {
				want = "done"
			}
			if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(8, 40)] != want {
				t.Errorf("08:40 is to be %s: %v", want, got)
			}
		})
	}
}

func TestDoseMarksTheNextRowForTheNextDue(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(13, 40)), clock(13, 45))
	got, err := s.Medication(ctx, k.ID, course.ID, clock(13, 45))
	want := day.Add(32 * time.Hour)
	if err != nil || got.NextDue == nil || !got.NextDue.Equal(want) {
		t.Errorf("next due = %v, %v; want %v", got.NextDue, err, want)
	}
	if got.LastDose == nil || !got.LastDose.GivenAt.Equal(clock(13, 40)) || got.DoseCount != 1 {
		t.Errorf("last dose %+v, count %d", got.LastDose, got.DoseCount)
	}
}

func TestDoseForAnotherCourseMarksNothing(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	other := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(10, 0))
	mustDose(t, s, k.ID, ana.ID, doseOf(other.ID, clock(7, 50)), clock(10, 0))
	if got := states(t, s, course.ID); got[clock(8, 0)] != "pending" || got[clock(14, 0)] != "pending" {
		t.Errorf("another medication's dose changed %v", got)
	}
}

func TestTwoDosesMarkOneOccurrence(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(10, 0))
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 20)), clock(10, 0))
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(9, 0)), clock(10, 0))
	want := map[time.Time]string{clock(8, 0): "done", clock(14, 0): "pending"}
	if got := states(t, s, course.ID); !reflect.DeepEqual(got, want) {
		t.Errorf("reminders = %v, want %v", got, want)
	}
	if n := countOf(t, s, "medication_doses"); n != 3 {
		t.Errorf("%d doses, want 3", n)
	}
}

func TestDoseForAnUnscheduledCourseMarksNothing(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := timesCourse(clock(0, 0))
	v.Schedule.Kind, v.Schedule.Times = "none", nil
	course := mustCourse(t, s, k.ID, ana.ID, v, clock(10, 0))
	execOK(t, s, `INSERT INTO reminders(id, kid_id, medication_id, due_at, state, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`,
		model.NewID(), k.ID, course.ID, clock(8, 0).Unix(), clock(8, 0).Unix())
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 5)), clock(10, 0))
	if got := states(t, s, course.ID); !reflect.DeepEqual(got, map[time.Time]string{clock(8, 0): "pending"}) {
		t.Errorf("reminders = %v, want the stale row untouched", got)
	}
}

func TestInactiveCourseStillTakesDoses(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	course.Active = false
	if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, course, clock(10, 0)); err != nil {
		t.Fatal(err)
	}
	d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(9, 0)), clock(10, 0))
	if got, err := s.Dose(ctx, k.ID, d.ID); err != nil || got.MedicationID != course.ID {
		t.Errorf("dose = %+v, %v", got, err)
	}
	// A leftover pending row of an inactive course may be marked done: nothing sends a done row.
	if got, want := states(t, s, course.ID), map[time.Time]string{clock(8, 0): "done"}; !reflect.DeepEqual(got, want) {
		t.Errorf("reminders after a dose for an inactive course = %v, want %v", got, want)
	}
}

func TestEditingADoseMarksTheNewOccurrenceAndReopensTheOld(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(10, 0))
	// A note-only edit changes nothing else.
	edit := d
	edit.Note = strp("n")
	if err := s.UpdateDose(ctx, k.ID, ana.ID, edit, clock(10, 0)); err != nil {
		t.Fatal(err)
	}
	if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(14, 0)] != "pending" {
		t.Fatalf("after a note edit: %v", got)
	}
	// Moving it to 14:00 marks 14:00 and leaves 08:00 without a dose.
	edit.GivenAt = clock(13, 50)
	if err := s.UpdateDose(ctx, k.ID, ana.ID, edit, clock(14, 0)); err != nil {
		t.Fatal(err)
	}
	got := states(t, s, course.ID)
	if got[clock(8, 0)] != "expired" || got[clock(14, 0)] != "done" || got[day.Add(32*time.Hour)] != "pending" {
		t.Errorf("after moving the dose: %v", got)
	}
}

func TestEditingADoseReopensOnlyAnOccurrenceWithoutADose(t *testing.T) {
	type moved struct{ from, to time.Time }
	for name, c := range map[string]struct {
		also *time.Time // another dose of the course
		move moved
		now  time.Time
		want map[time.Time]string
	}{
		"within its occurrence": {nil, moved{clock(8, 0), clock(8, 20)}, clock(8, 25),
			map[time.Time]string{clock(8, 0): "done", clock(14, 0): "pending"}},
		"to an earlier time": {nil, moved{clock(8, 0), clock(7, 0)}, clock(8, 25),
			map[time.Time]string{clock(8, 0): "done", clock(14, 0): "pending"}},
		"to a time for the day before": {nil, moved{clock(8, 0), day.Add(-7 * time.Hour)}, clock(8, 25),
			map[time.Time]string{clock(8, 0): "pending", clock(14, 0): "pending"}},
		"another dose is left": {timep(clock(8, 10)), moved{clock(8, 0), clock(7, 0)}, clock(8, 25),
			map[time.Time]string{clock(8, 0): "done", clock(14, 0): "pending"}},
		"back from the later occurrence": {nil, moved{clock(13, 45), clock(8, 0)}, clock(13, 50),
			map[time.Time]string{clock(8, 0): "done", clock(14, 0): "pending"}},
	} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, c.move.from), c.now)
			if c.also != nil {
				mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, *c.also), c.now)
			}
			d.GivenAt = c.move.to
			if err := s.UpdateDose(ctx, k.ID, ana.ID, d, c.now); err != nil {
				t.Fatal(err)
			}
			if got := states(t, s, course.ID); !reflect.DeepEqual(got, c.want) {
				t.Errorf("reminders = %v, want %v", got, c.want)
			}
		})
	}
}

func mustDeleteDose(t *testing.T, s *Store, kidID, actorID, id string, now time.Time) {
	t.Helper()
	if err := s.DeleteDose(ctx, kidID, actorID, id, now); err != nil {
		t.Fatal(err)
	}
}

func TestDeleteDoseReopensDone(t *testing.T) {
	for name, c := range map[string]struct {
		given, now time.Time
		due        time.Time
		want       string
	}{
		"while it can be sent":            {clock(8, 0), clock(8, 5), clock(8, 0), "pending"},
		"at the last instant":             {clock(8, 0), clock(8, 0).Add(constants.ReminderExpiry), clock(8, 0), "pending"},
		"a second after the last instant": {clock(8, 0), clock(8, 0).Add(constants.ReminderExpiry + time.Second), clock(8, 0), "expired"},
		"hours later":                     {clock(8, 0), clock(10, 0), clock(8, 0), "expired"},
		"hours before it is due":          {clock(12, 31), clock(12, 31), clock(14, 0), "pending"},
	} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, c.given), c.now)
			if got := states(t, s, course.ID); got[c.due] != "done" {
				t.Fatalf("after the dose: %v", got)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, d.ID, c.now)
			got := states(t, s, course.ID)
			if got[c.due] != c.want {
				t.Errorf("after the delete: %v, want %v %s", got, c.due, c.want)
			}
			// The row of 08:00 was missed when the dose was given for 14:00, and is late by now.
			delete(got, c.due)
			for due, state := range got {
				if state != "pending" && !(due.Equal(clock(8, 0)) && state == "expired") {
					t.Errorf("%v became %s", due, state)
				}
			}
			if got, err := s.Medication(ctx, k.ID, course.ID, c.now); err != nil || got.DoseCount != 0 || got.LastDose != nil {
				t.Errorf("course after the delete = %+v, %v", got, err)
			}
		})
	}
}

// A dose taken back is due again: the Due list shows it as it did before the dose.
func TestDeletedDoseIsBackInTheDueList(t *testing.T) {
	for name, now := range map[string]time.Time{"pending": clock(8, 10), "expired": clock(8, 45)} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			list := func() []time.Time {
				t.Helper()
				entries, err := s.DueEntries(ctx, k.ID, time.Hour, now, day.Add(24*time.Hour))
				if err != nil {
					t.Fatal(err)
				}
				var out []time.Time
				for _, e := range entries {
					out = append(out, e.DueAt)
				}
				return out
			}
			before := list()
			d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, now), now)
			if got, want := list(), []time.Time{clock(14, 0)}; !reflect.DeepEqual(got, want) {
				t.Fatalf("due after the dose = %v, want %v", got, want)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, d.ID, now)
			if got, want := list(), []time.Time{clock(8, 0), clock(14, 0)}; !reflect.DeepEqual(got, want) || !reflect.DeepEqual(got, before) {
				t.Errorf("due after the delete = %v, want %v (before the dose %v)", got, want, before)
			}
		})
	}
}

func TestDeleteOneOfTwoDosesKeepsDone(t *testing.T) {
	for name, first := range map[string]bool{"the first": true, "the second": false} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			a := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(8, 5))
			b := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 5)), clock(8, 5))
			if !first {
				a, b = b, a
			}
			mustDeleteDose(t, s, k.ID, ana.ID, a.ID, clock(8, 10))
			if got := states(t, s, course.ID); got[clock(8, 0)] != "done" {
				t.Fatalf("one dose is left: %v", got)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, b.ID, clock(8, 10))
			if got := states(t, s, course.ID); got[clock(8, 0)] != "pending" {
				t.Errorf("no dose is left: %v", got)
			}
		})
	}
	t.Run("a dose of another course does not count", func(t *testing.T) {
		s, k, ana, course := doseCourse(t)
		other := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "20:00"), clock(8, 0))
		d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(8, 5))
		mustDose(t, s, k.ID, ana.ID, doseOf(other.ID, clock(8, 0)), clock(8, 5))
		mustDeleteDose(t, s, k.ID, ana.ID, d.ID, clock(8, 10))
		if got := states(t, s, course.ID); got[clock(8, 0)] != "pending" {
			t.Errorf("reminders = %v", got)
		}
	})
	t.Run("a dose of the next occurrence does not count", func(t *testing.T) {
		s, k, ana, course := doseCourse(t)
		d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(8, 5))
		mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(13, 40)), clock(13, 45))
		mustDeleteDose(t, s, k.ID, ana.ID, d.ID, clock(13, 50))
		if got := states(t, s, course.ID); got[clock(8, 0)] != "expired" || got[clock(14, 0)] != "done" {
			t.Errorf("reminders = %v", got)
		}
	})
}

// The occurrence is the latest one due at most DoseDoneLead after the dose: 11:40 is 12:00's, not 08:00's.
func TestDeleteDoseReopensTheOccurrenceItMarked(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Mia", "UTC")
	course := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(0, 0), "08:00", "12:00"), clock(8, 0))
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 5)), clock(8, 5))
	d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(11, 40)), clock(11, 40))
	if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(12, 0)] != "done" {
		t.Fatalf("after the doses: %v", got)
	}
	mustDeleteDose(t, s, k.ID, ana.ID, d.ID, clock(11, 45))
	if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(12, 0)] != "pending" {
		t.Errorf("after the delete: %v", got)
	}
	// 08:00 has another dose, so taking this one back opens nothing.
	early := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(7, 29)), clock(11, 45))
	mustDeleteDose(t, s, k.ID, ana.ID, early.ID, clock(11, 45))
	if got := states(t, s, course.ID); got[clock(8, 0)] != "done" {
		t.Errorf("after the early dose: %v", got)
	}
}

// A done row of an older timing is never opened again: it would send at a time that is no longer right.
func TestDeleteDoseAfterTheTimingChanged(t *testing.T) {
	for name, c := range map[string]struct {
		edit func(*model.Medication)
		want string
	}{
		"other times":          {func(v *model.Medication) { v.Times = []string{"09:00", "14:00"} }, "done"},
		"a later start":        {func(v *model.Medication) { v.StartAt = clock(9, 0) }, "done"},
		"ended the day before": {func(v *model.Medication) { v.EndOn = strp("2026-11-19") }, "done"},
		"no schedule":          {func(v *model.Medication) { v.Schedule = schedule.Schedule{Kind: schedule.KindNone} }, "done"},
		"a time more":          {func(v *model.Medication) { v.Times = []string{"08:00", "14:00", "20:00"} }, "pending"},
		"the same instant, every 8 hours": {func(v *model.Medication) {
			v.Schedule = schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 8}
		}, "pending"},
	} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := doseCourse(t)
			d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(8, 5))
			edit := course
			c.edit(&edit)
			if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, clock(8, 6)); err != nil {
				t.Fatal(err)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, d.ID, clock(8, 10))
			if got := states(t, s, course.ID); got[clock(8, 0)] != c.want {
				t.Errorf("08:00 is %s, want %s: %v", got[clock(8, 0)], c.want, got)
			}
		})
	}
}

// liveCourse is a UTC kid's course of the day with these times, with the rows that the worker has made by from.
func liveCourse(t *testing.T, from time.Time, times ...string) (s *Store, kid model.Kid, parent model.Parent, course model.Medication) {
	t.Helper()
	s = openMem(t)
	parent = mustParent(t, s, "ana")
	kid = mustKidIn(t, s, parent.ID, "Lía", "UTC")
	course = oldCourse(t, s, kid.ID, parent.ID, clock(0, 0), from, times...)
	return
}

// A dose logged and taken back at the same minute leaves every row as it was, with doses before it and after it, and
// with occurrences closer together than DoseDoneLead.
func TestDoseTakenBackLeavesNoTrace(t *testing.T) {
	for name, times := range map[string][]string{
		"6 hours apart":     {"08:00", "14:00", "20:00"},
		"20 minutes apart":  {"08:00", "08:20"},
		"three in 35 min":   {"07:45", "08:00", "08:20"},
		"exactly the lead":  {"08:00", "08:30"},
		"40 minutes apart":  {"08:00", "08:40"},
		"the lead and less": {"08:00", "08:30", "08:50"},
	} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := liveCourse(t, clock(7, 0), times...)
			n := 0
			for now := clock(7, 0); now.Before(clock(9, 30)); now = now.Add(walkStep) {
				mustMaterialise(t, s, now)
				if err := s.Expire(ctx, now); err != nil {
					t.Fatal(err)
				}
				before := states(t, s, course.ID)
				d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, now), now)
				mustDeleteDose(t, s, k.ID, ana.ID, d.ID, now)
				if got := states(t, s, course.ID); !reflect.DeepEqual(got, before) {
					t.Fatalf("at %s after %d doses: %v, want %v", now.Format("15:04"), n, got, before)
				}
				// Doses stay at uneven times, two of them for one occurrence now and then.
				if m := now.Minute(); m%11 == 0 || m%11 == 2 {
					mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, now), now)
					n++
				}
			}
		})
	}
}

// 08:00 and 08:20 each have a dose from before 08:00. Whichever is taken back, one dose is left: 08:20 is due again.
func TestDeleteOneOfTwoDosesOfCloseOccurrences(t *testing.T) {
	for name, first := range map[string]bool{"the first": true, "the second": false} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := liveCourse(t, clock(7, 40), "08:00", "08:20")
			a := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(7, 50)), clock(7, 50))
			if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(8, 20)] != "pending" {
				t.Fatalf("after one dose: %v", got)
			}
			b := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(7, 52)), clock(7, 52))
			if got := states(t, s, course.ID); got[clock(8, 0)] != "done" || got[clock(8, 20)] != "done" {
				t.Fatalf("after two doses: %v", got)
			}
			if !first {
				a, b = b, a
			}
			mustDeleteDose(t, s, k.ID, ana.ID, a.ID, clock(7, 55))
			if got, want := states(t, s, course.ID), (map[time.Time]string{clock(8, 0): "done", clock(8, 20): "pending"}); !reflect.DeepEqual(got, want) {
				t.Fatalf("one dose is left: %v, want %v", got, want)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, b.ID, clock(7, 56))
			if got, want := states(t, s, course.ID), (map[time.Time]string{clock(8, 0): "pending"}); !reflect.DeepEqual(got, want) {
				t.Errorf("no dose is left: %v, want %v", got, want)
			}
		})
	}
}

// A dose taken back while its course is paused is due again once the course goes on.
func TestDeleteDoseWhilePaused(t *testing.T) {
	for name, c := range map[string]struct {
		given, now time.Time
		want       map[time.Time]string
	}{
		"already due": {clock(8, 0), clock(8, 5), map[time.Time]string{clock(8, 0): "pending", clock(14, 0): "pending"}},
		"still ahead": {clock(7, 40), clock(7, 45), map[time.Time]string{clock(8, 0): "pending"}},
	} {
		t.Run(name, func(t *testing.T) {
			s, k, ana, course := liveCourse(t, clock(7, 30), "08:00", "14:00")
			mustMaterialise(t, s, c.now)
			d := mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, c.given), c.now)
			course.Active = false
			if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, course, c.now); err != nil {
				t.Fatal(err)
			}
			mustDeleteDose(t, s, k.ID, ana.ID, d.ID, c.now)
			if got, err := s.DueEntries(ctx, k.ID, time.Hour, c.now, clock(24, 0)); err != nil || len(got) != 0 {
				t.Errorf("due while paused: %v, %v", got, err)
			}
			course.Active = true
			if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, course, c.now); err != nil {
				t.Fatal(err)
			}
			if got := states(t, s, course.ID); !reflect.DeepEqual(got, c.want) {
				t.Errorf("reminders = %v, want %v", got, c.want)
			}
		})
	}
}

// No push goes out twice for an occurrence that was opened again: a delivery is unique for each reminder and device.
func TestReopenedReminderSendsNothingTwice(t *testing.T) {
	all := Channels{Push: true, Ntfy: true}
	t.Run("sent before the dose", func(t *testing.T) {
		k := newRemKit(t)
		due, id := clock(14, 0), k.reminder(t)
		if n := mustOpenDue(t, k.s, due, all); n != 4 {
			t.Fatalf("%d deliveries, want 4", n)
		}
		for _, d := range mustClaim(t, k.s, due, 100) {
			mustSettle(t, k.s, d.ID, Settle{Outcome: OutcomeSent}, due)
		}
		now := clock(14, 5)
		d := mustDose(t, k.s, k.kid.ID, k.ana.ID, doseOf(k.course.ID, now), now)
		mustDeleteDose(t, k.s, k.kid.ID, k.ana.ID, d.ID, now)
		if got := reminderState(t, k.s, id); got != "pending" {
			t.Fatalf("the reminder is %s, want pending", got)
		}
		if n := mustOpenDue(t, k.s, now, all); n != 0 {
			t.Errorf("%d more deliveries", n)
		}
		if got := mustClaim(t, k.s, now, 100); len(got) != 0 {
			t.Errorf("claimed again: %+v", got)
		}
	})
	t.Run("logged before it was due", func(t *testing.T) {
		k := newRemKit(t)
		d := mustDose(t, k.s, k.kid.ID, k.ana.ID, doseOf(k.course.ID, clock(13, 40)), clock(13, 40))
		if n := mustOpenDue(t, k.s, clock(14, 1), all); n != 0 {
			t.Fatalf("%d deliveries for a done reminder", n)
		}
		mustDeleteDose(t, k.s, k.kid.ID, k.ana.ID, d.ID, clock(14, 10))
		if n := mustOpenDue(t, k.s, clock(14, 10), all); n != 4 {
			t.Errorf("%d deliveries, want one for each device and topic", n)
		}
	})
	t.Run("a cancelled retry stays cancelled", func(t *testing.T) {
		k := newRemKit(t)
		due, now := clock(14, 0), clock(14, 5)
		mustOpenDue(t, k.s, due, Channels{Push: true})
		waiting := mustClaim(t, k.s, due, 1)[0]
		mustSettle(t, k.s, waiting.ID, Settle{Outcome: OutcomeRetry}, due)
		d := mustDose(t, k.s, k.kid.ID, k.ana.ID, doseOf(k.course.ID, now), now)
		if err := k.s.Expire(ctx, now); err != nil {
			t.Fatal(err)
		}
		mustDeleteDose(t, k.s, k.kid.ID, k.ana.ID, d.ID, now)
		if n := mustOpenDue(t, k.s, now, Channels{Push: true}); n != 0 {
			t.Errorf("%d more deliveries", n)
		}
		if state, _, _ := deliveryState(t, k.s, waiting.ID); state != "cancelled" {
			t.Errorf("the delivery is %s, want cancelled", state)
		}
		if got := mustClaim(t, k.s, now, 100); len(got) != 0 {
			t.Errorf("claimed: %+v", got)
		}
	})
	t.Run("past the last instant", func(t *testing.T) {
		k := newRemKit(t)
		now := clock(14, 0).Add(constants.ReminderExpiry + time.Second)
		d := mustDose(t, k.s, k.kid.ID, k.ana.ID, doseOf(k.course.ID, clock(13, 40)), clock(13, 40))
		mustDeleteDose(t, k.s, k.kid.ID, k.ana.ID, d.ID, now)
		if n := mustOpenDue(t, k.s, now, all); n != 0 {
			t.Errorf("%d deliveries for an expired reminder", n)
		}
		if got := reminderState(t, k.s, reminderAt(t, k.s, k.course.ID, clock(14, 0))); got != "expired" {
			t.Errorf("the reminder is %s, want expired", got)
		}
	})
}

func TestDoseDoesNotTouchOtherRowsOrDeliveries(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	var rid string
	if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ? AND due_at = ?`, course.ID, clock(8, 0).Unix()).Scan(&rid); err != nil {
		t.Fatal(err)
	}
	execOK(t, s, `INSERT INTO reminder_deliveries(id, reminder_id, channel, target_id, parent_id, state, attempts, next_attempt_at) VALUES (?, ?, 'push', 'dev', ?, 'sent', 1, 0)`,
		model.NewID(), rid, ana.ID)
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(13, 40)), clock(13, 45))
	if n := countOf(t, s, "reminder_deliveries"); n != 1 {
		t.Errorf("%d deliveries, want the one kept", n)
	}
	if got := states(t, s, course.ID); got[clock(8, 0)] != "expired" || got[clock(14, 0)] != "done" {
		t.Errorf("reminders = %v", got)
	}
}

func TestDoseOnADSTDay(t *testing.T) {
	const zone = "America/New_York"
	ny, err := time.LoadLocation(zone)
	if err != nil {
		t.Skip("no tzdata")
	}
	local := func(y int, m time.Month, d, h, mi int) time.Time { return time.Date(y, m, d, h, mi, 0, 0, ny).UTC() }
	t.Run("spring forward gap time fires at the gap's end", func(t *testing.T) {
		s := openMem(t)
		ana := mustParent(t, s, "ana")
		k := mustKidIn(t, s, ana.ID, "Lía", zone)
		now := time.Date(2026, 3, 8, 3, 10, 0, 0, ny) // 07:10Z, EDT
		course := mustCourse(t, s, k.ID, ana.ID, timesCourse(time.Date(2026, 3, 7, 0, 0, 0, 0, ny), "02:30", "12:00"), now)
		gapEnd := local(2026, 3, 8, 3, 0)
		if got := states(t, s, course.ID); got[gapEnd] != "pending" {
			t.Fatalf("rows before the dose: %v", got)
		}
		// Its last quarter begins three and a half hours before 03:00 EDT, 14 hours after 12:00 EST.
		mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, gapEnd.Add(-3*time.Hour-30*time.Minute)), now)
		if got := states(t, s, course.ID)[gapEnd]; got != "pending" {
			t.Errorf("a dose when the last quarter begins: %s", got)
		}
		mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, gapEnd.Add(-constants.DoseDoneLead)), now)
		got := states(t, s, course.ID)
		if got[gapEnd] != "done" || got[local(2026, 3, 8, 12, 0)] != "pending" {
			t.Errorf("rows after the dose: %v", got)
		}
	})
	t.Run("the next row after done crosses the change", func(t *testing.T) {
		s := openMem(t)
		ana := mustParent(t, s, "ana")
		k := mustKidIn(t, s, ana.ID, "Lía", zone)
		now := time.Date(2026, 3, 7, 8, 10, 0, 0, ny) // EST
		course := mustCourse(t, s, k.ID, ana.ID, timesCourse(time.Date(2026, 3, 7, 0, 0, 0, 0, ny), "08:00"), now)
		mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, now), now)
		got := states(t, s, course.ID)
		want := map[time.Time]string{local(2026, 3, 7, 8, 0): "done", local(2026, 3, 8, 8, 0): "pending"}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("rows = %v, want %v", got, want)
		}
		if d := local(2026, 3, 8, 8, 0).Sub(local(2026, 3, 7, 8, 0)); d != 23*time.Hour {
			t.Fatalf("the test day is %v long, not the 23 hours of spring forward", d)
		}
	})
	t.Run("fall back day", func(t *testing.T) {
		s := openMem(t)
		ana := mustParent(t, s, "ana")
		k := mustKidIn(t, s, ana.ID, "Lía", zone)
		now := time.Date(2026, 11, 1, 8, 10, 0, 0, ny)
		course := mustCourse(t, s, k.ID, ana.ID, timesCourse(time.Date(2026, 10, 31, 0, 0, 0, 0, ny), "08:00", "20:00"), now)
		mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, time.Date(2026, 11, 1, 7, 45, 0, 0, ny)), now)
		got := states(t, s, course.ID)
		if got[local(2026, 11, 1, 8, 0)] != "done" || got[local(2026, 11, 1, 20, 0)] != "pending" {
			t.Errorf("rows = %v", got)
		}
	})
}

func TestDoseRowsAreAtomicWithTheDose(t *testing.T) {
	// The reminder change and the dose commit together: a cap refusal must leave the reminders as they were.
	s, k, ana, course := doseCourse(t)
	given := make([]time.Time, constants.MaxMedicationDosesPerKid)
	for i := range given {
		given[i] = clock(0, 0).Add(-time.Duration(i+1) * time.Second)
	}
	seedDoses(t, s, k.ID, course.ID, ana.ID, given)
	if _, err := s.CreateDose(ctx, k.ID, ana.ID, doseOf(course.ID, clock(8, 0)), clock(10, 0)); !errors.Is(err, ErrConflict) {
		t.Fatalf("over the cap: %v", err)
	}
	if got := states(t, s, course.ID); got[clock(8, 0)] != "pending" {
		t.Errorf("a refused dose marked 08:00: %v", got)
	}
}

func TestFollowingOccurrenceComesFromTheEngineNotTheRows(t *testing.T) {
	s, k, ana, course := doseCourse(t)
	execOK(t, s, `DELETE FROM reminders WHERE medication_id = ? AND due_at = ?`, course.ID, clock(14, 0).Unix())
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(15, 0)), clock(15, 0))
	if got := states(t, s, course.ID)[clock(8, 0)]; got != "expired" {
		t.Errorf("a dose after the unmaterialised 14:00 marked 08:00 %s", got)
	}
}

func TestADoneRowOfAnOldScheduleDoesNotAbsorbADose(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	course := mustCourse(t, s, k.ID, ana.ID, everyCourse(clock(0, 0), 6), clock(10, 0))
	mustMaterialise(t, s, clock(17, 40))
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(17, 45)), clock(17, 45))
	if got := states(t, s, course.ID)[clock(18, 0)]; got != "done" {
		t.Fatalf("18:00 is %q after the 17:45 dose, want done", got)
	}
	edit := course
	edit.Schedule = schedule.Schedule{Kind: schedule.KindTimes, Times: []string{"17:55"}}
	if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, clock(17, 50)); err != nil {
		t.Fatal(err)
	}
	mustDose(t, s, k.ID, ana.ID, doseOf(course.ID, clock(17, 58)), clock(17, 58))
	if got := states(t, s, course.ID)[clock(17, 55)]; got != "done" {
		t.Errorf("17:55 is %q after the 17:58 dose, want done (all: %v)", got, states(t, s, course.ID))
	}
}
