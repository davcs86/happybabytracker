package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

const timerColumns = entryColumns + `, started_at, ended_at`

// timerTable is one timer-session table; a start is refused while the kid's other table holds a running row.
type timerTable[T model.SleepSession | model.TummySession] struct {
	table, other string
}

var (
	sleepTimers = newTimerTable[model.SleepSession]("sleep")
	tummyTimers = newTimerTable[model.TummySession]("tummy")
)

// newTimerTable is module m's table; other is the table of the module the registry says m excludes.
func newTimerTable[T model.SleepSession | model.TummySession](m model.Module) timerTable[T] {
	info, _ := model.Info(m)
	excluded, _ := model.Info(info.Excludes)
	return timerTable[T]{table: info.Table, other: excluded.Table}
}

func (timerTable[T]) scan(row rowScanner) (T, error) {
	var (
		v         model.TimerSession
		startedAt int64
		endedAt   sql.NullInt64
	)
	e, err := scanEntry(row, &startedAt, &endedAt)
	if err != nil {
		return T{}, err
	}
	v.Entry, v.StartedAt, v.EndedAt = e, unixTime(startedAt), nullableTime(endedAt)
	return T(v), nil
}

func (t timerTable[T]) create(ctx context.Context, s *Store, kidID, actorID string, in T, now time.Time) (T, error) {
	v := model.TimerSession(in)
	v.ID, v.KidID, v.CreatedBy, v.UpdatedBy = model.NewID(), kidID, actorID, actorID
	v.CreatedAt, v.UpdatedAt = unixTime(now.Unix()), unixTime(now.Unix())
	v.StartedAt, v.EndedAt = unixTime(v.StartedAt.Unix()), wholeSeconds(v.EndedAt)
	if v.InvalidField() != "" {
		return T{}, ErrInvalidSession
	}
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		if v.EndedAt == nil {
			if err := checkNoneRunning(ctx, tx, t.table, kidID); err != nil {
				return err
			}
			if err := checkOtherNotRunning(ctx, tx, t.other, kidID); err != nil {
				return err
			}
		}
		return t.insert(ctx, tx, T(v))
	})
	if err != nil {
		return T{}, err
	}
	return T(v), nil
}

func (t timerTable[T]) insert(ctx context.Context, tx *sql.Tx, in T) error {
	v := model.TimerSession(in)
	_, err := tx.ExecContext(ctx,
		`INSERT INTO `+t.table+`(`+timerColumns+`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		v.ID, v.KidID, v.Note, v.CreatedBy, v.UpdatedBy, v.CreatedAt.Unix(), v.UpdatedAt.Unix(),
		v.StartedAt.Unix(), nullableUnix(v.EndedAt))
	return runningConflict(err)
}

func insertSleep(ctx context.Context, tx *sql.Tx, v model.SleepSession) error {
	return sleepTimers.insert(ctx, tx, v)
}

func (t timerTable[T]) get(ctx context.Context, q querier, kidID, id string) (T, error) {
	return t.scan(q.QueryRowContext(ctx, `SELECT `+timerColumns+` FROM `+t.table+` WHERE kid_id = ? AND id = ?`, kidID, id))
}

func (t timerTable[T]) running(ctx context.Context, q querier, kidID string) (*T, error) {
	v, err := t.scan(q.QueryRowContext(ctx, `SELECT `+timerColumns+` FROM `+t.table+` WHERE kid_id = ? AND ended_at IS NULL`, kidID))
	if errors.Is(err, ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (t timerTable[T]) list(ctx context.Context, q querier, kidID string, lq ListQuery) ([]T, error) {
	return listEntries(ctx, q, `SELECT `+timerColumns+` FROM `+t.table, "started_at", kidID, lq, t.scan)
}

func (t timerTable[T]) update(ctx context.Context, s *Store, kidID, actorID, id string, now time.Time, edit func(T) (T, error)) (T, error) {
	var out model.TimerSession
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		read, err := t.get(ctx, tx, kidID, id)
		if err != nil {
			return err
		}
		edited, err := edit(read)
		if err != nil {
			return err
		}
		stored, v := model.TimerSession(read), model.TimerSession(edited)
		v.Entry = model.Entry{
			ID: stored.ID, KidID: stored.KidID, CreatedBy: stored.CreatedBy, CreatedAt: stored.CreatedAt,
			UpdatedBy: actorID, UpdatedAt: unixTime(now.Unix()), Note: v.Note,
		}
		v.StartedAt, v.EndedAt = unixTime(v.StartedAt.Unix()), wholeSeconds(v.EndedAt)
		if v.InvalidField() != "" || (stored.EndedAt != nil && v.EndedAt == nil) {
			return ErrInvalidSession
		}
		res, err := tx.ExecContext(ctx,
			`UPDATE `+t.table+` SET started_at = ?, ended_at = ?, note = ?, updated_by = ?, updated_at = ? WHERE kid_id = ? AND id = ?`,
			v.StartedAt.Unix(), nullableUnix(v.EndedAt), v.Note, actorID, v.UpdatedAt.Unix(), kidID, id)
		if err := oneRow(res, err); err != nil {
			return err
		}
		out = v
		return nil
	})
	if err != nil {
		return T{}, err
	}
	return T(out), nil
}

func (t timerTable[T]) end(ctx context.Context, s *Store, kidID, actorID, id string, at, now time.Time) (T, error) {
	return t.update(ctx, s, kidID, actorID, id, now, func(in T) (T, error) {
		v := model.TimerSession(in)
		if v.EndedAt != nil {
			return in, ErrNotRunning
		}
		v.EndedAt = &at
		return T(v), nil
	})
}

// CreateSleep stores v for kidID as actorID, who needs an active grant (else ErrNotFound). A nil EndedAt starts the
// timer (ErrAlreadyRunning when one runs, ErrOtherTimerRunning while tummy time runs); ErrInvalidSession when v breaks an invariant.
func (s *Store) CreateSleep(ctx context.Context, kidID, actorID string, v model.SleepSession, now time.Time) (model.SleepSession, error) {
	return sleepTimers.create(ctx, s, kidID, actorID, v, now)
}

// Sleep is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) Sleep(ctx context.Context, kidID, id string) (model.SleepSession, error) {
	return sleepTimers.get(ctx, s.r, kidID, id)
}

// RunningSleep is the kid's running session, nil when none runs.
func (s *Store) RunningSleep(ctx context.Context, kidID string) (*model.SleepSession, error) {
	return sleepTimers.running(ctx, s.r, kidID)
}

// ListSleep returns the kid's sessions within q, newest first by (started_at, id); never nil.
func (s *Store) ListSleep(ctx context.Context, kidID string, q ListQuery) ([]model.SleepSession, error) {
	return sleepTimers.list(ctx, s.r, kidID, q)
}

// UpdateSleep reads the kid's session id inside the write transaction, applies edit (whose error aborts the write)
// and stores started_at, ended_at and note; ErrInvalidSession when the result breaks an invariant or re-opens it.
func (s *Store) UpdateSleep(ctx context.Context, kidID, actorID, id string, now time.Time, edit func(model.SleepSession) (model.SleepSession, error)) (model.SleepSession, error) {
	return sleepTimers.update(ctx, s, kidID, actorID, id, now, edit)
}

// EndSleep ends the running session id at at: ErrNotRunning when it is finished, ErrInvalidSession when at precedes
// its start or the session would exceed MaxSessionDuration.
func (s *Store) EndSleep(ctx context.Context, kidID, actorID, id string, at, now time.Time) (model.SleepSession, error) {
	return sleepTimers.end(ctx, s, kidID, actorID, id, at, now)
}

// DeleteSleep is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) DeleteSleep(ctx context.Context, kidID, actorID, id string) error {
	return s.deleteEntry(ctx, sleepTimers.table, kidID, actorID, id)
}

// CreateTummy is CreateSleep for tummy time (ErrOtherTimerRunning while sleep runs).
func (s *Store) CreateTummy(ctx context.Context, kidID, actorID string, v model.TummySession, now time.Time) (model.TummySession, error) {
	return tummyTimers.create(ctx, s, kidID, actorID, v, now)
}

// Tummy is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) Tummy(ctx context.Context, kidID, id string) (model.TummySession, error) {
	return tummyTimers.get(ctx, s.r, kidID, id)
}

// RunningTummy is the kid's running session, nil when none runs.
func (s *Store) RunningTummy(ctx context.Context, kidID string) (*model.TummySession, error) {
	return tummyTimers.running(ctx, s.r, kidID)
}

// ListTummy returns the kid's sessions within q, newest first by (started_at, id); never nil.
func (s *Store) ListTummy(ctx context.Context, kidID string, q ListQuery) ([]model.TummySession, error) {
	return tummyTimers.list(ctx, s.r, kidID, q)
}

// UpdateTummy is UpdateSleep for tummy time.
func (s *Store) UpdateTummy(ctx context.Context, kidID, actorID, id string, now time.Time, edit func(model.TummySession) (model.TummySession, error)) (model.TummySession, error) {
	return tummyTimers.update(ctx, s, kidID, actorID, id, now, edit)
}

// EndTummy is EndSleep for tummy time.
func (s *Store) EndTummy(ctx context.Context, kidID, actorID, id string, at, now time.Time) (model.TummySession, error) {
	return tummyTimers.end(ctx, s, kidID, actorID, id, at, now)
}

// DeleteTummy is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) DeleteTummy(ctx context.Context, kidID, actorID, id string) error {
	return s.deleteEntry(ctx, tummyTimers.table, kidID, actorID, id)
}
