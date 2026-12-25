package schedule

import (
	"errors"
	"fmt"
	"maps"
	"math/rand/v2"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
)

const instantLayout = "2006-01-02 15:04 -0700"

func mustLoc(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func at(t *testing.T, s string) time.Time {
	t.Helper()
	v, err := time.Parse(instantLayout, s)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func times(hhmm ...string) Schedule { return Schedule{Kind: KindTimes, Times: hhmm} }

func every(h int) Schedule { return Schedule{Kind: KindEvery, EveryHours: h} }

func course(s Schedule, start time.Time, endOn string) Course {
	return Course{Schedule: s, StartAt: start, EndOn: endOn, Active: true}
}

func local(loc *time.Location, ts []time.Time) []string {
	out := make([]string, len(ts))
	for i, v := range ts {
		out[i] = v.In(loc).Format(instantLayout)
	}
	return out
}

func wantLocal(t *testing.T, loc *time.Location, got []time.Time, want ...string) {
	t.Helper()
	if g := local(loc, got); !reflect.DeepEqual(g, want) && !(len(g) == 0 && len(want) == 0) {
		t.Fatalf("occurrences:\n got %q\nwant %q", g, want)
	}
}

func TestEveryOrdinaryDay(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	c := course(every(6), at(t, "2026-01-10 08:00 -0500"), "")
	got := Occurrences(c, ny, at(t, "2026-01-10 00:00 -0500"), at(t, "2026-01-11 07:59 -0500"))
	wantLocal(t, ny, got, "2026-01-10 08:00 -0500", "2026-01-10 14:00 -0500", "2026-01-10 20:00 -0500", "2026-01-11 02:00 -0500")
}

func TestEveryKeepsAbsoluteGridAcrossDST(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	c := course(every(6), at(t, "2026-03-07 08:00 -0500"), "")
	got := Occurrences(c, ny, at(t, "2026-03-07 00:00 -0500"), at(t, "2026-03-08 23:59 -0400"))
	wantLocal(t, ny, got,
		"2026-03-07 08:00 -0500", "2026-03-07 14:00 -0500", "2026-03-07 20:00 -0500",
		"2026-03-08 03:00 -0400", "2026-03-08 09:00 -0400", "2026-03-08 15:00 -0400", "2026-03-08 21:00 -0400")
	for i := 1; i < len(got); i++ {
		if d := got[i].Sub(got[i-1]); d != 6*time.Hour {
			t.Fatalf("gap %d = %v, want 6h", i, d)
		}
	}
	fall := course(every(6), at(t, "2026-10-31 08:00 -0400"), "")
	got = Occurrences(fall, ny, at(t, "2026-10-31 00:00 -0400"), at(t, "2026-11-01 23:59 -0500"))
	wantLocal(t, ny, got,
		"2026-10-31 08:00 -0400", "2026-10-31 14:00 -0400", "2026-10-31 20:00 -0400",
		"2026-11-01 01:00 -0500", "2026-11-01 07:00 -0500", "2026-11-01 13:00 -0500", "2026-11-01 19:00 -0500")
}

// Each case lists every occurrence of a one-time course over the three days around a transition.
func TestTimesDSTResolution(t *testing.T) {
	cases := []struct {
		zone, hhmm, start, from, to string
		want                        []string
	}{
		{"America/New_York", "02:30", "2026-03-07 00:00 -0500", "2026-03-07 00:00 -0500", "2026-03-09 23:59 -0400",
			[]string{"2026-03-07 02:30 -0500", "2026-03-08 03:00 -0400", "2026-03-09 02:30 -0400"}},
		{"America/New_York", "01:30", "2026-10-31 00:00 -0400", "2026-10-31 00:00 -0400", "2026-11-02 23:59 -0500",
			[]string{"2026-10-31 01:30 -0400", "2026-11-01 01:30 -0400", "2026-11-02 01:30 -0500"}},
		{"Europe/Madrid", "02:30", "2026-03-28 00:00 +0100", "2026-03-28 00:00 +0100", "2026-03-30 23:59 +0200",
			[]string{"2026-03-28 02:30 +0100", "2026-03-29 03:00 +0200", "2026-03-30 02:30 +0200"}},
		{"Europe/Madrid", "02:30", "2026-10-24 00:00 +0200", "2026-10-24 00:00 +0200", "2026-10-26 23:59 +0100",
			[]string{"2026-10-24 02:30 +0200", "2026-10-25 02:30 +0200", "2026-10-26 02:30 +0100"}},
		{"Pacific/Auckland", "02:30", "2026-09-26 00:00 +1200", "2026-09-26 00:00 +1200", "2026-09-28 23:59 +1300",
			[]string{"2026-09-26 02:30 +1200", "2026-09-27 03:00 +1300", "2026-09-28 02:30 +1300"}},
		{"Pacific/Auckland", "02:30", "2026-04-04 00:00 +1300", "2026-04-04 00:00 +1300", "2026-04-06 23:59 +1200",
			[]string{"2026-04-04 02:30 +1300", "2026-04-05 02:30 +1300", "2026-04-06 02:30 +1200"}},
		{"Australia/Lord_Howe", "02:15", "2026-10-03 00:00 +1030", "2026-10-03 00:00 +1030", "2026-10-05 23:59 +1100",
			[]string{"2026-10-03 02:15 +1030", "2026-10-04 02:30 +1100", "2026-10-05 02:15 +1100"}},
		{"Australia/Lord_Howe", "01:45", "2026-04-04 00:00 +1100", "2026-04-04 00:00 +1100", "2026-04-06 23:59 +1030",
			[]string{"2026-04-04 01:45 +1100", "2026-04-05 01:45 +1100", "2026-04-06 01:45 +1030"}},
		{"America/Havana", "00:00", "2026-03-07 00:00 -0500", "2026-03-07 00:00 -0500", "2026-03-09 23:59 -0400",
			[]string{"2026-03-07 00:00 -0500", "2026-03-08 01:00 -0400", "2026-03-09 00:00 -0400"}},
		{"America/Santiago", "00:00", "2026-09-05 00:00 -0400", "2026-09-05 00:00 -0400", "2026-09-07 23:59 -0300",
			[]string{"2026-09-05 00:00 -0400", "2026-09-06 01:00 -0300", "2026-09-07 00:00 -0300"}},
		{"America/Santiago", "23:30", "2026-04-03 00:00 -0300", "2026-04-03 00:00 -0300", "2026-04-05 23:59 -0400",
			[]string{"2026-04-03 23:30 -0300", "2026-04-04 23:30 -0300", "2026-04-05 23:30 -0400"}},
		{"America/Santiago", "00:00", "2026-04-04 00:00 -0300", "2026-04-04 00:00 -0300", "2026-04-06 23:59 -0400",
			[]string{"2026-04-04 00:00 -0300", "2026-04-05 00:00 -0400", "2026-04-06 00:00 -0400"}},
	}
	for _, c := range cases {
		t.Run(c.zone+" "+c.hhmm+" "+c.start[:10], func(t *testing.T) {
			loc := mustLoc(t, c.zone)
			got := Occurrences(course(times(c.hhmm), at(t, c.start), ""), loc, at(t, c.from), at(t, c.to))
			wantLocal(t, loc, got, c.want...)
		})
	}
}

func TestTimesGapCollapsesToOneOccurrence(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	c := course(times("02:15", "02:45", "03:00", "03:30"), at(t, "2026-03-08 00:00 -0500"), "2026-03-08")
	got := Occurrences(c, ny, at(t, "2026-03-08 00:00 -0500"), at(t, "2026-03-09 00:00 -0400"))
	wantLocal(t, ny, got, "2026-03-08 03:00 -0400", "2026-03-08 03:30 -0400")
}

func TestMidnightDSTEndOn(t *testing.T) {
	cases := []struct {
		zone, start, endOn, to string
		want                   []string
	}{
		{"America/Havana", "2026-03-06 00:00 -0500", "2026-03-08", "2026-03-12 00:00 -0400",
			[]string{"2026-03-06 00:00 -0500", "2026-03-07 00:00 -0500", "2026-03-08 01:00 -0400"}},
		{"America/Havana", "2026-03-06 00:00 -0500", "2026-03-07", "2026-03-12 00:00 -0400",
			[]string{"2026-03-06 00:00 -0500", "2026-03-07 00:00 -0500"}},
		{"America/Santiago", "2026-09-04 00:00 -0400", "2026-09-06", "2026-09-10 00:00 -0300",
			[]string{"2026-09-04 00:00 -0400", "2026-09-05 00:00 -0400", "2026-09-06 01:00 -0300"}},
		{"America/Santiago", "2026-09-04 00:00 -0400", "2026-09-05", "2026-09-10 00:00 -0300",
			[]string{"2026-09-04 00:00 -0400", "2026-09-05 00:00 -0400"}},
		{"America/Santiago", "2026-04-03 00:00 -0300", "2026-04-04", "2026-04-10 00:00 -0400",
			[]string{"2026-04-03 00:00 -0300", "2026-04-04 00:00 -0300"}},
	}
	for _, c := range cases {
		t.Run(c.zone+" "+c.endOn, func(t *testing.T) {
			loc := mustLoc(t, c.zone)
			cr := course(times("00:00"), at(t, c.start), c.endOn)
			got := Occurrences(cr, loc, at(t, c.start), at(t, c.to))
			wantLocal(t, loc, got, c.want...)
		})
	}
}

func TestEndOnIsInclusive(t *testing.T) {
	cases := []struct {
		name, zone, hhmm, start, endOn string
		want                           []string
	}{
		{"santiago fall-back day keeps the earlier 23:59", "America/Santiago", "23:59", "2026-04-03 12:00 -0300", "2026-04-04",
			[]string{"2026-04-03 23:59 -0300", "2026-04-04 23:59 -0300"}},
		{"new york ordinary day", "America/New_York", "23:59", "2026-01-10 12:00 -0500", "2026-01-11",
			[]string{"2026-01-10 23:59 -0500", "2026-01-11 23:59 -0500"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			loc := mustLoc(t, c.zone)
			start := at(t, c.start)
			got := Occurrences(course(times(c.hhmm), start, c.endOn), loc, start, start.Add(30*24*time.Hour))
			wantLocal(t, loc, got, c.want...)
		})
	}
}

func TestCourseStartingMidDaySkipsEarlierTime(t *testing.T) {
	madrid := mustLoc(t, "Europe/Madrid")
	c := course(times("08:00", "20:00"), at(t, "2026-06-01 13:00 +0200"), "")
	got := Occurrences(c, madrid, at(t, "2026-06-01 00:00 +0200"), at(t, "2026-06-02 23:59 +0200"))
	wantLocal(t, madrid, got, "2026-06-01 20:00 +0200", "2026-06-02 08:00 +0200", "2026-06-02 20:00 +0200")
	exact := course(times("08:00"), at(t, "2026-06-01 08:00 +0200"), "")
	got = Occurrences(exact, madrid, at(t, "2026-06-01 00:00 +0200"), at(t, "2026-06-01 23:59 +0200"))
	wantLocal(t, madrid, got, "2026-06-01 08:00 +0200")
}

func TestCourseEndingTodayAndEndOnBeforeStart(t *testing.T) {
	madrid := mustLoc(t, "Europe/Madrid")
	now := at(t, "2026-06-10 12:00 +0200")
	today := course(times("08:00", "20:00"), at(t, "2026-06-01 09:00 +0200"), "2026-06-10")
	got := Occurrences(today, madrid, now.Add(-24*time.Hour), now.Add(72*time.Hour))
	wantLocal(t, madrid, got, "2026-06-09 20:00 +0200", "2026-06-10 08:00 +0200", "2026-06-10 20:00 +0200")
	if n, ok := Next(today, madrid, now); !ok || !n.Equal(at(t, "2026-06-10 20:00 +0200")) {
		t.Fatalf("Next = %v %v", n, ok)
	}
	if n, ok := Next(today, madrid, at(t, "2026-06-10 20:00 +0200")); ok {
		t.Fatalf("Next past end_on = %v, want none", n)
	}
	for _, endOn := range []string{"2026-05-31", "2026-06-09"} {
		past := course(times("08:00"), at(t, "2026-06-10 09:00 +0200"), endOn)
		if got := Occurrences(past, madrid, now.Add(-30*24*time.Hour), now.Add(30*24*time.Hour)); len(got) != 0 {
			t.Fatalf("end_on %s before start: %v", endOn, got)
		}
		if _, ok := Next(past, madrid, now.Add(-30*24*time.Hour)); ok {
			t.Fatalf("end_on %s before start: Next found one", endOn)
		}
		ev := course(every(4), at(t, "2026-06-10 09:00 +0200"), endOn)
		if got := Occurrences(ev, madrid, now.Add(-30*24*time.Hour), now.Add(30*24*time.Hour)); len(got) != 0 {
			t.Fatalf("every with end_on %s before start: %v", endOn, got)
		}
	}
	ev := course(every(8), at(t, "2026-06-10 06:00 +0200"), "2026-06-10")
	wantLocal(t, madrid, Occurrences(ev, madrid, now.Add(-48*time.Hour), now.Add(48*time.Hour)),
		"2026-06-10 06:00 +0200", "2026-06-10 14:00 +0200", "2026-06-10 22:00 +0200")
}

func TestFromToInclusive(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	c := course(times("08:00", "12:00", "20:00"), at(t, "2026-01-01 00:00 -0500"), "")
	from, to := at(t, "2026-01-05 08:00 -0500"), at(t, "2026-01-05 20:00 -0500")
	wantLocal(t, ny, Occurrences(c, ny, from, to), "2026-01-05 08:00 -0500", "2026-01-05 12:00 -0500", "2026-01-05 20:00 -0500")
	wantLocal(t, ny, Occurrences(c, ny, from.Add(time.Nanosecond), to.Add(-time.Nanosecond)), "2026-01-05 12:00 -0500")
	wantLocal(t, ny, Occurrences(c, ny, from, from), "2026-01-05 08:00 -0500")
	if got := Occurrences(c, ny, to, from); len(got) != 0 {
		t.Fatalf("from after to: %v", got)
	}
	ev := course(every(4), at(t, "2026-01-05 08:00 -0500"), "")
	wantLocal(t, ny, Occurrences(ev, ny, from, at(t, "2026-01-05 16:00 -0500")),
		"2026-01-05 08:00 -0500", "2026-01-05 12:00 -0500", "2026-01-05 16:00 -0500")
}

func TestNext(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	c := course(times("08:00", "20:00"), at(t, "2026-01-01 00:00 -0500"), "2026-01-06")
	steps := []struct{ after, want string }{
		{"2025-12-31 23:00 -0500", "2026-01-01 08:00 -0500"},
		{"2026-01-05 07:59 -0500", "2026-01-05 08:00 -0500"},
		{"2026-01-05 08:00 -0500", "2026-01-05 20:00 -0500"},
		{"2026-01-05 20:00 -0500", "2026-01-06 08:00 -0500"},
		{"2026-01-05 23:59 -0500", "2026-01-06 08:00 -0500"},
	}
	for _, s := range steps {
		n, ok := Next(c, ny, at(t, s.after))
		if !ok || !n.Equal(at(t, s.want)) {
			t.Fatalf("Next(%s) = %v %v, want %s", s.after, n.In(ny), ok, s.want)
		}
	}
	if n, ok := Next(c, ny, at(t, "2026-01-06 20:00 -0500")); ok {
		t.Fatalf("Next past end_on = %v", n.In(ny))
	}
	ev := course(every(6), at(t, "2026-01-01 08:00 -0500"), "")
	if n, ok := Next(ev, ny, at(t, "2026-01-03 21:00 -0500")); !ok || !n.Equal(at(t, "2026-01-04 02:00 -0500")) {
		t.Fatalf("every Next = %v %v", n.In(ny), ok)
	}
	if n, ok := Next(ev, ny, at(t, "2026-01-04 02:00 -0500")); !ok || !n.Equal(at(t, "2026-01-04 08:00 -0500")) {
		t.Fatalf("every Next on the grid = %v %v", n.In(ny), ok)
	}
	if n, ok := Next(ev, ny, at(t, "2025-06-01 00:00 -0400")); !ok || !n.Equal(at(t, "2026-01-01 08:00 -0500")) {
		t.Fatalf("every Next before start = %v %v", n.In(ny), ok)
	}
	far := course(times("09:00"), at(t, "2026-01-01 00:00 -0500"), "")
	if n, ok := Next(far, ny, at(t, "2031-07-04 10:00 -0400")); !ok || !n.Equal(at(t, "2031-07-05 09:00 -0400")) {
		t.Fatalf("Next years after start = %v %v", n.In(ny), ok)
	}
}

func TestPrevious(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	twice := course(times("08:00", "20:00"), at(t, "2026-01-01 09:00 -0500"), "")
	weekly := course(every(constants.MaxEveryHours), at(t, "2026-01-01 08:00 -0500"), "")
	for _, c := range []struct {
		name     string
		course   Course
		loc      *time.Location
		at, want string
	}{
		{"the same day", twice, ny, "2026-01-05 20:00 -0500", "2026-01-05 08:00 -0500"},
		{"the day before", twice, ny, "2026-01-05 08:00 -0500", "2026-01-04 20:00 -0500"},
		{"off the grid", twice, ny, "2026-01-05 20:01 -0500", "2026-01-05 20:00 -0500"},
		{"before the course began", twice, ny, "2026-01-01 20:00 -0500", "2026-01-01 08:00 -0500"},
		{"the day before the course began", course(times("20:00"), at(t, "2026-01-01 09:00 -0500"), ""), ny, "2026-01-01 20:00 -0500", "2025-12-31 20:00 -0500"},
		{"over a clock change", course(times("09:00"), at(t, "2026-01-01 00:00 -0500"), ""), ny, "2026-03-08 09:00 -0400", "2026-03-07 09:00 -0500"},
		{"the longest step", weekly, ny, "2026-01-15 08:00 -0500", "2026-01-08 08:00 -0500"},
		{"the longest step before the course began", weekly, ny, "2026-01-01 08:00 -0500", "2025-12-25 08:00 -0500"},
		{"no times", course(Schedule{Kind: KindNone}, at(t, "2026-01-01 08:00 -0500"), ""), ny, "2026-01-05 08:00 -0500", ""},
		{"the most in its reach", course(every(1), at(t, "2025-01-01 08:00 -0500"), ""), ny, "2026-01-05 08:00 -0500", "2026-01-05 07:00 -0500"},
	} {
		got, ok := Previous(c.course, c.loc, at(t, c.at))
		if ok != (c.want != "") || (ok && !got.Equal(at(t, c.want))) {
			t.Errorf("%s: Previous(%s) = %v %v, want %s", c.name, c.at, got.In(c.loc), ok, c.want)
		}
	}
}

func TestAnswered(t *testing.T) {
	utc, madrid := time.UTC, mustLoc(t, "Europe/Madrid")
	start := at(t, "2026-01-01 00:00 +0000")
	thrice := course(times("08:00", "14:00", "22:00"), start, "")
	pair := course(times("14:00", "14:20"), start, "")
	forty := course(times("14:00", "14:40"), start, "")
	hour := course(times("13:00", "14:00"), start, "")
	more := course(times("13:00", "14:01"), start, "")
	short := course(times("07:45", "08:00", "08:20"), start, "")
	midnight := course(times("23:30", "00:30"), start, "")
	night := course(times("09:00"), at(t, "2026-03-20 00:00 +0100"), "")
	three := course(every(3), at(t, "2026-01-05 08:00 +0000"), "")
	seventy := course(times("13:00", "14:10"), start, "")
	for _, c := range []struct {
		name   string
		course Course
		loc    *time.Location
		doses  string // On 5 January, or with their day.
		want   string
	}{
		{"none", thrice, utc, "", ""},
		{"30 minutes early", thrice, utc, "07:30", "08:00"},
		{"late", thrice, utc, "10:59", "08:00"},
		{"late, past the middle, with 08:00 open", thrice, utc, "11:05", "08:00"},
		{"08:00 open, a quarter before 14:00", thrice, utc, "12:30", "08:00"},
		{"08:00 open, in the last quarter", thrice, utc, "12:31", "14:00"},
		{"08:00 given, in the middle", thrice, utc, "08:05 11:00", "08:00"},
		{"08:00 given, past the middle", thrice, utc, "08:05 11:01", "08:00 14:00"},
		{"08:00 given late, past the middle", thrice, utc, "11:05 11:35", "08:00 14:00"},
		{"08:00 given, twice", thrice, utc, "08:00 08:05", "08:00"},
		{"08:00 given early, then late", thrice, utc, "07:35 08:20", "08:00"},
		{"two at a time", thrice, utc, "08:05 11:35 11:40", "08:00 14:00"},
		{"08:00 open, the late dose logged twice", thrice, utc, "11:05 11:06", "08:00"},
		{"08:00 open, the late dose logged 29 minutes apart", thrice, utc, "11:05 11:34", "08:00"},
		{"08:00 open, the late dose logged three times", thrice, utc, "11:00 11:20 11:29", "08:00"},
		{"08:00 open, 20 minutes apart each, the third a new one", thrice, utc, "11:00 11:20 11:40", "08:00 14:00"},
		{"08:00 open, the third belongs to the second", thrice, utc, "10:55 11:25 11:50", "08:00 14:00"},
		{"08:00 given, twice around the middle", thrice, utc, "08:05 10:50 11:05", "08:00"},
		{"08:00 open, twice around the last quarter", thrice, utc, "12:25 12:35", "08:00"},
		{"08:00 open, logged twice, the second in the lead of 11:00", three, utc, "10:10 10:35", "08:00 11:00"},
		{"08:00 open, logged twice, the second where the lead begins", three, utc, "10:10 10:30", "08:00 11:00"},
		{"08:00 open, logged twice, the second before the lead", three, utc, "10:10 10:29", "08:00"},
		{"08:00 open, logged three times, the last in the lead", three, utc, "10:08 10:20 10:35", "08:00 11:00"},
		{"70 minutes apart, the first entry past the middle", seventy, utc, "13:36 13:50", "13:00 14:10"},
		{"70 minutes apart, the first entry in the middle", seventy, utc, "13:35 13:50", "13:00"},
		{"each past the middle", thrice, utc, "07:40 11:35 18:35", "08:00 14:00 22:00"},
		{"each past the middle, the first one open", thrice, utc, "11:35 18:35", "08:00 14:00"},
		{"close ones, one dose in the lead of both", pair, utc, "13:55", "14:00"},
		{"close ones, two doses in the lead of both", pair, utc, "13:51 13:55", "14:00 14:20"},
		{"close ones, three doses", pair, utc, "13:51 13:52 13:55", "14:00 14:20"},
		{"close ones, the lead of one", pair, utc, "13:35 13:40", "14:00"},
		{"close ones, the first open, before the middle", pair, utc, "14:09", "14:00"},
		{"close ones, the first open, in the middle", pair, utc, "14:10", "14:20"},
		{"close ones, the first given", pair, utc, "14:00 14:01", "14:00 14:20"},
		{"40 minutes apart, the first given, in the lead", forty, utc, "14:00 14:10", "14:00 14:40"},
		{"40 minutes apart, the first given, before the lead", forty, utc, "14:00 14:09", "14:00"},
		{"an hour apart, the first late, the second on time", hour, utc, "13:29 13:57", "13:00 14:00"},
		{"an hour apart over midnight", midnight, utc, "2026-01-05 23:59,2026-01-06 00:27", "23:30 00:30"},
		{"more than an hour apart, a dose twice", more, utc, "13:29 13:57", "13:00"},
		{"every hour, the first late, the second on time", course(every(1), start, ""), utc, "13:29 13:57", "13:00 14:00"},
		{"three close ones", short, utc, "07:40 07:51 07:55", "07:45 08:00 08:20"},
		{"the first time, past the middle", course(times("09:00", "19:00"), at(t, "2026-01-05 00:00 +0000"), ""), utc, "02:01", "09:00"},
		{"the first time, in the middle", course(times("09:00", "19:00"), at(t, "2026-01-05 00:00 +0000"), ""), utc, "02:00", ""},
		{"days before the first time", course(times("09:00", "19:00"), at(t, "2026-01-07 00:00 +0000"), ""), utc, "08:00", ""},
		{"after the last time", course(times("09:00"), start, "2026-01-05"), utc, "08:55 21:30", "09:00"},
		{"the last time, given late", course(times("09:00"), start, "2026-01-05"), utc, "23:30", "09:00"},
		{"no times", course(Schedule{Kind: KindNone}, start, ""), utc, "08:00", ""},
		// 23 hours, the middle is 20:30; 25 hours, 21:30.
		{"the clocks go forward, past the middle", night, madrid, "2026-03-28 09:00,2026-03-28 20:31", "09:00 09:00"},
		{"the clocks go forward, in the middle", night, madrid, "2026-03-28 09:00,2026-03-28 20:30", "09:00"},
		{"the clocks go back, past the middle", night, madrid, "2026-10-24 09:00,2026-10-24 21:31", "09:00 09:00"},
		{"the clocks go back, in the middle", night, madrid, "2026-10-24 09:00,2026-10-24 21:30", "09:00"},
	} {
		var doses []time.Time
		for _, v := range strings.FieldsFunc(c.doses, func(r rune) bool { return r == ',' || r == ' ' && !strings.Contains(c.doses, "-") }) {
			if !strings.Contains(v, "-") {
				v = "2026-01-05 " + v
			}
			given, err := time.ParseInLocation("2006-01-02 15:04", v, c.loc)
			if err != nil {
				t.Fatal(err)
			}
			doses = append(doses, given)
		}
		var got []string
		answered := Answered(c.course, c.loc, doses)
		for _, due := range slices.Sorted(maps.Keys(answered)) {
			got = append(got, time.Unix(due, 0).In(c.loc).Format("15:04"))
		}
		if got := strings.Join(got, " "); got != c.want {
			t.Errorf("%s: %q answer %q, want %q", c.name, c.doses, got, c.want)
		}
	}
}

// Whatever the doses, each answers one due time at most and with a reason, and one more dose takes no answer away unless it
// is the same one as another. One logged again answers a due time at most 30 minutes after it too, when the first entry of its
// group lies past the middle between that time and the one before; no other due time so soon after a dose stays open. A dose
// that stands alone needs none of those before it.
func TestAnsweredProperties(t *testing.T) {
	madrid := mustLoc(t, "Europe/Madrid")
	rnd := rand.New(rand.NewPCG(1, 2))
	for range 3000 {
		change := []string{"2026-03-29 00:00 +0100", "2026-10-25 00:00 +0200"}[rnd.IntN(2)]
		from := at(t, change).Add(-36 * time.Hour)
		c := course(every(1+rnd.IntN(12)), from.Add(time.Duration(rnd.IntN(24*60))*time.Minute), "")
		if rnd.IntN(3) > 0 {
			hhmm := map[string]bool{}
			for range 1 + rnd.IntN(5) {
				hhmm[fmt.Sprintf("%02d:%02d", rnd.IntN(24), 10*rnd.IntN(6))] = true
			}
			c.Schedule = times(slices.Sorted(maps.Keys(hhmm))...)
		}
		var doses []time.Time
		for range rnd.IntN(12) {
			doses = append(doses, from.Add(time.Duration(rnd.IntN(72*60))*time.Minute))
			if rnd.IntN(3) == 0 {
				doses = append(doses, doses[len(doses)-1].Add(time.Duration(rnd.IntN(40))*time.Minute))
			}
		}
		slices.SortFunc(doses, time.Time.Compare)
		near := func(i int) bool {
			return i > 0 && i < len(doses) && doses[i].Sub(doses[i-1]) < 30*time.Minute
		}
		var own, first []time.Time // first[i] is the first entry of the group of doses[i].
		for _, given := range doses {
			if len(own) == 0 || given.Sub(own[len(own)-1]) >= 30*time.Minute || closeTimes(c) {
				own = append(own, given)
			}
			first = append(first, own[len(own)-1])
		}
		all := Answered(c, madrid, doses)
		free := slices.Clone(own)
		for _, due := range slices.Sorted(maps.Keys(all)) {
			d := time.Unix(due, 0)
			before, _ := Previous(c, madrid, d)
			next, _ := Next(c, madrid, d)
			gap, share := d.Sub(before), 4
			if before.Before(c.StartAt) || all[before.Unix()] {
				share = 2
			}
			again := slices.IndexFunc(doses, func(given time.Time) bool {
				i := slices.IndexFunc(doses, given.Equal)
				ahead := d.Sub(given)
				return !given.Equal(first[i]) && 0 < ahead && ahead <= 30*time.Minute && 2*d.Sub(first[i]) < gap
			})
			if again >= 0 {
				// The first of the group answers this one or the time before.
				free = slices.DeleteFunc(free, first[again].Equal)
				continue
			}
			i := slices.IndexFunc(free, func(given time.Time) bool {
				ahead := d.Sub(given)
				return given.Before(next) && (ahead <= 30*time.Minute || time.Duration(share)*ahead < gap)
			})
			if len(Occurrences(c, madrid, d, d)) != 1 || i < 0 {
				t.Fatalf("%+v: %v answers %v", c, doses, d.In(madrid))
			}
			free = slices.Delete(free, i, i+1)
		}
		if i, ok := StandsAlone(c, madrid, doses); ok {
			alone := Answered(c, madrid, doses[i:])
			maps.DeleteFunc(alone, func(due int64, _ bool) bool { return due < doses[i].Unix() })
			after := maps.Clone(all)
			maps.DeleteFunc(after, func(due int64, _ bool) bool { return due < doses[i].Unix() })
			if !maps.Equal(alone, after) {
				t.Fatalf("%+v: %v answer %v from %v on, alone %v", c, doses, after, doses[i], alone)
			}
		}
		for i, given := range doses {
			due, ok := Next(c, madrid, given)
			if !ok || due.Sub(given) > 30*time.Minute || closeTimes(c) {
				continue
			}
			if before, _ := Previous(c, madrid, due); !all[due.Unix()] && 2*due.Sub(first[i]) < due.Sub(before) {
				t.Fatalf("%+v: %v leave %v open", c, doses, due.In(madrid))
			}
		}
		if i := rnd.IntN(len(doses) + 1); i < len(doses) && (closeTimes(c) || !near(i) && !near(i+1)) {
			for due := range Answered(c, madrid, slices.Delete(slices.Clone(doses), i, i+1)) {
				if !all[due] {
					t.Fatalf("%+v: with %v more, %v no longer answer %v", c, doses[i], doses, time.Unix(due, 0).In(madrid))
				}
			}
		}
	}
}

// closeTimes reports whether two of c's times of day lie an hour or less apart, over midnight too.
func closeTimes(c Course) bool {
	if c.Schedule.Kind == KindEvery {
		return c.Schedule.EveryHours == 1
	}
	for i, v := range c.Schedule.Times {
		for _, w := range c.Schedule.Times[i+1:] {
			a, _ := clockMinutes(v)
			b, _ := clockMinutes(w)
			if apart := (a - b + 24*60) % (24 * 60); min(apart, 24*60-apart) <= 60 {
				return true
			}
		}
	}
	return false
}

func TestInactiveAndNoneYieldNothing(t *testing.T) {
	ny := mustLoc(t, "America/New_York")
	start := at(t, "2026-01-01 00:00 -0500")
	inactive := course(times("08:00"), start, "")
	inactive.Active = false
	none := course(Schedule{Kind: KindNone}, start, "")
	invalid := course(every(0), start, "")
	badEnd := course(times("08:00"), start, "2026-1-5")
	for name, c := range map[string]Course{"inactive": inactive, "none": none, "invalid": invalid, "bad end_on": badEnd} {
		if got := Occurrences(c, ny, start, start.Add(10*24*time.Hour)); len(got) != 0 {
			t.Fatalf("%s: %v", name, got)
		}
		if _, ok := Next(c, ny, start); ok {
			t.Fatalf("%s: Next found one", name)
		}
	}
}

func TestLeapDayAndYearEnd(t *testing.T) {
	madrid := mustLoc(t, "Europe/Madrid")
	leap := course(times("09:00"), at(t, "2028-02-28 00:00 +0100"), "2028-02-29")
	wantLocal(t, madrid, Occurrences(leap, madrid, at(t, "2028-02-27 00:00 +0100"), at(t, "2028-03-05 00:00 +0100")),
		"2028-02-28 09:00 +0100", "2028-02-29 09:00 +0100")
	open := course(times("09:00"), at(t, "2028-02-28 00:00 +0100"), "")
	if n, ok := Next(open, madrid, at(t, "2028-02-29 09:00 +0100")); !ok || !n.Equal(at(t, "2028-03-01 09:00 +0100")) {
		t.Fatalf("Next after leap day = %v %v", n, ok)
	}
	auckland := mustLoc(t, "Pacific/Auckland")
	ye := course(times("00:15", "23:30"), at(t, "2026-12-31 00:00 +1300"), "2027-01-01")
	wantLocal(t, auckland, Occurrences(ye, auckland, at(t, "2026-12-30 00:00 +1300"), at(t, "2027-01-03 00:00 +1300")),
		"2026-12-31 00:15 +1300", "2026-12-31 23:30 +1300", "2027-01-01 00:15 +1300", "2027-01-01 23:30 +1300")
	if n, ok := Next(ye, auckland, at(t, "2026-12-31 23:30 +1300")); !ok || !n.Equal(at(t, "2027-01-01 00:15 +1300")) {
		t.Fatalf("Next over the year end = %v %v", n, ok)
	}
}

func TestNightEnd(t *testing.T) {
	for _, c := range []struct{ zone, t, want string }{
		{"Europe/Madrid", "2026-06-01 23:59 +0200", "2026-06-02 05:00 +0200"},
		{"Europe/Madrid", "2026-06-01 05:00 +0200", "2026-06-02 05:00 +0200"},
		{"Europe/Madrid", "2026-06-01 04:59 +0200", "2026-06-02 00:00 +0200"},
		{"Europe/Madrid", "2026-06-01 00:00 +0200", "2026-06-02 00:00 +0200"},
		{"Europe/Madrid", "2026-10-24 23:00 +0200", "2026-10-25 05:00 +0100"},
		{"Europe/Madrid", "2026-03-28 23:00 +0100", "2026-03-29 05:00 +0200"},
		{"UTC", "2026-12-31 23:59 +0000", "2027-01-01 05:00 +0000"},
	} {
		if got := NightEnd(mustLoc(t, c.zone), at(t, c.t)); !got.Equal(at(t, c.want)) {
			t.Errorf("%s %s: NightEnd = %s, want %s", c.zone, c.t, got, c.want)
		}
	}
}

func TestDayEnd(t *testing.T) {
	cases := []struct{ zone, t, want string }{
		{"Europe/Madrid", "2026-06-01 12:00 +0200", "2026-06-02 00:00 +0200"},
		{"Europe/Madrid", "2026-06-01 00:00 +0200", "2026-06-02 00:00 +0200"},
		{"America/New_York", "2026-03-08 12:00 -0400", "2026-03-09 00:00 -0400"},
		{"America/Havana", "2026-03-07 12:00 -0500", "2026-03-08 01:00 -0400"},
		{"America/Havana", "2026-03-07 23:59 -0500", "2026-03-08 01:00 -0400"},
		{"America/Havana", "2026-10-31 18:00 -0400", "2026-11-01 00:00 -0400"},
		{"America/Santiago", "2026-09-05 12:00 -0400", "2026-09-06 01:00 -0300"},
		{"America/Santiago", "2026-04-04 23:30 -0400", "2026-04-05 00:00 -0400"},
		{"America/Santiago", "2026-04-04 23:30 -0300", "2026-04-05 00:00 -0400"},
		{"Australia/Lord_Howe", "2026-10-03 23:00 +1030", "2026-10-04 00:00 +1030"},
		{"Pacific/Auckland", "2026-12-31 23:59 +1300", "2027-01-01 00:00 +1300"},
		{"America/New_York", "2026-12-31 23:59 -0500", "2027-01-01 00:00 -0500"},
		{"UTC", "2028-02-28 23:59 +0000", "2028-02-29 00:00 +0000"},
	}
	for _, c := range cases {
		t.Run(c.zone+" "+c.t, func(t *testing.T) {
			loc := mustLoc(t, c.zone)
			got := DayEnd(loc, at(t, c.t))
			if !got.Equal(at(t, c.want)) {
				t.Fatalf("DayEnd = %s, want %s", got.In(loc).Format(instantLayout), c.want)
			}
		})
	}
}

func TestValid(t *testing.T) {
	thirteen := make([]string, constants.MaxScheduleTimes+1)
	for i := range thirteen {
		thirteen[i] = time.Date(2026, 1, 1, i, 0, 0, 0, time.UTC).Format("15:04")
	}
	ok := []Schedule{
		{Kind: KindNone},
		times("08:00"),
		times("00:00", "23:30"),
		times("20:00", "08:00"),
		times("08:00", "08:30", "09:00"),
		times("00:15", "23:45"),
		times(thirteen[:constants.MaxScheduleTimes]...),
		every(constants.MinEveryHours),
		every(constants.MaxEveryHours),
	}
	for _, s := range ok {
		if err := Valid(s); err != nil {
			t.Fatalf("Valid(%+v) = %v", s, err)
		}
	}
	bad := []struct {
		s    Schedule
		want error
	}{
		{Schedule{}, ErrKind},
		{Schedule{Kind: "weekly"}, ErrKind},
		{times(), ErrTimes},
		{times(thirteen...), ErrTimes},
		{times("08:00", "08:00"), ErrTimes},
		{times("08:00", "20:00", "08:29"), ErrTimes},
		{times("23:50", "00:10"), ErrTimes},
		{times("00:00", "12:00", "23:31"), ErrTimes},
		{times("24:00"), ErrTimes},
		{times("7:5"), ErrTimes},
		{times("7:05"), ErrTimes},
		{times("07:60"), ErrTimes},
		{times("07-05"), ErrTimes},
		{times("07:05 "), ErrTimes},
		{times("０7:05"), ErrTimes},
		{times(""), ErrTimes},
		{every(constants.MinEveryHours - 1), ErrHours},
		{every(constants.MaxEveryHours + 1), ErrHours},
		{every(-6), ErrHours},
		{Schedule{Kind: KindTimes, Times: []string{"08:00"}, EveryHours: 6}, ErrHours},
		{Schedule{Kind: KindEvery, Times: []string{"08:00"}, EveryHours: 6}, ErrTimes},
		{Schedule{Kind: KindNone, Times: []string{"08:00"}}, ErrTimes},
		{Schedule{Kind: KindNone, EveryHours: 6}, ErrHours},
	}
	for _, b := range bad {
		err := Valid(b.s)
		if !errors.Is(err, b.want) {
			t.Fatalf("Valid(%+v) = %v, want %v", b.s, err, b.want)
		}
		for _, v := range b.s.Times {
			if v != "" && strings.Contains(err.Error(), v) {
				t.Fatalf("error %q echoes the value %q", err, v)
			}
		}
	}
}

func TestOccurrencesAreBounded(t *testing.T) {
	utc := time.UTC
	start := at(t, "2026-01-01 00:00 +0000")
	for name, c := range map[string]Course{
		"every": course(every(constants.MinEveryHours), start, ""),
		"times": course(times("00:00", "00:01", "00:02", "00:03", "00:04", "00:05", "00:06", "00:07", "00:08", "00:09", "00:10", "00:11"), start, ""),
	} {
		got := Occurrences(c, utc, start, start.AddDate(50, 0, 0))
		if len(got) != constants.MaxScheduleOccurrences {
			t.Fatalf("%s: %d occurrences, want the cap %d", name, len(got), constants.MaxScheduleOccurrences)
		}
		if !got[0].Equal(start) {
			t.Fatalf("%s: the capped list does not start at from", name)
		}
	}
}

// Properties over seeded random courses: ascending without duplicates, inside every bound, deterministic, agreeing with Next.
func TestOccurrenceProperties(t *testing.T) {
	zones := []string{"America/New_York", "Europe/Madrid", "Pacific/Auckland", "Australia/Lord_Howe", "America/Havana", "America/Santiago", "UTC"}
	r := rand.New(rand.NewPCG(6, 5))
	base := at(t, "2026-01-01 00:00 +0000")
	for i := range 400 {
		loc := mustLoc(t, zones[i%len(zones)])
		var s Schedule
		if r.IntN(2) == 0 {
			s = every(constants.MinEveryHours + r.IntN(constants.MaxEveryHours))
		} else {
			seen := map[string]bool{}
			for range 1 + r.IntN(constants.MaxScheduleTimes) {
				v := time.Date(2026, 1, 1, r.IntN(24), r.IntN(4)*15, 0, 0, time.UTC).Format("15:04")
				if !seen[v] {
					seen[v] = true
					s.Times = append(s.Times, v)
				}
			}
			s.Kind = KindTimes
		}
		start := base.Add(time.Duration(r.IntN(365*24*60)) * time.Minute)
		endOn := ""
		var endBound time.Time
		if r.IntN(2) == 0 {
			endDay := start.In(loc).AddDate(0, 0, r.IntN(20)-2)
			endOn = endDay.Format("2006-01-02")
			endBound = DayEnd(loc, endDay)
		}
		c := course(s, start, endOn)
		from := start.Add(time.Duration(r.IntN(96)-48) * time.Hour)
		to := from.Add(time.Duration(r.IntN(30*24)) * time.Hour)
		got := Occurrences(c, loc, from, to)
		if again := Occurrences(c, loc, from, to); !reflect.DeepEqual(got, again) {
			t.Fatalf("case %d: not deterministic", i)
		}
		for j, v := range got {
			if v.Before(from) || v.After(to) || v.Before(start) || (endOn != "" && !v.Before(endBound)) {
				t.Fatalf("case %d: %v outside its window", i, v)
			}
			if j > 0 && !v.After(got[j-1]) {
				t.Fatalf("case %d: not strictly increasing at %d", i, j)
			}
			if s.Kind == KindEvery && v.Sub(start)%(time.Duration(s.EveryHours)*time.Hour) != 0 {
				t.Fatalf("case %d: %v off the grid", i, v)
			}
			if s.Kind == KindTimes {
				if lv := v.In(loc); !hasClockAtOrJustAfter(s.Times, lv) {
					t.Fatalf("case %d: %s matches no time", i, lv.Format(instantLayout))
				}
			}
		}
		prev := from.Add(-time.Nanosecond)
		for j := 0; ; j++ {
			n, ok := Next(c, loc, prev)
			if !ok || n.After(to) {
				if j != len(got) {
					t.Fatalf("case %d: Next walked %d, Occurrences %d", i, j, len(got))
				}
				break
			}
			if j >= len(got) || !n.Equal(got[j]) {
				t.Fatalf("case %d: Next step %d = %v, Occurrences disagree", i, j, n)
			}
			prev = n
		}
	}
}

// A resolved time is the wall time itself, or the end of the gap that swallowed it (a gap is at most an hour).
func hasClockAtOrJustAfter(hhmm []string, lv time.Time) bool {
	got := lv.Hour()*60 + lv.Minute()
	for _, v := range hhmm {
		want := int(v[0]-'0')*600 + int(v[1]-'0')*60 + int(v[3]-'0')*10 + int(v[4]-'0')
		if d := (got - want + 1440) % 1440; d <= 60 {
			return true
		}
	}
	return false
}

// A grid anchored centuries before from must not overflow time.Duration (it saturates at about 292 years).
func TestEveryFarFromStart(t *testing.T) {
	utc := time.UTC
	now := at(t, "2026-11-23 10:17 +0000")
	cases := []struct {
		name  string
		start time.Time
		hours int
	}{
		{"year 1, every 6", time.Date(1, 1, 1, 0, 0, 0, 0, utc), 6},
		{"year 1700, every 6", at(t, "1700-03-01 08:00 +0000"), 6},
		{"year 1700, every 1", at(t, "1700-03-01 08:00 +0000"), constants.MinEveryHours},
		{"year 1700, every 168", at(t, "1700-03-01 08:00 +0000"), constants.MaxEveryHours},
		{"year 1, every 168", time.Date(1, 1, 1, 0, 0, 0, 0, utc), constants.MaxEveryHours},
		{"292 years before, every 1", now.AddDate(-292, 0, 0).Add(-37 * time.Minute), constants.MinEveryHours},
		{"293 years before, every 7", now.AddDate(-293, 0, 0).Add(13 * time.Minute), 7},
		{"900 years before, every 168", now.AddDate(-900, 0, 0), constants.MaxEveryHours},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			cr := course(every(c.hours), c.start, "")
			step := time.Duration(c.hours) * time.Hour
			onGrid := func(v time.Time) bool { return (v.Unix()-c.start.Unix())%int64(step/time.Second) == 0 }
			n, ok := Next(cr, utc, now)
			if !ok || !n.After(now) || n.Sub(now) > step || !onGrid(n) {
				t.Fatalf("Next = %v %v, want the grid instant within %v after %v", n, ok, step, now)
			}
			from, to := now.Add(-30*time.Minute), now.Add(2*step)
			got := Occurrences(cr, utc, from, to)
			if len(got) < 2 || len(got) > 3 {
				t.Fatalf("%d occurrences in a window of two steps and a half hour: %v", len(got), got)
			}
			for i, v := range got {
				if v.Before(from) || v.After(to) || v.Before(c.start) || !onGrid(v) || (i > 0 && v.Sub(got[i-1]) != step) {
					t.Fatalf("occurrence %d = %v outside [%v, %v] or off the grid", i, v, from, to)
				}
			}
			{
				after := now.AddDate(500, 0, 0)
				n, ok := Next(cr, utc, after)
				if !ok || !n.After(after) || n.Sub(after) > step || !onGrid(n) {
					t.Fatalf("Next 500 years ahead = %v %v", n, ok)
				}
			}
		})
	}
}

func TestEveryStartAfterFrom(t *testing.T) {
	utc := time.UTC
	now := at(t, "2026-11-23 10:00 +0000")
	for _, h := range []int{constants.MinEveryHours, constants.MaxEveryHours} {
		start := now.AddDate(300, 0, 0)
		cr := course(every(h), start, "")
		if got := Occurrences(cr, utc, now, now.AddDate(1, 0, 0)); len(got) != 0 {
			t.Fatalf("every %d: occurrences before the start: %v", h, got)
		}
		if n, ok := Next(cr, utc, now); !ok || !n.Equal(start) {
			t.Fatalf("every %d: Next = %v %v, want the start", h, n, ok)
		}
		got := Occurrences(cr, utc, now, start.Add(time.Duration(h)*time.Hour))
		if len(got) != 2 || !got[0].Equal(start) {
			t.Fatalf("every %d: %v", h, got)
		}
	}
}

// Samoa skipped 30 Dec 2011, so that day's times fire at 31 Dec 00:00, which is in from's day, not the day walked from.
func TestTimesFromDayBeforeResolvesIntoFromsDay(t *testing.T) {
	apia := mustLoc(t, "Pacific/Apia")
	c := course(times("12:00"), at(t, "2011-12-28 00:00 -1000"), "")
	wantLocal(t, apia, Occurrences(c, apia, at(t, "2011-12-31 00:00 +1400"), at(t, "2011-12-31 23:59 +1400")),
		"2011-12-31 00:00 +1400", "2011-12-31 12:00 +1400")
	if n, ok := Next(c, apia, at(t, "2011-12-29 12:00 -1000")); !ok || !n.Equal(at(t, "2011-12-31 00:00 +1400")) {
		t.Fatalf("Next over the skipped day = %v %v", n, ok)
	}
}
