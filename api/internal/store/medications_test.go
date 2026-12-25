package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
)

var at10 = time.Date(2026, 11, 20, 10, 0, 0, 0, time.UTC)

func mustKidIn(t *testing.T, s *Store, creator, name, zone string) model.Kid {
	t.Helper()
	in := newKid(name)
	in.TimeZone = zone
	k, err := s.CreateKid(ctx, in, creator, t0)
	if err != nil {
		t.Fatal(err)
	}
	return k
}

func timesCourse(start time.Time, times ...string) model.Medication {
	return model.Medication{Name: "Amoxicillin", Dose: "2.5 ml", Active: true, StartAt: start,
		Schedule: schedule.Schedule{Kind: schedule.KindTimes, Times: times}}
}

func everyCourse(start time.Time, hours int) model.Medication {
	return model.Medication{Name: "Ibuprofen", Dose: "5 ml", Active: true, StartAt: start,
		Schedule: schedule.Schedule{Kind: schedule.KindEvery, EveryHours: hours}}
}

func mustCourse(t *testing.T, s *Store, kidID, actorID string, v model.Medication, now time.Time) model.Medication {
	t.Helper()
	got, err := s.CreateMedication(ctx, kidID, actorID, v, now)
	if err != nil {
		t.Fatal(err)
	}
	return got
}

// oldCourse is a course stored before its times had to lie 30 minutes apart.
func oldCourse(t *testing.T, s *Store, kidID, actorID string, start, now time.Time, times ...string) model.Medication {
	t.Helper()
	v := mustCourse(t, s, kidID, actorID, timesCourse(start, times[0]), now)
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := tx.Exec(`UPDATE medications SET schedule_times = ? WHERE id = ?`, strings.Join(times, ","), v.ID); err != nil {
			return err
		}
		loc, err := kidZone(ctx, tx, kidID)
		if err != nil {
			return err
		}
		return rematerialise(ctx, tx, kidID, v.ID, loc, now)
	})
	if err != nil {
		t.Fatal(err)
	}
	if v, err = s.Medication(ctx, kidID, v.ID, now); err != nil {
		t.Fatal(err)
	}
	return v
}

type reminderRow struct {
	DueAt int64
	State string
}

func reminderRows(t *testing.T, s *Store, medicationID string) []reminderRow {
	t.Helper()
	rows, err := s.w.Query(`SELECT due_at, state FROM reminders WHERE medication_id = ? ORDER BY due_at`, medicationID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []reminderRow
	for rows.Next() {
		var r reminderRow
		if err := rows.Scan(&r.DueAt, &r.State); err != nil {
			t.Fatal(err)
		}
		out = append(out, r)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return out
}

func pending(at time.Time) reminderRow { return reminderRow{at.Unix(), "pending"} }

func seedDose(t *testing.T, s *Store, kidID, medicationID, by string, givenAt time.Time, amount *string) string {
	t.Helper()
	id := model.NewID()
	if _, err := s.w.Exec(`INSERT INTO medication_doses(id, kid_id, note, created_by, updated_by, created_at, updated_at, medication_id, given_at, amount)
		VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`, id, kidID, by, by, t0.Unix(), t0.Unix(), medicationID, givenAt.Unix(), amount); err != nil {
		t.Fatal(err)
	}
	return id
}

// seedDoses is seedDose for many doses, in one statement.
func seedDoses(t *testing.T, s *Store, kidID, medicationID, by string, givenAt []time.Time) {
	t.Helper()
	seconds := make([]int64, len(givenAt))
	for i, at := range givenAt {
		seconds[i] = at.Unix()
	}
	list, err := json.Marshal(seconds)
	if err != nil {
		t.Fatal(err)
	}
	execOK(t, s, `INSERT INTO medication_doses(id, kid_id, created_by, updated_by, created_at, updated_at, medication_id, given_at)
		SELECT ? || '-' || key, ?, ?, ?, ?, ?, ?, value FROM json_each(?)`, model.NewID(), kidID, by, by, t0.Unix(), t0.Unix(), medicationID, string(list))
}

func execOK(t *testing.T, s *Store, query string, args ...any) {
	t.Helper()
	if _, err := s.w.Exec(query, args...); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
}

func countOf(t *testing.T, s *Store, table string) int {
	t.Helper()
	var n int
	if err := s.w.QueryRow(`SELECT COUNT(*) FROM ` + table).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestMedicationCRUD(t *testing.T) {
	s := openMem(t)
	ana, bo := mustParent(t, s, "ana"), mustParent(t, s, "bo")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)

	in := timesCourse(t0.Add(-time.Hour), "20:00", "08:00")
	in.EndOn, in.Note = strp("2026-11-30"), strp("with food")
	created, err := s.CreateMedication(ctx, k.ID, ana.ID, in, t0)
	if err != nil {
		t.Fatal(err)
	}
	if created.ID == "" || created.KidID != k.ID || created.CreatedBy != ana.ID || !created.CreatedAt.Equal(t0) ||
		!reflect.DeepEqual(created.Times, []string{"08:00", "20:00"}) || created.DoseCount != 0 || created.LastDose != nil {
		t.Fatalf("created = %+v", created)
	}
	if want := time.Date(2026, 11, 20, 20, 0, 0, 0, time.UTC); created.NextDue == nil || !created.NextDue.Equal(want) {
		t.Fatalf("next due = %v, want %v", created.NextDue, want)
	}
	got, err := s.Medication(ctx, k.ID, created.ID, t0)
	if err != nil || !reflect.DeepEqual(got, created) {
		t.Fatalf("Medication = %+v, %v; want %+v", got, err, created)
	}
	if list, err := s.ListMedications(ctx, k.ID, t0); err != nil || len(list) != 1 || !reflect.DeepEqual(list[0], created) {
		t.Fatalf("ListMedications = %+v, %v", list, err)
	}

	edit := got
	edit.Name, edit.EndOn, edit.Note = "Amoxicillin B", nil, nil
	edit.Schedule = schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 6}
	later := t0.Add(time.Minute)
	updated, err := s.UpdateMedication(ctx, k.ID, bo.ID, edit, later)
	if err != nil {
		t.Fatal(err)
	}
	if updated.UpdatedBy != bo.ID || !updated.UpdatedAt.Equal(later) || updated.CreatedBy != ana.ID || updated.Name != "Amoxicillin B" ||
		updated.Kind != schedule.KindEvery || updated.EveryHours != 6 || updated.Times != nil || updated.EndOn != nil || updated.Note != nil {
		t.Fatalf("updated = %+v", updated)
	}
	if got, err = s.Medication(ctx, k.ID, created.ID, later); err != nil || !reflect.DeepEqual(got, updated) {
		t.Fatalf("after update = %+v, %v; want %+v", got, err, updated)
	}

	if err := s.DeleteMedication(ctx, k.ID, bo.ID, created.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Medication(ctx, k.ID, created.ID, later); !errors.Is(err, ErrNotFound) {
		t.Errorf("after delete: %v", err)
	}
	if err := s.DeleteMedication(ctx, k.ID, bo.ID, created.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("second delete: %v", err)
	}
	if _, err := s.UpdateMedication(ctx, k.ID, bo.ID, edit, later); !errors.Is(err, ErrNotFound) {
		t.Errorf("update after delete: %v", err)
	}
}

func TestMedicationNoScheduleStoresNoColumns(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, model.Medication{Name: "Vitamin D", Dose: "1 drop", Active: true, StartAt: t0,
		Schedule: schedule.Schedule{Kind: schedule.KindNone}}, t0)
	if v.NextDue != nil || len(reminderRows(t, s, v.ID)) != 0 {
		t.Errorf("an unscheduled course has next due %v and rows %v", v.NextDue, reminderRows(t, s, v.ID))
	}
	var times sql.NullString
	var hours sql.NullInt64
	if err := s.w.QueryRow(`SELECT schedule_times, every_hours FROM medications WHERE id = ?`, v.ID).Scan(&times, &hours); err != nil || times.Valid || hours.Valid {
		t.Errorf("columns = %v %v, %v; want NULLs", times, hours, err)
	}
}

func TestMedicationRefusesAnInvalidSchedule(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	for name, sc := range map[string]schedule.Schedule{
		"no kind":       {},
		"times empty":   {Kind: schedule.KindTimes},
		"times 7:05":    {Kind: schedule.KindTimes, Times: []string{"7:05"}},
		"times close":   {Kind: schedule.KindTimes, Times: []string{"23:50", "00:10"}},
		"every 0":       {Kind: schedule.KindEvery},
		"every 169":     {Kind: schedule.KindEvery, EveryHours: constants.MaxEveryHours + 1},
		"none and hour": {Kind: schedule.KindNone, EveryHours: 1},
	} {
		v := timesCourse(t0)
		v.Schedule = sc
		if _, err := s.CreateMedication(ctx, k.ID, ana.ID, v, t0); !errors.Is(err, ErrInvalidSchedule) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if list, err := s.ListMedications(ctx, k.ID, t0); err != nil || len(list) != 0 {
		t.Errorf("list = %+v, %v; want none", list, err)
	}
}

// Such a course goes on as it is; any save of it asks for times 30 minutes apart.
func TestACourseWithCloseTimesStaysUntilItIsSavedAgain(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := oldCourse(t, s, k.ID, ana.ID, clock(0, 0), clock(7, 0), "14:00", "14:20")
	mustMaterialise(t, s, clock(14, 0))
	if got := states(t, s, v.ID); got[clock(14, 0)] != "pending" || got[clock(14, 20)] != "pending" {
		t.Errorf("reminders = %v", got)
	}
	v.Name = "Iron drops"
	if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, v, clock(14, 1)); !errors.Is(err, ErrInvalidSchedule) {
		t.Errorf("saved with its times: %v, want ErrInvalidSchedule", err)
	}
	v.Times = []string{"14:00", "14:30"}
	if got, err := s.UpdateMedication(ctx, k.ID, ana.ID, v, clock(14, 1)); err != nil || got.Name != "Iron drops" {
		t.Errorf("saved with other times: %+v, %v", got, err)
	}
}

func TestMedicationBelongsToItsKid(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	mine, other := mustKidIn(t, s, ana.ID, "Mine", "UTC"), mustKidIn(t, s, ana.ID, "Other", "UTC")
	v := mustCourse(t, s, mine.ID, ana.ID, timesCourse(t0, "08:00"), t0)

	if _, err := s.Medication(ctx, other.ID, v.ID, t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("read through another kid: %v", err)
	}
	edit := v
	edit.Name = "Changed"
	if _, err := s.UpdateMedication(ctx, other.ID, ana.ID, edit, t0); !errors.Is(err, ErrNotFound) {
		t.Errorf("update through another kid: %v", err)
	}
	if err := s.DeleteMedication(ctx, other.ID, ana.ID, v.ID); !errors.Is(err, ErrNotFound) {
		t.Errorf("delete through another kid: %v", err)
	}
	if list, err := s.ListMedications(ctx, other.ID, t0); err != nil || len(list) != 0 {
		t.Errorf("other kid's list = %+v, %v", list, err)
	}
	if got, err := s.Medication(ctx, mine.ID, v.ID, t0); err != nil || !reflect.DeepEqual(got, v) {
		t.Errorf("course changed: %+v, %v", got, err)
	}
}

func TestMedicationWriteByDisabledActor(t *testing.T) {
	s := openMem(t)
	ana, bo, cy := mustParent(t, s, "ana"), mustParent(t, s, "bo"), mustParent(t, s, "cy")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	mustGrant(t, s, k.ID, ana.ID, "bo", model.RoleCaregiver)
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(t0, "20:00"), t0)
	if err := s.SetParentDisabled(ctx, bo.ID, true, t0); err != nil {
		t.Fatal(err)
	}
	for name, actor := range map[string]string{"disabled caregiver": bo.ID, "no grant": cy.ID} {
		if _, err := s.CreateMedication(ctx, k.ID, actor, timesCourse(t0, "20:00"), t0); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s create: %v", name, err)
		}
		if _, err := s.UpdateMedication(ctx, k.ID, actor, v, t0); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s update: %v", name, err)
		}
		if err := s.DeleteMedication(ctx, k.ID, actor, v.ID); !errors.Is(err, ErrNotFound) {
			t.Errorf("%s delete: %v", name, err)
		}
	}
	if list, err := s.ListMedications(ctx, k.ID, t0); err != nil || len(list) != 1 || !reflect.DeepEqual(list[0], v) {
		t.Errorf("list = %+v, %v; want the one seeded course unchanged", list, err)
	}
}

func TestMedicationCap(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k, other := mustKidIn(t, s, ana.ID, "Lía", "UTC"), mustKidIn(t, s, ana.ID, "Otro", "UTC")
	for i := range constants.MaxMedicationsPerKid {
		v := timesCourse(t0, "08:00")
		v.Name = fmt.Sprintf("M%d", i)
		mustCourse(t, s, k.ID, ana.ID, v, t0)
	}
	if _, err := s.CreateMedication(ctx, k.ID, ana.ID, timesCourse(t0, "08:00"), t0); !errors.Is(err, ErrConflict) {
		t.Errorf("course %d: %v, want ErrConflict", constants.MaxMedicationsPerKid+1, err)
	}
	if _, err := s.CreateMedication(ctx, other.ID, ana.ID, timesCourse(t0, "08:00"), t0); err != nil {
		t.Errorf("another kid's first course: %v", err)
	}
}

func TestCreateMaterialisesNext(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")

	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "08:00", "20:00"), at10)
	evening := time.Date(2026, 11, 20, 20, 0, 0, 0, time.UTC)
	if v.NextDue == nil || !v.NextDue.Equal(evening) {
		t.Fatalf("next due = %v, want %v", v.NextDue, evening)
	}
	if got := reminderRows(t, s, v.ID); !reflect.DeepEqual(got, []reminderRow{pending(evening)}) {
		t.Errorf("rows = %v, want the 20:00 one only (08:00 is before the start)", got)
	}

	start := at10.Add(-20 * time.Minute)
	e := mustCourse(t, s, k.ID, ana.ID, everyCourse(start, 6), at10)
	want := []reminderRow{pending(start), pending(start.Add(6 * time.Hour))}
	if got := reminderRows(t, s, e.ID); !reflect.DeepEqual(got, want) {
		t.Errorf("every rows = %v, want %v", got, want)
	}
	if e.NextDue == nil || !e.NextDue.Equal(start.Add(6*time.Hour)) {
		t.Errorf("every next due = %v, want %v (a due-but-pending row is not next)", e.NextDue, start.Add(6*time.Hour))
	}
}

func TestCreateLateOccurrenceWindow(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	start := time.Date(2026, 11, 19, 0, 0, 0, 0, time.UTC)
	for name, c := range map[string]struct {
		now  time.Time
		want int
	}{
		"29 minutes late": {time.Date(2026, 11, 20, 8, 29, 0, 0, time.UTC), 2},
		"30 minutes late": {time.Date(2026, 11, 20, 8, 30, 0, 0, time.UTC), 2},
		"31 minutes late": {time.Date(2026, 11, 20, 8, 31, 0, 0, time.UTC), 1},
	} {
		v := mustCourse(t, s, k.ID, ana.ID, timesCourse(start, "08:00"), c.now)
		if got := len(reminderRows(t, s, v.ID)); got != c.want {
			t.Errorf("%s: %d rows %v, want %d", name, got, reminderRows(t, s, v.ID), c.want)
		}
	}
}

func TestMaterialiseCourseIsIdempotentAndSkipsDone(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, everyCourse(at10, 4), at10)
	run := func(now time.Time) {
		t.Helper()
		err := s.inTx(ctx, func(tx *sql.Tx) error { return materialiseCourse(ctx, tx, v.ID, time.UTC, now) })
		if err != nil {
			t.Fatal(err)
		}
	}
	run(at10)
	run(at10)
	if got := reminderRows(t, s, v.ID); len(got) != 2 || got[0] != pending(at10) || got[1] != pending(at10.Add(4*time.Hour)) {
		t.Fatalf("rows after two runs = %v", got)
	}

	execOK(t, s, `UPDATE reminders SET state = 'done' WHERE medication_id = ? AND due_at = ?`, v.ID, at10.Add(4*time.Hour).Unix())
	run(at10.Add(3*time.Hour + 45*time.Minute))
	want := []reminderRow{pending(at10), {at10.Add(4 * time.Hour).Unix(), "done"}, pending(at10.Add(8 * time.Hour))}
	if got := reminderRows(t, s, v.ID); !reflect.DeepEqual(got, want) {
		t.Errorf("rows with a done next = %v, want %v", got, want)
	}
}

func TestMaterialiseCourseRefusesANilZone(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "20:00"), at10)
	err := s.inTx(ctx, func(tx *sql.Tx) error { return materialiseCourse(ctx, tx, v.ID, nil, at10) })
	if err == nil {
		t.Error("a nil zone was accepted")
	}
}

func TestEditReplacesPendingRows(t *testing.T) {
	today := func(h, m int) time.Time { return time.Date(2026, 11, 20, h, m, 0, 0, time.UTC) }
	for name, c := range map[string]struct {
		edit func(*model.Medication)
		want []reminderRow
	}{
		"times": {func(v *model.Medication) { v.Times = []string{"09:00", "21:00"} }, []reminderRow{pending(today(21, 0))}},
		"start_at": {func(v *model.Medication) { v.StartAt = today(20, 30) },
			[]reminderRow{pending(time.Date(2026, 11, 21, 8, 0, 0, 0, time.UTC))}},
		"end_on":   {func(v *model.Medication) { v.EndOn = strp("2026-11-19") }, nil},
		"inactive": {func(v *model.Medication) { v.Active = false }, nil},
		"kind":     {func(v *model.Medication) { v.Schedule = schedule.Schedule{Kind: schedule.KindNone} }, nil},
	} {
		t.Run(name, func(t *testing.T) {
			s := openMem(t)
			ana := mustParent(t, s, "ana")
			k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
			v := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "08:00", "20:00"), at10)
			if len(reminderRows(t, s, v.ID)) != 1 {
				t.Fatalf("seed rows = %v", reminderRows(t, s, v.ID))
			}
			edit := v
			c.edit(&edit)
			got, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at10)
			if err != nil {
				t.Fatal(err)
			}
			if rows := reminderRows(t, s, v.ID); !reflect.DeepEqual(rows, c.want) {
				t.Errorf("rows = %v, want %v", rows, c.want)
			}
			if (len(c.want) == 0) != (got.NextDue == nil) {
				t.Errorf("next due = %v with rows %v", got.NextDue, c.want)
			}
		})
	}
}

func TestEditKeepsDeliveredRows(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, everyCourse(at10, 2), at10)
	// Seeded rows: 10:00 and 12:00 pending; 12:00 gets a delivery, 14:00 is added done, without a dose, and 16:00 pending.
	two, four, six := at10.Add(2*time.Hour), at10.Add(4*time.Hour), at10.Add(6*time.Hour)
	var rid string
	if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ? AND due_at = ?`, v.ID, two.Unix()).Scan(&rid); err != nil {
		t.Fatal(err)
	}
	execOK(t, s, `INSERT INTO reminder_deliveries(id, reminder_id, channel, target_id, parent_id, state, attempts, next_attempt_at) VALUES (?, ?, 'push', 'dev', ?, 'sent', 1, 0)`,
		model.NewID(), rid, ana.ID)
	for due, state := range map[int64]string{four.Unix(): "done", six.Unix(): "pending"} {
		execOK(t, s, `INSERT INTO reminders(id, kid_id, medication_id, due_at, state, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
			model.NewID(), k.ID, v.ID, due, state, at10.Unix())
	}

	edit := v
	edit.Schedule = schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 5} // grid 10:00, 15:00, ...
	if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at10); err != nil {
		t.Fatal(err)
	}
	want := []reminderRow{pending(at10), pending(two), pending(at10.Add(5 * time.Hour))}
	if got := reminderRows(t, s, v.ID); !reflect.DeepEqual(got, want) {
		t.Errorf("rows = %v, want %v (the due one and the delivered stay; the undelivered 14:00 and 16:00 went)", got, want)
	}
}

func TestNoteOnlyEditRewritesNothing(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "20:00", "08:00"), at10)
	rowOf := func() string {
		var out string
		err := s.w.QueryRow(`SELECT name || '|' || dose || '|' || schedule_kind || '|' || IFNULL(schedule_times, '-') || '|' || IFNULL(every_hours, '-') ||
			'|' || start_at || '|' || IFNULL(end_on, '-') || '|' || active FROM medications WHERE id = ?`, v.ID).Scan(&out)
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	idsOf := func() string {
		var out string
		if err := s.w.QueryRow(`SELECT group_concat(id) FROM reminders WHERE medication_id = ?`, v.ID).Scan(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	beforeRow, beforeIDs := rowOf(), idsOf()
	edit := v
	edit.Note = strp("only the note")
	got, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at10.Add(time.Minute))
	if err != nil {
		t.Fatal(err)
	}
	if rowOf() != beforeRow || idsOf() != beforeIDs {
		t.Errorf("a note-only edit changed the course %q -> %q or its rows %q -> %q", beforeRow, rowOf(), beforeIDs, idsOf())
	}
	if got.Note == nil || *got.Note != "only the note" {
		t.Errorf("note = %v", got.Note)
	}
}

func TestInactiveHasNoNextDue(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	in := timesCourse(at10, "20:00")
	in.Active = false
	v := mustCourse(t, s, k.ID, ana.ID, in, at10)
	if v.NextDue != nil || len(reminderRows(t, s, v.ID)) != 0 {
		t.Errorf("an inactive course has next due %v and rows %v", v.NextDue, reminderRows(t, s, v.ID))
	}
	edit := v
	edit.Active = true
	on, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at10)
	if err != nil || on.NextDue == nil || len(reminderRows(t, s, v.ID)) != 1 {
		t.Fatalf("activated = %+v, %v, rows %v", on, err, reminderRows(t, s, v.ID))
	}
	edit.Active = false
	off, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at10)
	if err != nil || off.NextDue != nil || len(reminderRows(t, s, v.ID)) != 0 {
		t.Errorf("deactivated = %+v, %v, rows %v", off, err, reminderRows(t, s, v.ID))
	}
}

func TestKidZoneChangeRematerialises(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "Europe/London")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(t0.Add(-10*24*time.Hour), "08:00"), t0)
	if want := time.Date(2026, 11, 21, 8, 0, 0, 0, time.UTC); v.NextDue == nil || !v.NextDue.Equal(want) {
		t.Fatalf("London next due = %v, want %v", v.NextDue, want)
	}

	k.TimeZone = "America/New_York"
	if err := s.UpdateKid(ctx, k, ana.ID, t0); err != nil {
		t.Fatal(err)
	}
	got, err := s.Medication(ctx, k.ID, v.ID, t0)
	if want := time.Date(2026, 11, 20, 13, 0, 0, 0, time.UTC); err != nil || got.NextDue == nil || !got.NextDue.Equal(want) {
		t.Fatalf("New York next due = %v, %v; want %v (08:00 EST)", got.NextDue, err, want)
	}
	if rows := reminderRows(t, s, v.ID); len(rows) != 1 {
		t.Errorf("rows = %v, want the one New York row", rows)
	}

	idOf := func() string {
		var id string
		if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ?`, v.ID).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	before := idOf()
	k.Name = "Lía B"
	if err := s.UpdateKid(ctx, k, ana.ID, t0); err != nil {
		t.Fatal(err)
	}
	if after := idOf(); after != before {
		t.Errorf("a profile edit without a zone change rewrote the rows: %q -> %q", before, after)
	}
}

func TestKidZoneChangeWithoutCoursesNeedsNoZone(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	k.TimeZone = "Not/AZone"
	if err := s.UpdateKid(ctx, k, ana.ID, t0); err != nil {
		t.Errorf("a kid with no course: %v", err)
	}
}

func TestDeleteCascadesDoses(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, everyCourse(at10, 2), at10)
	keep := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "20:00"), at10)
	for i := range 3 {
		seedDose(t, s, k.ID, v.ID, ana.ID, at10.Add(-time.Duration(i)*time.Hour), nil)
	}
	seedDose(t, s, k.ID, keep.ID, ana.ID, at10, nil)
	var rid string
	if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ? LIMIT 1`, v.ID).Scan(&rid); err != nil {
		t.Fatal(err)
	}
	execOK(t, s, `INSERT INTO reminder_deliveries(id, reminder_id, channel, target_id, parent_id, state, attempts, next_attempt_at) VALUES (?, ?, 'push', 'dev', ?, 'sent', 1, 0)`,
		model.NewID(), rid, ana.ID)

	if got, err := s.Medication(ctx, k.ID, v.ID, at10); err != nil || got.DoseCount != 3 {
		t.Fatalf("dose count = %d, %v; want 3", got.DoseCount, err)
	}
	if err := s.DeleteMedication(ctx, k.ID, ana.ID, v.ID); err != nil {
		t.Fatal(err)
	}
	for table, want := range map[string]int{"medication_doses": 1, "reminders": 1, "reminder_deliveries": 0, "medications": 1} {
		if got := countOf(t, s, table); got != want {
			t.Errorf("%s holds %d rows, want %d", table, got, want)
		}
	}
	if got, err := s.Medication(ctx, k.ID, keep.ID, at10); err != nil || got.DoseCount != 1 {
		t.Errorf("the other course = %+v, %v", got, err)
	}
}

func TestMedicationLastDoseAndCount(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	a := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "20:00"), at10)
	b := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "21:00"), at10)
	seedDose(t, s, k.ID, a.ID, ana.ID, at10.Add(-3*time.Hour), strp("1 ml"))
	newest := seedDose(t, s, k.ID, a.ID, ana.ID, at10.Add(-time.Hour), strp("2 ml"))
	seedDose(t, s, k.ID, a.ID, ana.ID, at10.Add(-2*time.Hour), nil)

	got, err := s.Medication(ctx, k.ID, a.ID, at10)
	want := &model.LastDose{ID: newest, GivenAt: at10.Add(-time.Hour), Amount: strp("2 ml")}
	if err != nil || got.DoseCount != 3 || !reflect.DeepEqual(got.LastDose, want) {
		t.Errorf("course a = %+v (last %+v), %v; want 3 doses, last %+v", got, got.LastDose, err, want)
	}
	list, err := s.ListMedications(ctx, k.ID, at10)
	if err != nil || len(list) != 2 {
		t.Fatalf("list = %+v, %v", list, err)
	}
	for _, m := range list {
		switch m.ID {
		case a.ID:
			if m.DoseCount != 3 || !reflect.DeepEqual(m.LastDose, want) {
				t.Errorf("listed a = %+v", m)
			}
		case b.ID:
			if m.DoseCount != 0 || m.LastDose != nil {
				t.Errorf("listed b = %+v", m)
			}
		}
	}
}

func TestListMedicationsOrderAndQueries(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	var ids []string
	for i := range constants.MaxMedicationsPerKid {
		v := timesCourse(at10.Add(time.Duration(i)*time.Minute), "20:00")
		v.Name = fmt.Sprintf("M%d", i)
		ids = append(ids, mustCourse(t, s, k.ID, ana.ID, v, at10).ID)
	}
	n := countReads(t, s, nil)
	list, err := s.ListMedications(ctx, k.ID, at10)
	if err != nil || len(list) != constants.MaxMedicationsPerKid {
		t.Fatalf("list = %d rows, %v", len(list), err)
	}
	if got := n.Load(); got != 6 {
		t.Errorf("a list of %d courses ran %d queries, want 6 (courses, last doses, next dues, the kid, overdue doses, dose counts)", len(list), got)
	}
	if list[0].ID != ids[len(ids)-1] || list[len(list)-1].ID != ids[0] {
		t.Errorf("order: first %s last %s; want newest start first", list[0].Name, list[len(list)-1].Name)
	}
	empty := mustKidIn(t, s, ana.ID, "Vacío", "UTC")
	if none, err := s.ListMedications(ctx, empty.ID, at10); err != nil || none == nil || len(none) != 0 {
		t.Errorf("empty list = %v, %v; want a non-nil empty slice", none, err)
	}
}

// A write that lands between the course read and its children must not show as a mixed course.
func TestCourseReadIsOneSnapshot(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	reads := map[string]func(id string) (model.Medication, error){
		"Medication": func(id string) (model.Medication, error) { return s.Medication(ctx, k.ID, id, at10) },
		"ListMedications": func(string) (model.Medication, error) {
			list, err := s.ListMedications(ctx, k.ID, at10)
			if err != nil || len(list) != 1 {
				t.Fatalf("ListMedications = %v, %v", list, err)
			}
			return list[0], nil
		},
	}
	for name, read := range reads {
		for step, write := range map[string]func(v model.Medication){
			"a dose": func(v model.Medication) { seedDose(t, s, k.ID, v.ID, ana.ID, at10.Add(-time.Minute), strp("late")) },
			"switched off": func(v model.Medication) {
				v.Active = false
				if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, v, at10); err != nil {
					t.Error(err)
				}
			},
		} {
			v := mustCourse(t, s, k.ID, ana.ID, timesCourse(at10, "20:00"), at10)
			seedDose(t, s, k.ID, v.ID, ana.ID, at10.Add(-time.Hour), strp("first"))
			var wrote atomic.Bool
			countReads(t, s, func(n int64) {
				if n == 2 && wrote.CompareAndSwap(false, true) {
					write(v)
				}
			})
			got, err := read(v.ID)
			if err != nil || !wrote.Load() {
				t.Fatalf("%s/%s: %v, wrote between the reads: %v", name, step, err, wrote.Load())
			}
			if got.Active != (got.NextDue != nil) {
				t.Errorf("%s/%s: active %v with next due %v, a mixed read", name, step, got.Active, got.NextDue)
			}
			if got.DoseCount != 1 || got.LastDose == nil || got.LastDose.Amount == nil || *got.LastDose.Amount != "first" {
				t.Errorf("%s/%s: %d doses, last %+v, a mixed read", name, step, got.DoseCount, got.LastDose)
			}
			if err := s.DeleteMedication(ctx, k.ID, ana.ID, v.ID); err != nil {
				t.Fatal(err)
			}
		}
	}
}

func TestEditDropsAnUndeliveredOldRowInTheLookback(t *testing.T) {
	at0810 := time.Date(2026, 11, 20, 8, 10, 0, 0, time.UTC)
	start := time.Date(2026, 11, 19, 0, 0, 0, 0, time.UTC)
	eight := time.Date(2026, 11, 20, 8, 0, 0, 0, time.UTC)
	hm := func(h, m int) time.Time { return time.Date(2026, 11, 20, h, m, 0, 0, time.UTC) }
	for name, c := range map[string]struct {
		prepare func(t *testing.T, s *Store, medicationID, parentID string)
		times   string
		want    []reminderRow
	}{
		"undelivered": {nil, "09:00", []reminderRow{pending(hm(9, 0))}},
		"delivered": {func(t *testing.T, s *Store, medicationID, parentID string) {
			var rid string
			if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ? AND due_at = ?`, medicationID, eight.Unix()).Scan(&rid); err != nil {
				t.Fatal(err)
			}
			execOK(t, s, `INSERT INTO reminder_deliveries(id, reminder_id, channel, target_id, parent_id, state, attempts, next_attempt_at) VALUES (?, ?, 'push', 'dev', ?, 'sent', 1, 0)`,
				model.NewID(), rid, parentID)
		}, "09:00", []reminderRow{pending(eight), pending(hm(9, 0))}},
		"done": {func(t *testing.T, s *Store, medicationID, _ string) {
			execOK(t, s, `UPDATE reminders SET state = 'done' WHERE medication_id = ? AND due_at = ?`, medicationID, eight.Unix())
		}, "09:00", []reminderRow{{eight.Unix(), "done"}, pending(hm(9, 0))}},
		"the new timing's own late row is created": {nil, "08:05", []reminderRow{pending(hm(8, 5)), pending(hm(8, 5).Add(24 * time.Hour))}},
		"an occurrence of the new timing stays":    {nil, "08:00", []reminderRow{pending(eight), pending(eight.Add(24 * time.Hour))}},
	} {
		t.Run(name, func(t *testing.T) {
			s := openMem(t)
			ana := mustParent(t, s, "ana")
			k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
			v := mustCourse(t, s, k.ID, ana.ID, timesCourse(start, "08:00"), at0810)
			if len(reminderRows(t, s, v.ID)) != 2 {
				t.Fatalf("seed rows = %v", reminderRows(t, s, v.ID))
			}
			if c.prepare != nil {
				c.prepare(t, s, v.ID, ana.ID)
			}
			ids := func() string {
				var out sql.NullString
				if err := s.w.QueryRow(`SELECT group_concat(id) FROM reminders WHERE medication_id = ? AND due_at <= ?`, v.ID, at0810.Unix()).Scan(&out); err != nil {
					t.Fatal(err)
				}
				return out.String
			}
			before := ids()
			edit := v
			edit.Times = []string{c.times}
			if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at0810); err != nil {
				t.Fatal(err)
			}
			if got := reminderRows(t, s, v.ID); !reflect.DeepEqual(got, c.want) {
				t.Errorf("rows = %v, want %v", got, c.want)
			}
			if name == "an occurrence of the new timing stays" || name == "delivered" || name == "done" {
				if after := ids(); after != before {
					t.Errorf("the kept row was rewritten: %q -> %q", before, after)
				}
			}
		})
	}
}

func TestZoneChangeDropsAnUndeliveredOldRowInTheLookback(t *testing.T) {
	at0810 := time.Date(2026, 11, 20, 8, 10, 0, 0, time.UTC)
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(time.Date(2026, 11, 19, 0, 0, 0, 0, time.UTC), "08:00"), at0810)
	e := mustCourse(t, s, k.ID, ana.ID, everyCourse(time.Date(2026, 11, 20, 8, 0, 0, 0, time.UTC), 4), at0810)
	idOf := func(medicationID string, due time.Time) string {
		var id string
		if err := s.w.QueryRow(`SELECT id FROM reminders WHERE medication_id = ? AND due_at = ?`, medicationID, due.Unix()).Scan(&id); err != nil {
			t.Fatal(err)
		}
		return id
	}
	everyRow := idOf(e.ID, time.Date(2026, 11, 20, 8, 0, 0, 0, time.UTC))

	k.TimeZone = "America/New_York"
	if err := s.UpdateKid(ctx, k, ana.ID, at0810); err != nil {
		t.Fatal(err)
	}
	if want := []reminderRow{pending(time.Date(2026, 11, 20, 13, 0, 0, 0, time.UTC))}; !reflect.DeepEqual(reminderRows(t, s, v.ID), want) {
		t.Errorf("times rows = %v, want %v (the 08:00Z one was never sent and is no longer an occurrence)", reminderRows(t, s, v.ID), want)
	}
	if got := idOf(e.ID, time.Date(2026, 11, 20, 8, 0, 0, 0, time.UTC)); got != everyRow {
		t.Errorf("an every course's due row was rewritten by a zone change: %q -> %q", everyRow, got)
	}
}

func TestNoopEditRewritesNoRowInTheLookback(t *testing.T) {
	at0810 := time.Date(2026, 11, 20, 8, 10, 0, 0, time.UTC)
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Lía", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(time.Date(2026, 11, 19, 0, 0, 0, 0, time.UTC), "08:00"), at0810)
	rows := func() string {
		var out string
		if err := s.w.QueryRow(`SELECT group_concat(id || ':' || due_at || ':' || state) FROM reminders WHERE medication_id = ?`, v.ID).Scan(&out); err != nil {
			t.Fatal(err)
		}
		return out
	}
	before := rows()
	edit := v
	edit.Name, edit.Note = "Renamed", strp("n")
	if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, edit, at0810); err != nil {
		t.Fatal(err)
	}
	if after := rows(); after != before {
		t.Errorf("a no-op edit rewrote rows: %q -> %q", before, after)
	}
}

// A course's overdue dose is what the Due list shows for it at the same moment, and stays when the list drops it: until its
// dose is given or the next one is due, or would be if the course went on.
func TestMedicationOverdue(t *testing.T) {
	at := func(d time.Time) *time.Time { return &d }
	expired := func(t *testing.T, s *Store, now time.Time) {
		t.Helper()
		mustMaterialise(t, s, now)
		if err := s.Expire(ctx, now); err != nil {
			t.Fatal(err)
		}
	}
	endsToday := func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
		v.EndOn = strp("2026-11-20")
		if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 40)); err != nil {
			t.Fatal(err)
		}
	}
	for name, tc := range map[string]struct {
		times   []string
		minutes int
		setup   func(t *testing.T, s *Store, kid, actor string, v model.Medication)
		now     time.Time
		want    *time.Time
		// The Due list no longer has it.
		dropped bool
	}{
		"just due":                    {times: []string{"10:06"}, now: clock(10, 6), want: at(clock(10, 6))},
		"missed":                      {times: []string{"10:06"}, now: clock(10, 50), want: at(clock(10, 6))},
		"the window is over":          {times: []string{"10:06"}, now: clock(11, 6), want: at(clock(10, 6)), dropped: true},
		"just before the next one":    {times: []string{"10:06"}, now: clock(34, 5), want: at(clock(10, 6)), dropped: true},
		"the next one is due":         {times: []string{"10:06"}, now: clock(34, 6), want: at(clock(34, 6))},
		"the last minute of a window": {times: []string{"10:06"}, now: clock(11, 5), want: at(clock(10, 6))},
		"a longer window":             {times: []string{"10:06"}, minutes: 120, now: clock(12, 5), want: at(clock(10, 6))},
		"two missed: the later one":   {times: []string{"12:00", "13:00"}, minutes: 1440, now: clock(13, 10), want: at(clock(13, 0))},
		"given": {times: []string{"10:06"}, now: clock(10, 50), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			mustDose(t, s, kid, actor, doseOf(v.ID, clock(10, 40)), clock(10, 40))
		}},
		"given after the window": {times: []string{"10:06"}, now: clock(11, 30), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			mustDose(t, s, kid, actor, doseOf(v.ID, clock(11, 20)), clock(11, 20))
		}},
		"given early for the next one": {times: []string{"10:06", "12:00"}, now: clock(11, 50), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			mustDose(t, s, kid, actor, doseOf(v.ID, clock(11, 40)), clock(11, 40))
		}},
		"given before it was due": {times: []string{"10:06"}, now: clock(11, 30), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			mustDose(t, s, kid, actor, doseOf(v.ID, clock(9, 20)), clock(10, 2))
		}},
		"the last one of a course that is over":                        {times: []string{"23:30"}, now: clock(47, 29), want: at(clock(23, 30)), dropped: true, setup: endsToday},
		"a course that is over, once its next one would have been due": {times: []string{"23:30"}, now: clock(47, 30), setup: endsToday},
		"the same inside a longer window":                              {times: []string{"10:06", "23:30"}, minutes: 1440, now: clock(34, 6), setup: endsToday},
		"as needed since it was missed": {times: []string{"10:06"}, now: clock(11, 30), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			v.Schedule = schedule.Schedule{Kind: schedule.KindNone}
			if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 40)); err != nil {
				t.Fatal(err)
			}
		}},
		"given, after one that was missed": {times: []string{"10:06", "12:00"}, minutes: 1440, now: clock(12, 10), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			mustDose(t, s, kid, actor, doseOf(v.ID, clock(12, 5)), clock(12, 5))
		}},
		"given and taken back": {times: []string{"10:06"}, now: clock(10, 50), want: at(clock(10, 6)), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			d := mustDose(t, s, kid, actor, doseOf(v.ID, clock(10, 40)), clock(10, 40))
			mustDeleteDose(t, s, kid, actor, d.ID, clock(10, 45))
		}},
		"switched off": {times: []string{"10:06"}, now: clock(10, 50), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			v.Active = false
			if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 40)); err != nil {
				t.Fatal(err)
			}
		}},
		"the last day is just over": {times: []string{"23:30"}, now: clock(24, 10), want: at(clock(23, 30)), setup: endsToday},
		"ended as of yesterday once it was due": {times: []string{"10:06"}, now: clock(10, 50), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			v.EndOn = strp("2026-11-19")
			if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 40)); err != nil {
				t.Fatal(err)
			}
		}},
		"moved to a later start once it was due": {times: []string{"10:06"}, now: clock(10, 50), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			v.StartAt = clock(10, 30)
			if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 40)); err != nil {
				t.Fatal(err)
			}
		}},
		"ends today": {times: []string{"10:06"}, now: clock(10, 50), want: at(clock(10, 6)), setup: func(t *testing.T, s *Store, kid, actor string, v model.Medication) {
			v.EndOn = strp("2026-11-20")
			if _, err := s.UpdateMedication(ctx, kid, actor, v, clock(10, 1)); err != nil {
				t.Fatal(err)
			}
		}},
	} {
		t.Run(name, func(t *testing.T) {
			s := openMem(t)
			ana := mustParent(t, s, "ana")
			k := mustKidIn(t, s, ana.ID, "Mia", "UTC")
			if tc.minutes != 0 {
				k.ReminderOverdueMinutes = tc.minutes
				if err := s.UpdateKid(ctx, k, ana.ID, clock(9, 0)); err != nil {
					t.Fatal(err)
				}
			}
			v := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(9, 0), tc.times...), clock(10, 0))
			other := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(100, 0), "06:00"), clock(9, 30))
			for h := clock(10, 0); !h.After(tc.now); h = h.Add(10 * time.Minute) {
				if tc.setup == nil || h.Before(clock(12, 1)) {
					expired(t, s, h)
				}
			}
			if tc.setup != nil {
				tc.setup(t, s, k.ID, ana.ID, v)
			}
			expired(t, s, tc.now)

			one, err := s.Medication(ctx, k.ID, v.ID, tc.now)
			if err != nil {
				t.Fatal(err)
			}
			list, err := s.ListMedications(ctx, k.ID, tc.now)
			if err != nil {
				t.Fatal(err)
			}
			for from, m := range map[string]model.Medication{"one": one, "list": list[slices.IndexFunc(list, func(m model.Medication) bool { return m.ID == v.ID })]} {
				if (m.Overdue == nil) != (tc.want == nil) || (tc.want != nil && !m.Overdue.Equal(*tc.want)) {
					t.Errorf("%s: overdue %v, want %v", from, m.Overdue, tc.want)
				}
				if m.NextDue != nil && !m.NextDue.After(tc.now) {
					t.Errorf("%s: next due %v is not after %v", from, m.NextDue, tc.now)
				}
			}
			for _, m := range list {
				if m.ID == other.ID && m.Overdue != nil {
					t.Errorf("the other course is overdue at %v", m.Overdue)
				}
			}
			due, err := s.DueEntries(ctx, k.ID, time.Duration(k.ReminderOverdueMinutes)*time.Minute, tc.now, tc.now.Add(time.Second))
			if err != nil {
				t.Fatal(err)
			}
			var home *time.Time
			for _, e := range due {
				if e.MedicationID == v.ID {
					home = &e.DueAt
				}
			}
			if want := tc.want != nil && !tc.dropped; (home != nil) != want || (home != nil && !home.Equal(*tc.want)) {
				t.Errorf("the Due list has %v, the course %v; dropped %v", home, one.Overdue, tc.dropped)
			}
		})
	}
}

// Once the Due list has dropped it, a missed dose is settled by a dose at or after it. One given before it counts for the
// due time before while no other dose accounts for that, but for the last quarter of the time between the two; else for
// the nearer one. A border counts for the earlier one.
func TestMedicationOverdueAfterAnEarlyDose(t *testing.T) {
	daily, twice, thrice := timesCourse(clock(-72, 0), "09:00"), timesCourse(clock(-72, 0), "08:00", "20:00"), timesCourse(clock(-72, 0), "08:00", "14:00", "22:00")
	eightHours, sixHours := everyCourse(clock(-64, 0), 8), everyCourse(clock(-64, 0), 6)
	in := func(zone, day, hhmm string) time.Time {
		loc, err := time.LoadLocation(zone)
		if err != nil {
			t.Fatal(err)
		}
		v, err := time.ParseInLocation("2006-01-02 15:04", day+" "+hhmm, loc)
		if err != nil {
			t.Fatal(err)
		}
		return v.UTC()
	}
	madrid := func(day, hhmm string) time.Time { return in("Europe/Madrid", day, hhmm) }
	london := func(day, hhmm string) time.Time { return in("Europe/London", day, hhmm) }
	for name, tc := range map[string]struct {
		zone   string
		course model.Medication
		due    time.Time
		other  time.Time // A dose for the due time before, when set.
		given  time.Time
		open   bool // The dose is not for it: it is overdue.
	}{
		"30 minutes early":                        {course: daily, due: clock(9, 0), given: clock(8, 30)},
		"35 minutes early":                        {course: daily, due: clock(9, 0), given: clock(8, 25)},
		"08:00 late, three a day":                 {course: thrice, due: clock(14, 0), given: clock(11, 5), open: true},
		"08:00 late, every 8 hours":               {course: eightHours, due: clock(16, 0), given: clock(12, 30), open: true},
		"08:00 late, every 6 hours":               {course: sixHours, due: clock(14, 0), given: clock(11, 10), open: true},
		"08:00 late, twice a day":                 {course: twice, due: clock(20, 0), given: clock(16, 30), open: true},
		"08:00 missed, a quarter before 20:00":    {course: twice, due: clock(20, 0), given: clock(17, 0), open: true},
		"08:00 missed, in the last quarter":       {course: twice, due: clock(20, 0), given: clock(17, 1)},
		"08:00 missed, 20:00 early":               {course: twice, due: clock(20, 0), given: clock(17, 30)},
		"one more after 08:00, nearer to 14:00":   {course: thrice, due: clock(14, 0), other: clock(8, 5), given: clock(11, 5)},
		"one more after 08:00, in the middle":     {course: thrice, due: clock(14, 0), other: clock(8, 5), given: clock(11, 0), open: true},
		"one more after 08:00, nearer to 08:00":   {course: twice, due: clock(20, 0), other: clock(8, 5), given: clock(10, 0), open: true},
		"one more after 08:00, five hours early":  {course: twice, due: clock(20, 0), other: clock(8, 5), given: clock(15, 0)},
		"every 8 hours, nearer to it":             {course: eightHours, due: clock(16, 0), other: clock(8, 5), given: clock(12, 30)},
		"every 8 hours, nearer to the one before": {course: eightHours, due: clock(16, 0), other: clock(8, 5), given: clock(11, 30), open: true},
		// The time before a course's first one is the schedule's, though the course had not begun: 19:00 the day before.
		"the first one, past the middle": {course: timesCourse(clock(0, 0), "09:00", "19:00"), due: clock(9, 0), given: clock(2, 1)},
		"the first one, in the middle":   {course: timesCourse(clock(0, 0), "09:00", "19:00"), due: clock(9, 0), given: clock(2, 0), open: true},
		"begun with a dose at 13:35, late for 13:00": {course: timesCourse(clock(13, 35), "08:00", "13:00", "19:00"), due: clock(19, 0),
			given: clock(13, 35), open: true},
		"begun with a dose at 15:05, late for 14:00": {course: timesCourse(clock(15, 5), "08:00", "14:00", "20:00"), due: clock(20, 0),
			given: clock(15, 5), open: true},
		"begun with a dose at 10:05, late for 08:00": {course: timesCourse(clock(10, 5), "08:00", "14:00", "22:00"), due: clock(14, 0),
			given: clock(10, 5), open: true},
		"begun with a dose at 18:30, early for 19:00": {course: timesCourse(clock(18, 30), "08:00", "13:00", "19:00"), due: clock(19, 0),
			given: clock(18, 30)},
		"begun with a dose at 18:20, early for 19:00": {course: timesCourse(clock(18, 20), "08:00", "13:00", "19:00"), due: clock(19, 0),
			given: clock(18, 20)},
		"once a day, begun with a dose at 09:00": {course: timesCourse(clock(9, 0), "20:00"), due: clock(20, 0), given: clock(9, 0)},
		"every 8 hours, a dose before the first": {course: everyCourse(clock(10, 0), 8), due: clock(10, 0), given: clock(6, 30)},
		"every 8 hours, a dose long before the first": {course: everyCourse(clock(10, 0), 8), due: clock(10, 0), given: clock(5, 30),
			open: true},
		"the first and only one of a course for one day": {course: func() model.Medication {
			v := timesCourse(clock(0, 0), "09:00")
			v.EndOn = strp("2026-11-20")
			return v
		}(), due: clock(9, 0), given: clock(2, 0)},
		// 23 hours lie between the two, so the middle is 20:30.
		"the day the clocks go forward": {zone: "Europe/Madrid", course: timesCourse(madrid("2027-03-20", "00:00"), "09:00"),
			due: madrid("2027-03-28", "09:00"), other: madrid("2027-03-27", "09:05"), given: madrid("2027-03-27", "20:45")},
		"the day the clocks go forward, nearer to the one before": {zone: "Europe/Madrid", course: timesCourse(madrid("2027-03-20", "00:00"), "09:00"),
			due: madrid("2027-03-28", "09:00"), other: madrid("2027-03-27", "09:05"), given: madrid("2027-03-27", "20:15"), open: true},
		// The last quarter begins at 03:15.
		"the day the clocks go forward, the day before missed": {zone: "Europe/Madrid", course: timesCourse(madrid("2027-03-20", "00:00"), "09:00"),
			due: madrid("2027-03-28", "09:00"), given: madrid("2027-03-28", "03:20")},
		"the day the clocks go forward, the day before late": {zone: "Europe/Madrid", course: timesCourse(madrid("2027-03-20", "00:00"), "09:00"),
			due: madrid("2027-03-28", "09:00"), given: madrid("2027-03-28", "03:10"), open: true},
		// 25 hours: the middle is 21:30.
		"the day the clocks go back": {zone: "Europe/Madrid", course: timesCourse(madrid("2026-10-20", "00:00"), "09:00"),
			due: madrid("2026-10-25", "09:00"), other: madrid("2026-10-24", "09:05"), given: madrid("2026-10-24", "21:45")},
		"the day the clocks go back, nearer to the one before": {zone: "Europe/Madrid", course: timesCourse(madrid("2026-10-20", "00:00"), "09:00"),
			due: madrid("2026-10-25", "09:00"), other: madrid("2026-10-24", "09:05"), given: madrid("2026-10-24", "21:15"), open: true},
		// 22:00 to 08:00 is nine hours in that night: the middle is 03:30, summer time.
		"begun in the night the clocks go forward": {zone: "Europe/London", course: timesCourse(london("2027-03-28", "03:40"), "08:00", "22:00"),
			due: london("2027-03-28", "08:00"), given: london("2027-03-28", "03:40")},
		"begun in the night the clocks go forward, nearer to the one before": {zone: "Europe/London",
			course: timesCourse(london("2027-03-28", "03:20"), "08:00", "22:00"),
			due:    london("2027-03-28", "08:00"), given: london("2027-03-28", "03:20"), open: true},
		// Eleven hours: the middle is 02:30, winter time.
		"begun in the night the clocks go back": {zone: "Europe/London", course: timesCourse(london("2026-10-25", "02:40"), "08:00", "22:00"),
			due: london("2026-10-25", "08:00"), given: london("2026-10-25", "02:40")},
		"begun in the night the clocks go back, nearer to the one before": {zone: "Europe/London",
			course: timesCourse(london("2026-10-25", "02:20"), "08:00", "22:00"),
			due:    london("2026-10-25", "08:00"), given: london("2026-10-25", "02:20"), open: true},
	} {
		t.Run(name, func(t *testing.T) {
			s := openMem(t)
			ana := mustParent(t, s, "ana")
			if tc.zone == "" {
				tc.zone = "UTC"
			}
			k := mustKidIn(t, s, ana.ID, "Mia", tc.zone)
			loc, err := time.LoadLocation(tc.zone)
			if err != nil {
				t.Fatal(err)
			}
			before, ok := schedule.Previous(timingOf(tc.course).endless(), loc, tc.due)
			next, ok2 := schedule.Next(timingOf(tc.course).endless(), loc, tc.due)
			if !ok || !ok2 {
				t.Fatal("no due time before or after it")
			}
			made := before.Add(-time.Hour)
			v := mustCourse(t, s, k.ID, ana.ID, tc.course, made)
			run := func(from, to time.Time) {
				t.Helper()
				for at := from; !at.After(to); at = at.Add(30 * time.Minute) {
					mustMaterialise(t, s, at)
					if err := s.Expire(ctx, at); err != nil {
						t.Fatal(err)
					}
				}
			}
			if !tc.other.IsZero() {
				run(made, tc.other)
				mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, tc.other), tc.other)
				made = tc.other
			}
			run(made, tc.given)
			mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, tc.given), tc.given)
			window := time.Duration(k.ReminderOverdueMinutes) * time.Minute
			run(tc.given, tc.due.Add(-time.Minute))
			for _, at := range []struct {
				now  time.Time
				open bool
			}{
				{tc.due, tc.open},
				{tc.due.Add(window - time.Minute), tc.open},
				{tc.due.Add(window), tc.open},
				{tc.due.Add(window + time.Minute), tc.open},
				{next.Add(-time.Minute), tc.open},
			} {
				run(at.now, at.now)
				got, err := s.Medication(ctx, k.ID, v.ID, at.now)
				if err != nil {
					t.Fatal(err)
				}
				if (got.Overdue != nil) != at.open || (at.open && !got.Overdue.Equal(tc.due)) {
					t.Errorf("at %v: overdue %v, want %v of %v", at.now, got.Overdue, at.open, tc.due)
				}
				home, err := s.DueEntries(ctx, k.ID, window, at.now, at.now.Add(time.Second))
				if err != nil {
					t.Fatal(err)
				}
				if listed := at.open && at.now.Before(tc.due.Add(window)); (len(home) > 0) != listed || (listed && !home[0].DueAt.Equal(tc.due)) {
					t.Errorf("at %v: Home lists %+v, want %v of %v", at.now, home, listed, tc.due)
				}
			}
		})
	}
}

// With 08:05 and 11:05 the second dose is an early 14:00; without the first it is the 08:00 one, and 14:00 is missed.
func TestMedicationOverdueFollowsTheOtherDose(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKidIn(t, s, ana.ID, "Mia", "UTC")
	v := mustCourse(t, s, k.ID, ana.ID, timesCourse(clock(7, 0), "08:00", "14:00", "22:00"), clock(7, 0))
	tick := func(at time.Time) {
		mustMaterialise(t, s, at)
		if err := s.Expire(ctx, at); err != nil {
			t.Fatal(err)
		}
	}
	tick(clock(8, 0))
	first := mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, clock(8, 5)), clock(8, 5))
	second := mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, clock(11, 5)), clock(11, 5))
	tick(clock(14, 0))
	tick(clock(15, 30))
	overdue := func(name string, want bool) {
		t.Helper()
		got, err := s.Medication(ctx, k.ID, v.ID, clock(15, 30))
		if err != nil {
			t.Fatal(err)
		}
		if (got.Overdue != nil) != want || (want && !got.Overdue.Equal(clock(14, 0))) {
			t.Errorf("%s: overdue %v, want %v of 14:00", name, got.Overdue, want)
		}
	}
	overdue("both", false)
	mustDeleteDose(t, s, k.ID, ana.ID, first.ID, clock(15, 30))
	overdue("the first deleted", true)
	first = mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, clock(8, 5)), clock(15, 30))
	overdue("the first logged again", false)
	first.GivenAt = clock(1, 0)
	if err := s.UpdateDose(ctx, k.ID, ana.ID, first, clock(15, 30)); err != nil {
		t.Fatal(err)
	}
	overdue("the first moved to the night", true)
	second.GivenAt = clock(13, 0)
	if err := s.UpdateDose(ctx, k.ID, ana.ID, second, clock(15, 30)); err != nil {
		t.Fatal(err)
	}
	overdue("the second moved to 13:00", false)
}
