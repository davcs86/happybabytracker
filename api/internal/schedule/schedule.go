// Package schedule lists a medication course's occurrences in the kid's zone; it is pure and never builds local
// midnight with time.Date: a wall time in a gap fires at the gap's end, one in an overlap at the earlier instant.
package schedule

import (
	"errors"
	"slices"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
)

type Kind string

const (
	KindNone  Kind = "none"
	KindTimes Kind = "times"
	KindEvery Kind = "every"
)

// Each error names the part that is wrong and never echoes the value.
var (
	ErrKind  = errors.New("schedule: kind")
	ErrTimes = errors.New("schedule: times")
	ErrHours = errors.New("schedule: hours")
)

type Schedule struct {
	Kind       Kind
	Times      []string
	EveryHours int
}

type Course struct {
	Schedule Schedule
	StartAt  time.Time
	EndOn    string
	Active   bool
}

const dateLayout = "2006-01-02"

// UTC offsets span -12h to +14h, so every instant showing a wall time lies within this of it read as UTC.
const offsetReach = 15 * time.Hour

// Bounds the zone walk over 2 × offsetReach; real zones change at most twice in that span.
const maxZonesInReach = 8

// Valid is what a save asks for. A stored course may have times closer than MinTimesApart, and keeps them until then.
func Valid(s Schedule) error {
	if err := usable(s); err != nil {
		return err
	}
	if s.Kind == KindTimes && closest(s) < constants.MinTimesApart {
		return ErrTimes
	}
	return nil
}

// usable is nil for a schedule with occurrences to list.
func usable(s Schedule) error {
	switch s.Kind {
	case KindNone:
		if len(s.Times) != 0 {
			return ErrTimes
		}
		if s.EveryHours != 0 {
			return ErrHours
		}
	case KindTimes:
		if s.EveryHours != 0 {
			return ErrHours
		}
		if len(s.Times) == 0 || len(s.Times) > constants.MaxScheduleTimes {
			return ErrTimes
		}
		seen := make(map[int]bool, len(s.Times))
		for _, v := range s.Times {
			m, ok := clockMinutes(v)
			if !ok || seen[m] {
				return ErrTimes
			}
			seen[m] = true
		}
	case KindEvery:
		if len(s.Times) != 0 {
			return ErrTimes
		}
		if s.EveryHours < constants.MinEveryHours || s.EveryHours > constants.MaxEveryHours {
			return ErrHours
		}
	default:
		return ErrKind
	}
	return nil
}

// clockMinutes reads strict "HH:MM" (two ASCII digits each, 00-23 and 00-59); time.Parse accepts "7:05".
func clockMinutes(v string) (int, bool) {
	if len(v) != 5 || v[2] != ':' {
		return 0, false
	}
	for _, i := range []int{0, 1, 3, 4} {
		if v[i] < '0' || v[i] > '9' {
			return 0, false
		}
	}
	h := int(v[0]-'0')*10 + int(v[1]-'0')
	m := int(v[3]-'0')*10 + int(v[4]-'0')
	if h > 23 || m > 59 {
		return 0, false
	}
	return h*60 + m, true
}

// Occurrences lists the course's occurrences with from ≤ t ≤ to, ascending, at most MaxScheduleOccurrences.
func Occurrences(c Course, loc *time.Location, from, to time.Time) []time.Time {
	var out []time.Time
	if to.Before(from) {
		return nil
	}
	walk(c, loc, from, func(t time.Time) bool {
		if t.After(to) {
			return false
		}
		if t.Before(from) || t.Before(c.StartAt) {
			return true
		}
		out = append(out, t)
		return len(out) < constants.MaxScheduleOccurrences
	})
	return out
}

// Next is the course's first occurrence strictly after after.
func Next(c Course, loc *time.Location, after time.Time) (time.Time, bool) {
	var next time.Time
	found := false
	walk(c, loc, after.Add(time.Nanosecond), func(t time.Time) bool {
		next, found = t, true
		return false
	})
	return next, found
}

// Previous is the schedule's last due time strictly before t, one from before the course began included, for t from
// StartAt on: at most MaxEveryHours back, as no two in a row lie further apart.
func Previous(c Course, loc *time.Location, t time.Time) (time.Time, bool) {
	// Back by whole steps: StartAt is the grid of "every N hours".
	c.StartAt = c.StartAt.Add(-time.Duration(max(1, c.Schedule.EveryHours)) * constants.MaxEveryHours * time.Hour)
	earlier := Occurrences(c, loc, t.Add(-constants.MaxEveryHours*time.Hour), t.Add(-time.Nanosecond))
	if len(earlier) == 0 {
		return time.Time{}, false
	}
	return earlier[len(earlier)-1], true
}

// Answered is the set of the course's due times, in unix seconds, that the doses given at these times, ascending, answer:
// each dose at most one, the due time after it when it is early for that, else the one before. The same dose logged again,
// less than SameDoseWithin after the first of its group, answers only a due time that it is within the lead of.
func Answered(c Course, loc *time.Location, doses []time.Time) map[int64]bool {
	answered := map[int64]bool{}
	apart := closest(c.Schedule) > constants.CloseDueTimes
	var first time.Time
	for i, given := range doses {
		again := apart && i > 0 && given.Sub(first) < constants.SameDoseWithin
		if !again {
			first = given
		}
		before, own, due, ok := around(c, loc, given)
		if again {
			// The one dose may have been for either time, and asking again for one that was given is the worse mistake.
			if ok && due.Sub(given) <= constants.DoseDoneLead && 2*due.Sub(first) < due.Sub(before) {
				answered[due.Unix()] = true
			}
			continue
		}
		if !ok || !early(given, before, due, own && !answered[before.Unix()]) {
			if own {
				answered[before.Unix()] = true
			}
			continue
		}
		// Due times closer together than the lead: a further dose answers the next one that it is within the lead of.
		for ok && answered[due.Unix()] {
			due, ok = Next(c, loc, due)
			ok = ok && due.Sub(given) <= constants.DoseDoneLead
		}
		if ok {
			answered[due.Unix()] = true
		}
	}
	return answered
}

// around is the schedule's last due time up to given and whether it is the course's own, and the course's next one, if any.
func around(c Course, loc *time.Location, given time.Time) (before time.Time, own bool, due time.Time, ok bool) {
	due, ok = Next(c, loc, given)
	until := due
	if !ok {
		until = given.Add(time.Nanosecond)
	}
	before, own = Previous(c, loc, until)
	return before, own && !before.Before(c.StartAt), due, ok
}

// StandsAlone is the index of the first of the doses, ascending, but not of the first of all, that answers the same due time
// whatever was given before it: Answered needs none of those for the due times after it. False when there is none.
func StandsAlone(c Course, loc *time.Location, doses []time.Time) (int, bool) {
	for i := 1; i < len(doses); i++ {
		given, last := doses[i], doses[i-1]
		before, own, due, ok := around(c, loc, given)
		if !last.After(before) && given.Sub(last) >= max(constants.SameDoseWithin, constants.DoseDoneLead) &&
			(!ok || !own || early(given, before, due, true) == early(given, before, due, false)) {
			return i, true
		}
	}
	return 0, false
}

// closest is the shortest time between two of s's due times on the clock, over midnight too.
func closest(s Schedule) time.Duration {
	if s.Kind == KindEvery {
		return time.Duration(s.EveryHours) * time.Hour
	}
	const day = 24 * 60
	clocks := make([]int, len(s.Times))
	for i, v := range s.Times {
		clocks[i], _ = clockMinutes(v)
	}
	slices.Sort(clocks)
	least := day
	for i, cm := range clocks[min(1, len(clocks)):] {
		least = min(least, cm-clocks[i])
	}
	if len(clocks) > 1 {
		least = min(least, clocks[0]+day-clocks[len(clocks)-1])
	}
	return time.Duration(least) * time.Minute
}

// early reports whether a dose given between before and due is for due; open says that before is the course's own and has
// no dose yet.
func early(given, before, due time.Time, open bool) bool {
	ahead, gap := due.Sub(given), due.Sub(before)
	switch {
	case ahead <= constants.DoseDoneLead:
		return !open || 2*ahead <= gap
	case open:
		return constants.EarlyDoseShare*ahead < gap
	}
	return 2*ahead < gap
}

// DayEnd is the first valid instant of the kid-local day after t's.
func DayEnd(loc *time.Location, t time.Time) time.Time {
	y, m, d := t.In(loc).Date()
	return resolve(loc, time.Date(y, m, d+1, 0, 0, 0, 0, time.UTC))
}

// NightEnd is where the night to come ends: NightEndsHour of the kid-local day after t's. Before that hour the night is
// still the last one, and it is DayEnd.
func NightEnd(loc *time.Location, t time.Time) time.Time {
	local := t.In(loc)
	if local.Hour() < constants.NightEndsHour {
		return DayEnd(loc, t)
	}
	y, m, d := local.Date()
	return resolve(loc, time.Date(y, m, d+1, constants.NightEndsHour, 0, 0, 0, time.UTC))
}

// walk yields, ascending and without repeats, each occurrence ≥ from until yield returns false.
func walk(c Course, loc *time.Location, from time.Time, yield func(time.Time) bool) {
	if !c.Active || usable(c.Schedule) != nil {
		return
	}
	end, ok := endBound(c, loc)
	if !ok {
		return
	}
	if from.Before(c.StartAt) {
		from = c.StartAt
	}
	switch c.Schedule.Kind {
	case KindEvery:
		// Unix seconds, not time.Duration: a Duration saturates at about 292 years.
		base, ns := c.StartAt.Unix(), int64(c.StartAt.Nanosecond())
		step := int64(c.Schedule.EveryHours) * 3600
		k := (from.Unix() - base) / step
		prev := c.StartAt.Add(-time.Nanosecond)
		for i := 0; i < constants.MaxScheduleOccurrences+2; i++ {
			t := time.Unix(base+k*step, ns).UTC()
			k++
			if !t.After(prev) || t.Before(c.StartAt) {
				return
			}
			prev = t
			if t.Before(from) {
				continue
			}
			if (!end.IsZero() && !t.Before(end)) || !yield(t) {
				return
			}
		}
	case KindTimes:
		clocks := make([]int, len(c.Schedule.Times))
		for i, v := range c.Schedule.Times {
			clocks[i], _ = clockMinutes(v)
		}
		slices.Sort(clocks)
		// The day before from's: a time late in it can resolve into from's day.
		y, m, d := from.In(loc).Date()
		day := time.Date(y, m, d-1, 0, 0, 0, 0, time.UTC)
		var last time.Time
		for i := 0; i < constants.MaxScheduleOccurrences+2; i++ {
			for _, cm := range clocks {
				t := resolve(loc, day.Add(time.Duration(cm)*time.Minute))
				if !t.After(last) || t.Before(from) {
					continue
				}
				if (!end.IsZero() && !t.Before(end)) || !yield(t) {
					return
				}
				last = t
			}
			day = day.AddDate(0, 0, 1)
		}
	}
}

// endBound is the start of the kid-local day after EndOn (zero when open-ended); false for a malformed EndOn.
func endBound(c Course, loc *time.Location) (time.Time, bool) {
	if c.EndOn == "" {
		return time.Time{}, true
	}
	d, err := time.Parse(dateLayout, c.EndOn)
	if err != nil || d.Format(dateLayout) != c.EndOn {
		return time.Time{}, false
	}
	return resolve(loc, d.AddDate(0, 0, 1)), true
}

type zone struct {
	start, end time.Time
	offset     time.Duration
}

// resolve turns a wall time (its fields read in UTC) into the instant it names in loc: the earlier of two
// in an overlap, the gap's end in a gap.
func resolve(loc *time.Location, wall time.Time) time.Time {
	zones := zonesAround(loc, wall)
	var best time.Time
	for _, z := range zones {
		t := wall.Add(-z.offset)
		if inZone(z, t) && (best.IsZero() || t.Before(best)) {
			best = t
		}
	}
	if !best.IsZero() {
		return best
	}
	for i := 1; i < len(zones); i++ {
		at := zones[i].start
		if !at.Add(zones[i-1].offset).After(wall) && at.Add(zones[i].offset).After(wall) {
			return at.UTC()
		}
	}
	return wall.Add(-zones[0].offset)
}

func inZone(z zone, t time.Time) bool {
	return (z.start.IsZero() || !t.Before(z.start)) && (z.end.IsZero() || t.Before(z.end))
}

// zonesAround lists, in order, every zone loc is in at some instant within offsetReach of wall.
func zonesAround(loc *time.Location, wall time.Time) []zone {
	limit := wall.Add(offsetReach)
	t := wall.Add(-offsetReach).In(loc)
	var zones []zone
	for range maxZonesInReach {
		_, off := t.Zone()
		start, end := t.ZoneBounds()
		zones = append(zones, zone{start: start, end: end, offset: time.Duration(off) * time.Second})
		if end.IsZero() || end.After(limit) {
			break
		}
		t = end.In(loc)
	}
	return zones
}
