package store

import (
	_ "embed"
	"fmt"
	"maps"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
)

// household is a kid with two devices, whose doses are logged, moved and deleted while the worker ticks.
type household struct {
	s      *Store
	kid    model.Kid
	ana    model.Parent
	loc    *time.Location
	doses  map[string][]model.MedicationDose // By course.
	pushed map[string]int                    // Sends by course, due time and device.
}

func newHousehold(t *testing.T, zone string) *household {
	t.Helper()
	h := &household{s: openMem(t), doses: map[string][]model.MedicationDose{}, pushed: map[string]int{}}
	h.ana = mustParent(t, h.s, "ana")
	h.kid = mustKidIn(t, h.s, h.ana.ID, "Mia", zone)
	for _, endpoint := range []string{"https://push.example/1", "https://push.example/2"} {
		if err := h.s.SetPushOptin(ctx, h.kid.ID, h.ana.ID, mustDevice(t, h.s, h.ana.ID, endpoint).ID); err != nil {
			t.Fatal(err)
		}
	}
	h.loc, _ = time.LoadLocation(zone)
	return h
}

// tick is one round of the worker; it returns the due times it sent, by course.
func (h *household) tick(t *testing.T, now time.Time) map[string][]int64 {
	t.Helper()
	mustMaterialise(t, h.s, now)
	mustOpenDue(t, h.s, now, Channels{Push: true})
	sent := map[string][]int64{}
	for _, d := range mustClaim(t, h.s, now, 100) {
		_, ok, err := h.s.DeliveryTarget(ctx, d, now)
		if err != nil {
			t.Fatal(err)
		}
		if !ok {
			mustSettle(t, h.s, d.ID, Settle{Outcome: OutcomeCancelled}, now)
			continue
		}
		mustSettle(t, h.s, d.ID, Settle{Outcome: OutcomeSent}, now)
		due := d.Reminder.DueAt.Unix()
		key := fmt.Sprint(d.Reminder.MedicationID, due, d.TargetID)
		if h.pushed[key]++; h.pushed[key] > 1 {
			t.Fatalf("at %v: %v pushed again to one device", now.In(h.loc), d.Reminder.DueAt.In(h.loc))
		}
		if !slices.Contains(sent[d.Reminder.MedicationID], due) {
			sent[d.Reminder.MedicationID] = append(sent[d.Reminder.MedicationID], due)
		}
	}
	if err := h.s.Expire(ctx, now); err != nil {
		t.Fatal(err)
	}
	return sent
}

func (h *household) given(course string) []time.Time {
	out := []time.Time{}
	for _, d := range h.doses[course] {
		out = append(out, d.GivenAt)
	}
	slices.SortFunc(out, time.Time.Compare)
	return out
}

// mayLeave reports whether a dose is a reason to ask for due no more: one at or after it, within 30 minutes before it, in the
// last quarter before it, or past the middle when the time before has its dose or lies before the course's start.
func mayLeave(c schedule.Course, loc *time.Location, answered map[int64]bool, given, due time.Time) bool {
	before, _ := schedule.Previous(c, loc, due)
	gap, share := due.Sub(before), 4
	if before.Before(c.StartAt) || answered[before.Unix()] {
		share = 2
	}
	early := due.Sub(given)
	return early <= 30*time.Minute || time.Duration(share)*early < gap
}

// Home, the Medication page and the pushes are read apart, so they are compared with each other and with the doses.
func TestHomeMedicationAndPushesAgree(t *testing.T) {
	const overdue = constants.DefaultReminderOverdueMinutes * time.Minute
	for name, from := range map[string]string{"forward": "2026-03-28T06:00:00+01:00", "back": "2026-10-24T06:00:00+02:00"} {
		t.Run(name, func(t *testing.T) {
			start, err := time.Parse(time.RFC3339, from)
			if err != nil {
				t.Fatal(err)
			}
			h := newHousehold(t, "Europe/Madrid")
			rnd := rand.New(rand.NewPCG(uint64(start.Unix()), 1))
			courses := []model.Medication{
				mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(start, "02:30", "08:00", "14:00", "22:00"), start),
				mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(start.Add(7*time.Hour), "09:00", "20:00"), start),
				oldCourse(t, h.s, h.kid.ID, h.ana.ID, start, start, "10:00", "10:20", "18:00", "18:40"),
				mustCourse(t, h.s, h.kid.ID, h.ana.ID, everyCourse(start.Add(-time.Hour), 4), start),
			}
			// Every due time, and every end of a window counted from one, is on a step; the doses are at any minute.
			for now := start; now.Before(start.Add(28 * time.Hour)); now = now.Add(walkStep) {
				c := courses[rnd.IntN(len(courses))]
				list := h.doses[c.ID]
				at := now.Add(-time.Duration(rnd.IntN(6*60)) * time.Minute)
				if len(list) > 0 && rnd.IntN(3) == 0 { // The same dose, logged by the other parent.
					at = list[rnd.IntN(len(list))].GivenAt.Add(time.Duration(rnd.IntN(61)-30) * time.Minute)
				}
				if at.After(now) {
					at = now
				}
				switch rnd.IntN(int(2 * time.Hour / walkStep)) {
				case 0:
					h.doses[c.ID] = append(list, mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(c.ID, now), now))
				case 1:
					h.doses[c.ID] = append(list, mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(c.ID, at), now))
				case 2:
					if len(list) > 0 {
						d := &list[rnd.IntN(len(list))]
						d.GivenAt = at
						if err := h.s.UpdateDose(ctx, h.kid.ID, h.ana.ID, *d, now); err != nil {
							t.Fatal(err)
						}
					}
				case 3:
					if len(list) > 0 {
						i := rnd.IntN(len(list))
						mustDeleteDose(t, h.s, h.kid.ID, h.ana.ID, list[i].ID, now)
						h.doses[c.ID] = slices.Delete(list, i, i+1)
					}
				}
				sent := h.tick(t, now)
				nightEnd := schedule.NightEnd(h.loc, now)
				home, err := h.s.DueEntries(ctx, h.kid.ID, overdue, now, nightEnd)
				if err != nil {
					t.Fatal(err)
				}
				page, err := h.s.ListMedications(ctx, h.kid.ID, now)
				if err != nil {
					t.Fatal(err)
				}
				for _, c := range page {
					course, doses := timingOf(c).course(), h.given(c.ID)
					answered := schedule.Answered(course, h.loc, doses)
					// One less than 30 minutes after the first of its group is the same dose, but in the course with close times.
					var own []time.Time
					for _, given := range doses {
						if len(own) == 0 || given.Sub(own[len(own)-1]) >= 30*time.Minute || slices.Contains(c.Times, "10:20") {
							own = append(own, given)
						}
					}
					open := func(due time.Time) bool {
						return !answered[due.Unix()] && (len(doses) == 0 || doses[len(doses)-1].Before(due))
					}
					var missed, next, listed []string
					if due, ok := schedule.Previous(course, h.loc, now.Add(time.Second)); ok && !due.Before(c.StartAt) && !due.Before(start) && open(due) {
						missed = append(missed, due.String())
						if now.Before(due.Add(overdue)) {
							listed = append(listed, due.String())
						}
					}
					due, _ := schedule.Next(course, h.loc, now)
					for answered[due.Unix()] {
						due, _ = schedule.Next(course, h.loc, due)
					}
					next = append(next, due.String())
					if due.Before(nightEnd) {
						listed = append(listed, due.String())
					}
					past, _ := schedule.Previous(course, h.loc, now.Add(time.Second))
					ahead, _ := schedule.Next(course, h.loc, now)
					for due, asked := range map[time.Time]bool{past: c.Overdue != nil, ahead: c.NextDue != nil && c.NextDue.Equal(ahead)} {
						if !asked && !due.Before(c.StartAt) && !due.Before(start) && (len(doses) == 0 || doses[len(doses)-1].Before(due)) &&
							!slices.ContainsFunc(own, func(given time.Time) bool { return mayLeave(course, h.loc, answered, given, due) }) {
							t.Fatalf("at %v, %+v, doses %v: %v is not asked for", now.In(h.loc), c.Schedule, doses, due.In(h.loc))
						}
					}
					rows := states(t, h.s, c.ID)
					for _, due := range slices.SortedFunc(maps.Keys(rows), time.Time.Compare) {
						if rows[due] != "done" {
							continue
						}
						following, _ := schedule.Next(course, h.loc, due)
						i := slices.IndexFunc(own, func(given time.Time) bool {
							return given.Before(following) && mayLeave(course, h.loc, answered, given, due)
						})
						if i < 0 {
							t.Fatalf("at %v, %+v, doses %v: %v is done without a dose of its own", now.In(h.loc), c.Schedule, doses, due.In(h.loc))
						}
						own = slices.Delete(own, i, i+1)
					}
					var gotMissed, gotNext, gotListed []string
					if c.Overdue != nil {
						gotMissed = append(gotMissed, c.Overdue.String())
					}
					if c.NextDue != nil {
						gotNext = append(gotNext, c.NextDue.String())
					}
					for _, e := range home {
						if e.MedicationID == c.ID {
							gotListed = append(gotListed, e.DueAt.String())
						}
					}
					if !slices.Equal(gotMissed, missed) || !slices.Equal(gotNext, next) || !slices.Equal(gotListed, listed) {
						t.Fatalf("at %v, %v %+v, doses %v:\nMedication overdue %v, want %v\nnext %v, want %v\nHome %v, want %v",
							now.In(h.loc), c.Name, c.Schedule, doses, gotMissed, missed, gotNext, next, gotListed, listed)
					}
					wants := map[int64]bool{}
					for _, due := range schedule.Occurrences(course, h.loc, now.Add(-constants.ReminderExpiry), now) {
						if !due.Before(start) && open(due) && h.pushed[fmt.Sprint(c.ID, due.Unix(), "seen")] == 0 {
							h.pushed[fmt.Sprint(c.ID, due.Unix(), "seen")]++
							wants[due.Unix()] = true
						}
					}
					if got, want := slices.Sorted(slices.Values(sent[c.ID])), slices.Sorted(maps.Keys(wants)); !slices.Equal(got, want) {
						t.Fatalf("at %v, %+v, doses %v: pushed %v, want %v", now.In(h.loc), c.Schedule, doses, got, want)
					}
				}
			}
		})
	}
}

// before-early-doses.sql is a household of 20 courses as the version before the rule for early doses stored it at 12:45;
// before-early-doses.txt is what that version then listed and pushed for a day, a line whenever a course's changed.
var (
	//go:embed testdata/before-early-doses.sql
	beforeEarlyDoses string
	//go:embed testdata/before-early-doses.txt
	listedBeforeEarlyDoses string
)

// The first run after the update: nothing comes back and nothing more is pushed; only the due times that a dose given
// before the update answers by now are gone, each with its push.
func TestFirstRunWithRowsOfTheVersionBefore(t *testing.T) {
	want := listedBeforeEarlyDoses
	for _, c := range []struct{ was, is string }{
		{`01 08:00 given at 08:05, one more at 11:40
	20T12:45 home 20T14:00, overdue, next 20T14:00
	20T14:00 pushed 20T14:00
	20T14:00 home 20T14:00 20T20:00, overdue 20T14:00, next 20T20:00
	20T15:00 home`, `01 08:00 given at 08:05, one more at 11:40
	20T12:45 home`},
		{`04 08:00 missed, a dose at 12:35
	20T12:45 home 20T14:00, overdue, next 20T14:00
	20T14:00 pushed 20T14:00
	20T14:00 home 20T14:00 20T20:00, overdue 20T14:00, next 20T20:00
	20T15:00 home`, `04 08:00 missed, a dose at 12:35
	20T12:45 home`},
		{`15 13:00 to be given, a dose at 12:20
	20T12:45 home 20T13:00, overdue, next 20T13:00
	20T13:00 pushed 20T13:00
	20T13:00 home 20T13:00, overdue 20T13:00, next 21T01:00
	20T14:00 home`, `15 13:00 to be given, a dose at 12:20
	20T12:45 home`},
		{`19 begins at 18:00, a dose at 12:30
	20T12:45 home 20T18:00, overdue, next 20T18:00
	20T18:00 pushed 20T18:00
	20T18:00 home 20T18:00 20T23:00, overdue 20T18:00, next 20T23:00
	20T19:00 home`, `19 begins at 18:00, a dose at 12:30
	20T12:45 home`},
	} {
		if strings.Count(want, c.was) != 1 {
			t.Fatalf("the version before did not list %q", c.was)
		}
		want = strings.Replace(want, c.was, c.is, 1)
	}
	s := openMem(t)
	execOK(t, s, beforeEarlyDoses)
	got := strings.Split(listsOfADay(t, s, "id000", clock(12, 45)), "\n")
	for i, line := range strings.Split(want, "\n") {
		if i >= len(got) || got[i] != line {
			t.Fatalf("line %d is %q, want %q", i+1, got[min(i, len(got)-1)], line)
		}
	}
}

// listsOfADay runs the worker for a day and writes, for each course, when one of its lists or pushes changes.
func listsOfADay(t *testing.T, s *Store, kidID string, from time.Time) string {
	t.Helper()
	const step = 5 * time.Minute
	at := func(v time.Time) string { return v.UTC().Format("2T15:04") }
	last, lines := map[string]string{}, map[string][]string{}
	for now := from; now.Before(from.Add(26 * time.Hour)); now = now.Add(step) {
		// The version before changed at these minutes only.
		if roundsBy > 1 && !slices.Contains([]int{0, 20, 30, 40, 45}, now.Minute()) {
			continue
		}
		if err := s.Materialise(ctx, now); err != nil {
			t.Fatal(err)
		}
		if _, err := s.OpenDue(ctx, now, Channels{Push: true}); err != nil {
			t.Fatal(err)
		}
		claimed, err := s.ClaimDeliveries(ctx, now, 100)
		if err != nil {
			t.Fatal(err)
		}
		pushed := map[string]string{}
		for _, d := range claimed {
			_, ok, err := s.DeliveryTarget(ctx, d, now)
			if err != nil {
				t.Fatal(err)
			}
			outcome := OutcomeCancelled
			if ok {
				outcome = OutcomeSent
				pushed[d.Reminder.MedicationID] += " " + at(d.Reminder.DueAt)
			}
			if err := s.SettleDelivery(ctx, d.ID, Settle{Outcome: outcome}, now); err != nil {
				t.Fatal(err)
			}
		}
		if err := s.Expire(ctx, now); err != nil {
			t.Fatal(err)
		}
		// As far ahead as Home looked in the version before.
		home, err := s.DueEntries(ctx, kidID, time.Hour, now, schedule.DayEnd(time.UTC, now))
		if err != nil {
			t.Fatal(err)
		}
		page, err := s.ListMedications(ctx, kidID, now)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range page {
			line := "home"
			for _, e := range home {
				if e.MedicationID == m.ID {
					line += " " + at(e.DueAt)
				}
			}
			line += ", overdue"
			if m.Overdue != nil {
				line += " " + at(*m.Overdue)
			}
			line += ", next"
			if m.NextDue != nil {
				line += " " + at(*m.NextDue)
			}
			if pushed[m.ID] != "" {
				lines[m.Name] = append(lines[m.Name], at(now)+" pushed"+pushed[m.ID])
			}
			if line != last[m.Name] {
				lines[m.Name] = append(lines[m.Name], at(now)+" "+line)
				last[m.Name] = line
			}
		}
	}
	var out strings.Builder
	for _, name := range slices.Sorted(maps.Keys(lines)) {
		fmt.Fprintf(&out, "%s\n\t%s\n", name, strings.Join(lines[name], "\n\t"))
	}
	return out.String()
}

func TestNoDueTimeIsPushedTwice(t *testing.T) {
	h := newHousehold(t, "UTC")
	v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(0, 0), "08:00", "14:00", "22:00"), clock(7, 0))
	log := func(given time.Time) func(time.Time) {
		return func(now time.Time) { mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, given), now) }
	}
	drop := func(now time.Time) {
		list, err := h.s.ListDoses(ctx, h.kid.ID, v.ID, dayQuery())
		if err != nil || len(list) == 0 {
			t.Fatal(list, err)
		}
		mustDeleteDose(t, h.s, h.kid.ID, h.ana.ID, list[0].ID, now)
	}
	times := func(hhmm ...string) func(time.Time) {
		return func(now time.Time) {
			edit := v
			edit.Times = hhmm
			if _, err := h.s.UpdateMedication(ctx, h.kid.ID, h.ana.ID, edit, now); err != nil {
				t.Fatal(err)
			}
		}
	}
	ops := map[time.Time]func(time.Time){
		clock(8, 5): log(clock(8, 5)), clock(11, 5): log(clock(11, 5)), clock(11, 30): drop, clock(13, 0): log(clock(13, 0)), clock(13, 50): drop,
		clock(14, 1): log(clock(14, 1)), clock(14, 2): drop, clock(14, 3): log(clock(12, 40)), clock(14, 4): drop,
		clock(14, 5): times("08:00", "15:00", "22:00"), clock(14, 6): times("08:00", "14:00", "22:00"),
		clock(14, 10): log(clock(14, 9)), clock(14, 20): drop,
	}
	rows := func() (out []string) {
		if err := eachRow(ctx, h.s.w, `SELECT reminder_id FROM reminder_deliveries ORDER BY id`, nil, func(row rowScanner) error {
			var id string
			err := row.Scan(&id)
			out = append(out, id)
			return err
		}); err != nil {
			t.Fatal(err)
		}
		return out
	}
	var sent []string
	var before []string
	for now := clock(7, 0); now.Before(clock(23, 0)); now = now.Add(time.Minute) {
		if op := ops[now]; op != nil {
			op(now)
		}
		for _, due := range h.tick(t, now)[v.ID] {
			sent = append(sent, now.Format("15:04")+" for "+unixTime(due).Format("15:04"))
		}
		after := rows()
		if len(after) < len(before) || !slices.Equal(after[:len(before)], before) {
			t.Fatalf("at %v: a reminder with a delivery is gone: %v, had %v", now, after, before)
		}
		before = after
	}
	if want := []string{"08:00 for 08:00", "14:00 for 14:00", "22:00 for 22:00"}; !slices.Equal(sent, want) {
		t.Errorf("pushed %v, want %v", sent, want)
	}
}

// 14:00 was missed when the dose came for 14:20: what still waits to be sent for it is not sent.
func TestAMissedTimeIsNotPushedAnyMore(t *testing.T) {
	h := newHousehold(t, "UTC")
	v := oldCourse(t, h.s, h.kid.ID, h.ana.ID, clock(0, 0), clock(7, 0), "14:00", "14:20")
	mustMaterialise(t, h.s, clock(14, 0))
	mustOpenDue(t, h.s, clock(14, 0), Channels{Push: true})
	waiting := mustClaim(t, h.s, clock(14, 0), 1)[0]
	mustSettle(t, h.s, waiting.ID, Settle{Outcome: OutcomeRetry}, clock(14, 0))
	mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(14, 12)), clock(14, 12))
	if sent := h.tick(t, clock(14, 12)); len(sent) != 0 {
		t.Errorf("pushed %v", sent)
	}
	if got := states(t, h.s, v.ID); got[clock(14, 0)] != "expired" || got[clock(14, 20)] != "done" {
		t.Errorf("reminders = %v", got)
	}
}

// 08:00 is missed and both parents log the one late dose: 14:00 is still to be given, in every list and for the pushes.
func TestALateDoseLoggedTwiceLeavesTheNextTimeDue(t *testing.T) {
	for name, given := range map[string][]time.Time{
		"a minute later":   {clock(11, 5), clock(11, 6)},
		"a minute earlier": {clock(11, 6), clock(11, 5)},
		"three times":      {clock(11, 0), clock(11, 20), clock(11, 29)},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHousehold(t, "UTC")
			v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(7, 0), "08:00", "14:00", "22:00"), clock(7, 0))
			sent := map[string]bool{}
			for now := clock(7, 0); !now.After(clock(14, 30)); now = now.Add(walkStep) {
				if now.Equal(clock(11, 45)) {
					for _, at := range given {
						mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, at), now)
					}
				}
				for _, due := range h.tick(t, now)[v.ID] {
					sent[now.Format("15:04")+" for "+unixTime(due).Format("15:04")] = true
				}
				if now.Before(clock(11, 45)) {
					continue
				}
				got, err := h.s.Medication(ctx, h.kid.ID, v.ID, now)
				if err != nil {
					t.Fatal(err)
				}
				home, err := h.s.DueEntries(ctx, h.kid.ID, time.Hour, now, now.Add(6*time.Hour))
				if err != nil {
					t.Fatal(err)
				}
				if now.Before(clock(14, 0)) != (got.Overdue == nil && got.NextDue.Equal(clock(14, 0))) ||
					!now.Before(clock(14, 0)) && (got.Overdue == nil || !got.Overdue.Equal(clock(14, 0))) ||
					len(home) != 1 || !home[0].DueAt.Equal(clock(14, 0)) {
					t.Fatalf("at %v: overdue %v, next %v, Home %+v", now, got.Overdue, got.NextDue, home)
				}
			}
			if want := map[string]bool{"08:00 for 08:00": true, "14:00 for 14:00": true}; !maps.Equal(sent, want) {
				t.Errorf("pushed %v, want %v", sent, want)
			}
		})
	}
}

// 08:00 is missed, and the parents log one dose twice, in either order, the later entry within half an hour before the next
// time: that one is not asked for again.
func TestADoseLoggedTwiceNearTheNextTimeSettlesIt(t *testing.T) {
	everyThree, ninety := everyCourse(clock(8, 0), 3), timesCourse(clock(7, 0), "08:00", "09:30", "14:00")
	for name, tc := range map[string]struct {
		course model.Medication
		given  []time.Time
	}{
		"every 3 hours, the later one first":           {everyThree, []time.Time{clock(10, 35), clock(10, 10)}},
		"every 3 hours, the earlier one first":         {everyThree, []time.Time{clock(10, 10), clock(10, 35)}},
		"08:00 and 09:30 and 14:00, the later first":   {ninety, []time.Time{clock(9, 5), clock(8, 40)}},
		"08:00 and 09:30 and 14:00, the earlier first": {ninety, []time.Time{clock(8, 40), clock(9, 5)}},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHousehold(t, "UTC")
			v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, tc.course, clock(7, 0))
			logged := slices.MaxFunc(tc.given, time.Time.Compare).Add(5 * time.Minute)
			var sent []string
			for now := clock(7, 0); !now.After(clock(14, 0)); now = now.Add(walkStep) {
				if now.Equal(logged) {
					for _, at := range tc.given {
						mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, at), now)
					}
				}
				for _, due := range h.tick(t, now)[v.ID] {
					sent = append(sent, now.Format("15:04")+" for "+unixTime(due).Format("15:04"))
				}
				if now.Before(logged) || now.Equal(clock(14, 0)) {
					continue
				}
				got, err := h.s.Medication(ctx, h.kid.ID, v.ID, now)
				if err != nil {
					t.Fatal(err)
				}
				home, err := h.s.DueEntries(ctx, h.kid.ID, time.Hour, now, now.Add(6*time.Hour))
				if err != nil {
					t.Fatal(err)
				}
				if got.Overdue != nil || !got.NextDue.Equal(clock(14, 0)) || len(home) != 1 || !home[0].DueAt.Equal(clock(14, 0)) {
					t.Fatalf("at %v: overdue %v, next %v, Home %+v; want 14:00 alone", now, got.Overdue, got.NextDue, home)
				}
			}
			if want := []string{"08:00 for 08:00", "14:00 for 14:00"}; !slices.Equal(sent, want) {
				t.Errorf("pushed %v, want %v", sent, want)
			}
		})
	}
}

// 11:20 is the same dose as 11:00, and 11:40 is another one, for 14:00: also when 11:20 is logged last. A dose logged before
// the first of a group moves it: with 10:50, 11:05 is no dose for 14:00 any more, which was not sent yet.
func TestADoseLoggedLaterMovesTheGroups(t *testing.T) {
	for name, tc := range map[string]struct {
		given []time.Time
		next  time.Time
	}{
		"in the middle of two":  {[]time.Time{clock(11, 0), clock(11, 40), clock(11, 20)}, clock(22, 0)},
		"before the second one": {[]time.Time{clock(8, 5), clock(11, 5), clock(10, 50)}, clock(14, 0)},
		"in order":              {[]time.Time{clock(8, 5), clock(10, 50), clock(11, 5)}, clock(14, 0)},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHousehold(t, "UTC")
			v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(7, 0), "08:00", "14:00", "22:00"), clock(7, 0))
			h.tick(t, clock(8, 0))
			for _, at := range tc.given {
				mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, at), clock(11, 45))
				h.tick(t, clock(11, 45))
			}
			got, err := h.s.Medication(ctx, h.kid.ID, v.ID, clock(11, 45))
			if err != nil || got.Overdue != nil || got.NextDue == nil || !got.NextDue.Equal(tc.next) {
				t.Errorf("overdue %v, next due %v, %v; want %v", got.Overdue, got.NextDue, err, tc.next)
			}
			if sent := h.tick(t, clock(14, 0)); (len(sent) == 1) != tc.next.Equal(clock(14, 0)) {
				t.Errorf("pushed %v at 14:00", sent)
			}
		})
	}
}

// The doses are logged after the last of them, in any order.
func TestTheOrderOfEntryChangesNothing(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	rnd := rand.New(rand.NewPCG(3, 4))
	for i := range 60 / roundsBy {
		times := [][]string{{"08:00", "11:00", "11:20", "15:00", "20:00"}, {"08:00", "14:00", "20:00"}}[i%2]
		given := []time.Time{}
		for len(given) < 4 {
			given = append(given, clock(7, 0).Add(time.Duration(rnd.IntN(12*60))*time.Minute))
		}
		given = append(given, given[0].Add(time.Duration(rnd.IntN(30))*time.Minute), given[1].Add(time.Duration(rnd.IntN(30))*time.Minute))
		now := clock(19, 59).Add(time.Duration(rnd.IntN(20)) * time.Minute)
		var first string
		for range 3 {
			rnd.Shuffle(len(given), func(i, j int) { given[i], given[j] = given[j], given[i] })
			k := mustKidIn(t, s, ana.ID, "Mia", "UTC")
			v := oldCourse(t, s, k.ID, ana.ID, clock(0, 0), clock(7, 0), times...)
			for _, at := range []time.Time{clock(8, 0), clock(11, 0), clock(11, 20), clock(15, 0), now} {
				mustMaterialise(t, s, at)
			}
			for _, at := range given {
				mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, at), now)
			}
			home, err := s.DueEntries(ctx, k.ID, time.Hour, now, clock(24, 0))
			if err != nil {
				t.Fatal(err)
			}
			page, err := s.Medication(ctx, k.ID, v.ID, now)
			if err != nil {
				t.Fatal(err)
			}
			got := fmt.Sprint("overdue ", page.Overdue, ", next ", page.NextDue, ", Home")
			for _, e := range home {
				got += e.DueAt.Format(" 15:04")
			}
			if first == "" {
				first = got
			}
			if got != first {
				t.Fatalf("at %v, logged %v: %s; in another order: %s", now, given, got, first)
			}
			if err := s.DeleteKid(ctx, k.ID, ana.ID); err != nil {
				t.Fatal(err)
			}
		}
	}
}

// Each dose at 60 % of the way to the next time is for the one or the other, as the dose before it was: the first was on time,
// so each one after it was early, however many there are. With one on time again, the look back begins there.
func TestALongRunOfDosesIsReadToItsStart(t *testing.T) {
	const step = 4 * time.Hour
	for _, tc := range []struct{ doses, onTime int }{
		{constants.AnsweringDoses - 1, 0}, {constants.AnsweringDoses, 0}, {constants.AnsweringDoses + 1, 0}, {6 * 365, 0},
		{6 * 365, 20}, {6 * 365, constants.AnsweringDoses - 2}, {6 * 365, constants.AnsweringDoses},
	} {
		s := openMem(t)
		ana := mustParent(t, s, "ana")
		k := mustKidIn(t, s, ana.ID, "Mia", "UTC")
		last := clock(2, 24)
		first := last.Add(-time.Duration(tc.doses-1) * step)
		v := mustCourse(t, s, k.ID, ana.ID, everyCourse(clock(0, 0).Add(-time.Duration(tc.doses)*step), 4), clock(-1, 0))
		given := []time.Time{first.Add(-144 * time.Minute)}
		for i := range tc.doses {
			at := first.Add(time.Duration(i) * step)
			if left := tc.doses - 1 - i; left > 0 && left == tc.onTime {
				at = at.Add(96 * time.Minute)
			}
			given = append(given, at)
		}
		seedDoses(t, s, k.ID, v.ID, ana.ID, given)
		mustMaterialise(t, s, last)
		got, err := s.Medication(ctx, k.ID, v.ID, last)
		if err != nil {
			t.Fatal(err)
		}
		if got.NextDue == nil || !got.NextDue.Equal(clock(8, 0)) {
			t.Errorf("after %d doses, one on time %d before the last, the next one is due %v, want 08:00", tc.doses, tc.onTime, got.NextDue)
		}
	}
}

// change is an edit of a course's times.
func change(t *testing.T, s *Store, kidID, actorID string, v model.Medication, now time.Time, times ...string) {
	t.Helper()
	v.Schedule = schedule.Schedule{Kind: schedule.KindTimes, Times: times}
	if _, err := s.UpdateMedication(ctx, kidID, actorID, v, now); err != nil {
		t.Fatal(err)
	}
}

// askedAhead are the times after now that s has open for the course.
func askedAhead(t *testing.T, s *Store, course string, now time.Time) []time.Time {
	t.Helper()
	out := []time.Time{}
	for due, state := range states(t, s, course) {
		if due.After(now) && state != "done" {
			out = append(out, due)
		}
	}
	slices.SortFunc(out, time.Time.Compare)
	return out
}

func TestATimeAheadIsAskedForOnceItsDoseCountsForAnother(t *testing.T) {
	h := newHousehold(t, "UTC")
	v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(-72, 0), "20:00"), clock(-4, 0))
	mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(-4, 0)), clock(-4, 0))
	mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(9, 0)), clock(9, 0))
	if got := askedAhead(t, h.s, v.ID, clock(9, 0)); !slices.Equal(got, []time.Time{clock(44, 0)}) {
		t.Fatalf("after the dose at 09:00: %v", got)
	}
	change(t, h.s, h.kid.ID, h.ana.ID, v, clock(10, 0), "08:00", "20:00")
	if got := askedAhead(t, h.s, v.ID, clock(10, 0)); !slices.Equal(got, []time.Time{clock(20, 0)}) {
		t.Errorf("09:00 counts for 08:00 now, and ahead is %v, want 20:00", got)
	}
	if sent := h.tick(t, clock(20, 0)); !slices.Equal(sent[v.ID], []int64{clock(20, 0).Unix()}) {
		t.Errorf("pushed at 20:00: %v", sent)
	}
}

func TestATimeTakenOutAndBroughtBackIsAskedFor(t *testing.T) {
	for name, back := range map[string]time.Time{"before it is due": clock(12, 15), "after it was due": clock(14, 10)} {
		t.Run(name, func(t *testing.T) {
			h := newHousehold(t, "UTC")
			v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(0, 0), "08:00", "14:00", "22:00"), clock(7, 0))
			mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(8, 0)), clock(8, 0))
			d := mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(12, 0)), clock(12, 0))
			change(t, h.s, h.kid.ID, h.ana.ID, v, clock(12, 5), "08:00", "15:00", "22:00")
			mustDeleteDose(t, h.s, h.kid.ID, h.ana.ID, d.ID, clock(12, 10))
			change(t, h.s, h.kid.ID, h.ana.ID, v, back, "08:00", "14:00", "22:00")
			got, err := h.s.Medication(ctx, h.kid.ID, v.ID, clock(14, 15))
			if err != nil {
				t.Fatal(err)
			}
			if got.Overdue == nil || !got.Overdue.Equal(clock(14, 0)) {
				t.Errorf("overdue at 14:15 is %v, want 14:00", got.Overdue)
			}
			if sent := h.tick(t, clock(14, 15)); !slices.Equal(sent[v.ID], []int64{clock(14, 0).Unix()}) {
				t.Errorf("pushed %v, want 14:00", sent)
			}
		})
	}
}

// Whatever was logged, moved or deleted, and whatever became of the times, of the zone or of a pause: of the times ahead the
// one that is open is the first that no dose answers, as if all rows were made anew.
func TestTheTimesAheadFollowFromTheDoses(t *testing.T) {
	times := [][]string{{"08:00", "14:00", "22:00"}, {"08:00", "15:00", "22:00"}, {"20:00"}, {"08:00", "20:00"}, {"06:00", "08:00", "09:30", "18:00"}}
	zones := []string{"Europe/Madrid", "America/New_York", "Asia/Tokyo"}
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	rnd := rand.New(rand.NewPCG(5, 1))
	for round := range 400 / roundsBy {
		k := mustKidIn(t, s, ana.ID, "Mia", zones[0])
		loc, _ := time.LoadLocation(zones[0])
		now := time.Date(2026, 10, 24, 4, 0, 0, 0, time.UTC)
		v := mustCourse(t, s, k.ID, ana.ID, timesCourse(now.Add(-48*time.Hour), times[rnd.IntN(len(times))]...), now)
		var doses []model.MedicationDose
		done := []string{}
		for range 8 {
			now = now.Add(time.Duration(rnd.IntN(5*60)) * time.Minute)
			mustMaterialise(t, s, now)
			at := now.Add(-time.Duration(rnd.IntN(2)*rnd.IntN(10*60)) * time.Minute)
			what := rnd.IntN(9)
			switch {
			case what < 4 || len(doses) == 0:
				doses = append(doses, mustDose(t, s, k.ID, ana.ID, doseOf(v.ID, at), now))
			case what == 4:
				d := &doses[rnd.IntN(len(doses))]
				d.GivenAt = at
				if err := s.UpdateDose(ctx, k.ID, ana.ID, *d, now); err != nil {
					t.Fatal(err)
				}
			case what == 5:
				i := rnd.IntN(len(doses))
				mustDeleteDose(t, s, k.ID, ana.ID, doses[i].ID, now)
				doses = slices.Delete(doses, i, i+1)
			case what == 6:
				k.TimeZone = zones[rnd.IntN(len(zones))]
				loc, _ = time.LoadLocation(k.TimeZone)
				if err := s.UpdateKid(ctx, k, ana.ID, now); err != nil {
					t.Fatal(err)
				}
			default:
				if v.Active = rnd.IntN(4) > 0; rnd.IntN(5) == 0 {
					v.Schedule = schedule.Schedule{Kind: schedule.KindEvery, EveryHours: 4 + rnd.IntN(5)}
				} else {
					v.Schedule = schedule.Schedule{Kind: schedule.KindTimes, Times: times[rnd.IntN(len(times))]}
				}
				if _, err := s.UpdateMedication(ctx, k.ID, ana.ID, v, now); err != nil {
					t.Fatal(err)
				}
			}
			done = append(done, fmt.Sprint(now.In(loc).Format("02T15:04 "), what, at.In(loc).Format(" 02T15:04")))
			var given []time.Time
			for _, d := range doses {
				given = append(given, d.GivenAt)
			}
			slices.SortFunc(given, time.Time.Compare)
			course := timingOf(v).course()
			answered := schedule.Answered(course, loc, given)
			want := []time.Time{}
			due, ok := schedule.Next(course, loc, now)
			for ok && answered[due.Unix()] {
				due, ok = schedule.Next(course, loc, due)
			}
			if ok {
				want = append(want, due)
			}
			if got := askedAhead(t, s, v.ID, now); !slices.EqualFunc(got, want, time.Time.Equal) {
				t.Fatalf("round %d, %v, %+v, doses %v: ahead is %v, want %v", round, done, v.Schedule, given, got, want)
			}
		}
		if err := s.DeleteKid(ctx, k.ID, ana.ID); err != nil {
			t.Fatal(err)
		}
	}
}

// A dose at 11:05 settled 14:00. Where it counts for another of the new times, 14:00 is asked for again; where it does not,
// 14:00 stays settled until that dose is gone.
func TestOtherTimesAskForWhatTheDosesLeave(t *testing.T) {
	for name, tc := range map[string]struct {
		times []string
		next  time.Time
	}{
		"one that the dose is late for now": {[]string{"10:30", "14:00", "22:00"}, clock(14, 0)},
		"one before it":                     {[]string{"12:00", "14:00", "22:00"}, clock(14, 0)},
		"one after it":                      {[]string{"08:00", "14:00", "18:00", "22:00"}, clock(18, 0)},
	} {
		t.Run(name, func(t *testing.T) {
			h := newHousehold(t, "UTC")
			v := mustCourse(t, h.s, h.kid.ID, h.ana.ID, timesCourse(clock(-24, 0), "08:00", "14:00", "22:00"), clock(-3, 0))
			run := func(from, to time.Time) {
				t.Helper()
				for now := from; now.Before(to); now = now.Add(walkStep) {
					if sent := h.tick(t, now); now.After(clock(8, 0)) && len(sent) != 0 {
						t.Fatalf("at %v: pushed %v", now, sent)
					}
					got, err := h.s.Medication(ctx, h.kid.ID, v.ID, now)
					if err != nil {
						t.Fatal(err)
					}
					home, err := h.s.DueEntries(ctx, h.kid.ID, time.Hour, now, now.Add(time.Second))
					if err != nil {
						t.Fatal(err)
					}
					if now.After(clock(11, 10)) && (got.Overdue != nil || len(home) != 0 || !got.NextDue.Equal(tc.next)) {
						t.Fatalf("at %v: overdue %v, Home %+v, next %v", now, got.Overdue, home, got.NextDue)
					}
				}
			}
			run(clock(-3, 0), clock(-1, 55))
			evening := mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(-1, 55)), clock(-1, 55))
			run(clock(-1, 55), clock(8, 5))
			mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(8, 5)), clock(8, 5))
			run(clock(8, 5), clock(11, 5))
			early := mustDose(t, h.s, h.kid.ID, h.ana.ID, doseOf(v.ID, clock(11, 5)), clock(11, 5))
			change(t, h.s, h.kid.ID, h.ana.ID, v, clock(11, 10), tc.times...)
			run(clock(11, 10).Add(walkStep), clock(14, 0))
			two := []int64{clock(14, 0).Unix()}
			if tc.next.Equal(clock(14, 0)) {
				if sent := h.tick(t, clock(14, 0)); !slices.Equal(sent[v.ID], two) {
					t.Errorf("pushed %v at 14:00, want 14:00", sent)
				}
				return
			}
			run(clock(14, 0), clock(14, 20))
			mustDeleteDose(t, h.s, h.kid.ID, h.ana.ID, evening.ID, clock(14, 20))
			run(clock(14, 20), clock(14, 25))
			// Without the dose that answered it, it is due.
			mustDeleteDose(t, h.s, h.kid.ID, h.ana.ID, early.ID, clock(14, 25))
			if sent := h.tick(t, clock(14, 25)); !slices.Equal(sent[v.ID], two) {
				t.Errorf("pushed %v, want 14:00", sent)
			}
		})
	}
}
