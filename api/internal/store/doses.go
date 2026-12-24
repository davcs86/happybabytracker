package store

import (
	"context"
	"database/sql"
	"errors"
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

// occurrenceOf finds the materialised occurrence a dose given at givenAt belongs to: the latest one due at most
// DoseDoneLead after it, before the following one. A done row the current timing does not produce is passed over.
// With onlyDone the other rows are passed over too: an open one after the row a dose marked was not there yet.
func occurrenceOf(ctx context.Context, tx *sql.Tx, v model.Medication, loc *time.Location, givenAt time.Time, onlyDone bool) (r model.Reminder, found bool, err error) {
	current := timingOf(v).course()
	current.Active = true
	var due int64
	for bound := givenAt.Add(constants.DoseDoneLead).Unix(); ; bound = due - 1 {
		err := tx.QueryRowContext(ctx, `SELECT id, due_at, state FROM reminders WHERE medication_id = ? AND due_at <= ? AND (state = 'done' OR NOT ?)
			ORDER BY due_at DESC LIMIT 1`, v.ID, bound, onlyDone).Scan(&r.ID, &due, &r.State)
		if errors.Is(err, sql.ErrNoRows) {
			return model.Reminder{}, false, nil
		} else if err != nil {
			return model.Reminder{}, false, err
		}
		r.DueAt = unixTime(due)
		if r.State != "done" || len(schedule.Occurrences(current, loc, r.DueAt, r.DueAt)) == 1 {
			break
		}
	}
	following, ok := schedule.Next(timingOf(v).course(), loc, r.DueAt)
	return r, !ok || givenAt.Before(following), nil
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

// markDone marks at most one pending or expired reminder done and never deletes a row; it must not be replaced by
// rematerialise, which would drop undelivered rows.
func markDone(ctx context.Context, tx *sql.Tx, medicationID string, givenAt, now time.Time) error {
	v, loc, ok, err := scheduledCourse(ctx, tx, medicationID)
	if err != nil || !ok {
		return err
	}
	r, found, err := occurrenceOf(ctx, tx, v, loc, givenAt, false)
	if err != nil || !found || r.State != "pending" && r.State != "expired" {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE reminders SET state = 'done' WHERE id = ?`, r.ID); err != nil {
		return err
	}
	return materialiseCourse(ctx, tx, medicationID, loc, now)
}

// accounted reports whether a dose other than doseID is left for r. Done occurrences at most DoseDoneLead apart share the
// doses that are early for both, so those that lead up to r take theirs first, each dose the earliest one left to it.
func accounted(ctx context.Context, tx *sql.Tx, v model.Medication, loc *time.Location, r model.Reminder, doseID string) (bool, error) {
	run := []time.Time{r.DueAt}
	for {
		before, found, err := occurrenceOf(ctx, tx, v, loc, run[0].Add(-constants.DoseDoneLead-time.Second), true)
		if err != nil {
			return false, err
		}
		if !found || run[0].Sub(before.DueAt) > constants.DoseDoneLead {
			break
		}
		run = slices.Insert(run, 0, before.DueAt)
	}
	query := `SELECT given_at FROM medication_doses WHERE medication_id = ? AND id <> ? AND given_at >= ?`
	args := []any{v.ID, doseID, run[0].Add(-constants.DoseDoneLead).Unix()}
	if following, ok := schedule.Next(timingOf(v).course(), loc, r.DueAt); ok {
		query, args = query+` AND given_at < ?`, append(args, following.Unix())
	}
	var doses []time.Time
	if err := eachRow(ctx, tx, query+` ORDER BY given_at`, args, func(row rowScanner) error {
		var given int64
		err := row.Scan(&given)
		doses = append(doses, unixTime(given))
		return err
	}); err != nil {
		return false, err
	}
	i := 0
	for _, given := range doses {
		latest, found, err := occurrenceOf(ctx, tx, v, loc, given, true)
		if err != nil {
			return false, err
		}
		if !found {
			continue
		}
		if latest.DueAt.After(r.DueAt) {
			return false, nil
		}
		for i+1 < len(run) && !given.Before(run[i+1]) {
			i++
		}
		if run[i].After(given.Add(constants.DoseDoneLead)) {
			continue
		}
		if i++; i == len(run) {
			return true, nil
		}
	}
	return false, nil
}

// reopen runs once dose doseID has left givenAt: the occurrence it marked is due again, unless the doses left account for it.
// Past due + ReminderExpiry it is expired, so nothing is sent.
func reopen(ctx context.Context, tx *sql.Tx, medicationID, doseID string, givenAt, now time.Time) error {
	v, loc, ok, err := scheduledCourse(ctx, tx, medicationID)
	if err != nil || !ok {
		return err
	}
	r, found, err := occurrenceOf(ctx, tx, v, loc, givenAt, true)
	if err != nil || !found {
		return err
	}
	if kept, err := accounted(ctx, tx, v, loc, r, doseID); err != nil || kept {
		return err
	}
	state := "pending"
	if now.After(r.DueAt.Add(constants.ReminderExpiry)) {
		state = "expired"
	}
	if _, err := tx.ExecContext(ctx, `UPDATE reminders SET state = ? WHERE id = ?`, state, r.ID); err != nil || !r.DueAt.After(now) {
		return err
	}
	// While it was done, the one after it was made: only the first open occurrence may lie ahead.
	return rematerialise(ctx, tx, v.KidID, medicationID, loc, now)
}

// CreateDose needs an active grant for actorID (else ErrNotFound); ErrInvalidMedication for a course that is not the
// kid's, ErrConflict at MaxMedicationDosesPerKid. The caller validates the rest.
func (s *Store) CreateDose(ctx context.Context, kidID, actorID string, v model.MedicationDose, now time.Time) (model.MedicationDose, error) {
	v.ID, v.KidID, v.CreatedBy, v.UpdatedBy = model.NewID(), kidID, actorID, actorID
	v.CreatedAt, v.UpdatedAt = unixTime(now.Unix()), unixTime(now.Unix())
	v.GivenAt = unixTime(v.GivenAt.Unix())
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		var found bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM medications WHERE id = ? AND kid_id = ?)`, v.MedicationID, kidID).Scan(&found); err != nil {
			return err
		}
		if !found {
			return ErrInvalidMedication
		}
		var n int
		if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM medication_doses WHERE kid_id = ?`, kidID).Scan(&n); err != nil {
			return err
		}
		if n >= constants.MaxMedicationDosesPerKid {
			return ErrConflict
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO medication_doses(`+medicationDoseColumns+`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			v.ID, kidID, v.Note, actorID, actorID, v.CreatedAt.Unix(), v.UpdatedAt.Unix(), v.MedicationID, v.GivenAt.Unix(), v.Amount); err != nil {
			return err
		}
		return markDone(ctx, tx, v.MedicationID, v.GivenAt, now)
	})
	if err != nil {
		return model.MedicationDose{}, err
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
		res, err := tx.ExecContext(ctx, `UPDATE medication_doses SET given_at = ?, amount = ?, note = ?, updated_by = ?, updated_at = ? WHERE kid_id = ? AND id = ?`,
			v.GivenAt.Unix(), v.Amount, v.Note, actorID, now.Unix(), kidID, v.ID)
		if err := oneRow(res, err); err != nil {
			return err
		}
		if v.GivenAt.Equal(stored.GivenAt) {
			return nil
		}
		if err := reopen(ctx, tx, stored.MedicationID, v.ID, stored.GivenAt, now); err != nil {
			return err
		}
		return markDone(ctx, tx, stored.MedicationID, v.GivenAt, now)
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
		res, err := tx.ExecContext(ctx, `DELETE FROM medication_doses WHERE kid_id = ? AND id = ?`, kidID, id)
		if err := oneRow(res, err); err != nil {
			return err
		}
		return reopen(ctx, tx, stored.MedicationID, id, stored.GivenAt, now)
	})
}
