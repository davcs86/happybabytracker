package store

import (
	"context"
	"database/sql"
	"slices"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/schedule"
)

const medicationDoseColumns = entryColumns + `, medication_id, given_at, amount`

func scanMedicationDose(row rowScanner) (model.MedicationDose, error) {
	var (
		v      model.MedicationDose
		given  int64
		amount sql.NullString
	)
	e, err := scanEntry(row, &v.MedicationID, &given, &amount)
	if err != nil {
		return model.MedicationDose{}, err
	}
	v.Entry, v.GivenAt, v.Amount = e, unixTime(given), nullableString(amount)
	return v, nil
}

// answers is what a course's latest doses, ascending, say about its due times: nothing about those before from, which is
// zero when no dose is left out.
type answers struct {
	doses []time.Time
	due   map[int64]bool
	from  time.Time
}

func courseAnswers(ctx context.Context, q querier, v model.Medication, loc *time.Location) (answers, error) {
	doses, err := latestDoses(ctx, q, v.ID, constants.AnsweringDoses)
	if err != nil {
		return answers{}, err
	}
	var from time.Time
	if len(doses) == constants.AnsweringDoses {
		if i, ok := schedule.StandsAlone(running(v), loc, doses); ok {
			doses, from = doses[i:], doses[i]
		} else if doses, err = latestDoses(ctx, q, v.ID, constants.MaxMedicationDosesPerKid); err != nil {
			return answers{}, err
		}
	}
	return answers{doses: doses, due: schedule.Answered(running(v), loc, doses), from: from}, nil
}

// latestDoses are when the course's last doses were given, ascending, at most limit of them.
func latestDoses(ctx context.Context, q querier, medicationID string, limit int) ([]time.Time, error) {
	var doses []time.Time
	err := eachRow(ctx, q, `SELECT given_at FROM medication_doses WHERE medication_id = ? ORDER BY given_at DESC LIMIT ?`,
		[]any{medicationID, limit}, func(row rowScanner) error {
			var given int64
			err := row.Scan(&given)
			doses = append(doses, unixTime(given))
			return err
		})
	slices.Reverse(doses)
	return doses, err
}

// running is v's course as if it were not paused.
func running(v model.Medication) schedule.Course {
	c := timingOf(v).course()
	c.Active = true
	return c
}

// settle sets the rows that a list or a push reads to done when a dose answers them, and to expired when a dose for another
// time came since. It never opens a done row: a dose may have answered it when the course had other times.
func (a answers) settle(ctx context.Context, tx *sql.Tx, medicationID string, now time.Time) error {
	return updateRows(ctx, tx, medicationID, `state <> 'cancelled' AND due_at >= MIN(?, COALESCE(
		(SELECT MAX(p.due_at) FROM reminders p WHERE p.medication_id = reminders.medication_id AND p.due_at <= ?), 0))`,
		[]any{now.Add(-constants.ReminderExpiry).Unix(), now.Unix()}, func(due time.Time, state string) string {
			switch {
			case a.due[due.Unix()]:
				return "done"
			case state == "done":
			case len(a.doses) > 0 && !due.After(a.doses[len(a.doses)-1]):
				return "expired"
			case !now.After(due.Add(constants.ReminderExpiry)):
				return "pending"
			}
			return state
		})
}

// updateRows gives each of the course's reminder rows that where selects the state that to returns for it.
func updateRows(ctx context.Context, tx *sql.Tx, medicationID, where string, args []any, to func(due time.Time, state string) string) error {
	changed := map[string]string{}
	if err := eachRow(ctx, tx, `SELECT id, due_at, state FROM reminders WHERE medication_id = ? AND `+where,
		append([]any{medicationID}, args...), func(row rowScanner) error {
			var (
				id, state string
				due       int64
			)
			if err := row.Scan(&id, &due, &state); err != nil {
				return err
			}
			if s := to(unixTime(due), state); s != state {
				changed[id] = s
			}
			return nil
		}); err != nil {
		return err
	}
	for id, state := range changed {
		if _, err := tx.ExecContext(ctx, `UPDATE reminders SET state = ? WHERE id = ?`, state, id); err != nil {
			return err
		}
	}
	return nil
}

// takeDose runs write, which adds, moves or deletes a dose given at givenAt. The due times that no dose answers any more are
// due again; for other times that the course had, those are the ones without another dose between them and givenAt.
func takeDose(ctx context.Context, tx *sql.Tx, medicationID string, givenAt, now time.Time, write func() error) error {
	v, loc, ok, err := scheduledCourse(ctx, tx, medicationID)
	if err != nil {
		return err
	}
	if !ok {
		return write()
	}
	was, err := courseAnswers(ctx, tx, v, loc)
	if err != nil {
		return err
	}
	if err := write(); err != nil {
		return err
	}
	is, err := courseAnswers(ctx, tx, v, loc)
	if err != nil {
		return err
	}
	opened := false
	if err := updateRows(ctx, tx, v.ID, `state = 'done' AND due_at >= ?`, []any{is.from.Unix()}, func(due time.Time, state string) string {
		from, to := due, givenAt
		if to.Before(from) {
			from, to = to, from
		}
		nearer := slices.ContainsFunc(is.doses, func(other time.Time) bool { return !other.Before(from) && !other.After(to) })
		if is.due[due.Unix()] || nearer && !was.due[due.Unix()] || len(schedule.Occurrences(running(v), loc, due, due)) == 0 {
			return state
		}
		opened = true
		return "expired"
	}); err != nil {
		return err
	}
	if !opened {
		return materialiseCourse(ctx, tx, v.ID, loc, now)
	}
	// While a time ahead was answered, the one after it was made: only the first open occurrence may lie ahead.
	return rematerialise(ctx, tx, v.KidID, v.ID, loc, now)
}

// scheduledCourse is a dose's course with its kid's zone; false for a course without a schedule, which has no reminders.
func scheduledCourse(ctx context.Context, tx *sql.Tx, medicationID string) (model.Medication, *time.Location, bool, error) {
	v, err := scanMedication(tx.QueryRowContext(ctx, `SELECT `+medicationColumns+` FROM medications WHERE id = ?`, medicationID))
	if err != nil || v.Kind == schedule.KindNone {
		return v, nil, false, err
	}
	loc, err := kidZone(ctx, tx, v.KidID)
	return v, loc, err == nil, err
}

// CreateDose needs an active grant for actorID (else ErrNotFound); ErrInvalidMedication for a course that is not the
// kid's, ErrConflict at MaxMedicationDosesPerKid. The caller validates the rest.
func (s *Store) CreateDose(ctx context.Context, kidID, actorID string, v model.MedicationDose, now time.Time) (model.MedicationDose, error) {
	v.ID, v.KidID, v.CreatedBy, v.UpdatedBy = model.NewID(), kidID, actorID, actorID
	v.CreatedAt, v.UpdatedAt = unixTime(now.Unix()), unixTime(now.Unix())
	v.GivenAt = unixTime(v.GivenAt.Unix())
	again, err := s.addOnce(ctx, "medication_doses", kidID, actorID, func(tx *sql.Tx) (string, error) {
		var found bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM medications WHERE id = ? AND kid_id = ?)`, v.MedicationID, kidID).Scan(&found); err != nil {
			return "", err
		}
		if !found {
			return "", ErrInvalidMedication
		}
		var n int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM medication_doses WHERE kid_id = ?`, kidID).Scan(&n); err != nil {
			return "", err
		}
		if n >= constants.MaxMedicationDosesPerKid {
			return "", ErrConflict
		}
		return v.ID, takeDose(ctx, tx, v.MedicationID, v.GivenAt, now, func() error {
			_, err := tx.ExecContext(ctx, `INSERT INTO medication_doses(`+medicationDoseColumns+`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				v.ID, kidID, v.Note, actorID, actorID, v.CreatedAt.Unix(), v.UpdatedAt.Unix(), v.MedicationID, v.GivenAt.Unix(), v.Amount)
			return err
		})
	})
	if err != nil {
		return model.MedicationDose{}, err
	}
	if again != "" {
		return s.Dose(ctx, kidID, again)
	}
	return v, nil
}

// Dose is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) Dose(ctx context.Context, kidID, id string) (model.MedicationDose, error) {
	return scanMedicationDose(s.r.QueryRowContext(ctx, `SELECT `+medicationDoseColumns+` FROM medication_doses WHERE kid_id = ? AND id = ?`, kidID, id))
}

// ListDoses returns the kid's doses within q, newest first by (given_at, id), of one course when medicationID is not
// empty; never nil.
func (s *Store) ListDoses(ctx context.Context, kidID, medicationID string, q ListQuery) ([]model.MedicationDose, error) {
	tail, args := pageTail("given_at", kidID, q)
	query := `SELECT ` + medicationDoseColumns + ` FROM medication_doses` + tail
	if medicationID != "" {
		query = `SELECT ` + medicationDoseColumns + ` FROM (SELECT * FROM medication_doses WHERE medication_id = ?)` + tail
		args = append([]any{medicationID}, args...)
	}
	rows, err := s.r.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.MedicationDose{}
	for rows.Next() {
		v, err := scanMedicationDose(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

// UpdateDose replaces the editable fields of v.ID (never its course), which must belong to kidID; actorID needs an
// active grant. A new given_at opens the reminder the old time marked, and marks its own done.
func (s *Store) UpdateDose(ctx context.Context, kidID, actorID string, v model.MedicationDose, now time.Time) error {
	v.GivenAt = unixTime(v.GivenAt.Unix())
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		stored, err := scanMedicationDose(tx.QueryRowContext(ctx, `SELECT `+medicationDoseColumns+` FROM medication_doses WHERE kid_id = ? AND id = ?`, kidID, v.ID))
		if err != nil {
			return err
		}
		write := func() error {
			return oneRow(tx.ExecContext(ctx, `UPDATE medication_doses SET given_at = ?, amount = ?, note = ?, updated_by = ?, updated_at = ? WHERE kid_id = ? AND id = ?`,
				v.GivenAt.Unix(), v.Amount, v.Note, actorID, now.Unix(), kidID, v.ID))
		}
		if v.GivenAt.Equal(stored.GivenAt) {
			return write()
		}
		return takeDose(ctx, tx, stored.MedicationID, stored.GivenAt, now, write)
	})
}

// DeleteDose opens the reminder the dose marked again; ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) DeleteDose(ctx context.Context, kidID, actorID, id string, now time.Time) error {
	return s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		stored, err := scanMedicationDose(tx.QueryRowContext(ctx, `SELECT `+medicationDoseColumns+` FROM medication_doses WHERE kid_id = ? AND id = ?`, kidID, id))
		if err != nil {
			return err
		}
		return takeDose(ctx, tx, stored.MedicationID, stored.GivenAt, now, func() error {
			return oneRow(tx.ExecContext(ctx, `DELETE FROM medication_doses WHERE kid_id = ? AND id = ?`, kidID, id))
		})
	})
}
