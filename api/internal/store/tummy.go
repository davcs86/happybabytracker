package store

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

const tummyColumns = entryColumns + `, started_at, ended_at`

func scanTummy(row rowScanner) (model.TummySession, error) {
	var (
		v         model.TummySession
		startedAt int64
		endedAt   sql.NullInt64
	)
	e, err := scanEntry(row, &startedAt, &endedAt)
	if err != nil {
		return model.TummySession{}, err
	}
	v.Entry, v.StartedAt, v.EndedAt = e, unixTime(startedAt), nullableTime(endedAt)
	return v, nil
}

func insertTummy(ctx context.Context, tx *sql.Tx, v model.TummySession) error {
	_, err := tx.ExecContext(ctx,
		`INSERT INTO tummy_sessions(`+tummyColumns+`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		v.ID, v.KidID, v.Note, v.CreatedBy, v.UpdatedBy, v.CreatedAt.Unix(), v.UpdatedAt.Unix(),
		v.StartedAt.Unix(), nullableUnix(v.EndedAt))
	return runningConflict(err)
}

// CreateTummy stores v for kidID as actorID, who needs an active grant (else ErrNotFound). A nil EndedAt starts the
// timer (ErrAlreadyRunning when one runs); ErrInvalidSession when v breaks a session invariant.
func (s *Store) CreateTummy(ctx context.Context, kidID, actorID string, v model.TummySession, now time.Time) (model.TummySession, error) {
	v.ID, v.KidID, v.CreatedBy, v.UpdatedBy = model.NewID(), kidID, actorID, actorID
	v.CreatedAt, v.UpdatedAt = unixTime(now.Unix()), unixTime(now.Unix())
	v.StartedAt, v.EndedAt = unixTime(v.StartedAt.Unix()), wholeSeconds(v.EndedAt)
	if v.InvalidField() != "" {
		return model.TummySession{}, ErrInvalidSession
	}
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		if v.EndedAt == nil {
			if err := checkNoneRunning(ctx, tx, "tummy_sessions", kidID); err != nil {
				return err
			}
			if err := checkOtherNotRunning(ctx, tx, "sleep_sessions", kidID); err != nil {
				return err
			}
		}
		return insertTummy(ctx, tx, v)
	})
	if err != nil {
		return model.TummySession{}, err
	}
	return v, nil
}

// Tummy is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) Tummy(ctx context.Context, kidID, id string) (model.TummySession, error) {
	return scanTummy(s.r.QueryRowContext(ctx, `SELECT `+tummyColumns+` FROM tummy_sessions WHERE kid_id = ? AND id = ?`, kidID, id))
}

// RunningTummy is the kid's running session, nil when none runs.
func (s *Store) RunningTummy(ctx context.Context, kidID string) (*model.TummySession, error) {
	v, err := scanTummy(s.r.QueryRowContext(ctx, `SELECT `+tummyColumns+` FROM tummy_sessions WHERE kid_id = ? AND ended_at IS NULL`, kidID))
	if errors.Is(err, ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &v, nil
}

// ListTummy returns the kid's sessions within q, newest first by (started_at, id); never nil.
func (s *Store) ListTummy(ctx context.Context, kidID string, q ListQuery) ([]model.TummySession, error) {
	return listEntries(ctx, s.r, `SELECT `+tummyColumns+` FROM tummy_sessions`, "started_at", kidID, q, scanTummy)
}

// UpdateTummy reads the kid's session id inside the write transaction, applies edit (whose error aborts the write)
// and stores started_at, ended_at and note; ErrInvalidSession when the result breaks an invariant or re-opens it.
func (s *Store) UpdateTummy(ctx context.Context, kidID, actorID, id string, now time.Time, edit func(model.TummySession) (model.TummySession, error)) (model.TummySession, error) {
	var out model.TummySession
	err := s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		stored, err := scanTummy(tx.QueryRowContext(ctx, `SELECT `+tummyColumns+` FROM tummy_sessions WHERE kid_id = ? AND id = ?`, kidID, id))
		if err != nil {
			return err
		}
		v, err := edit(stored)
		if err != nil {
			return err
		}
		v.Entry = model.Entry{
			ID: stored.ID, KidID: stored.KidID, CreatedBy: stored.CreatedBy, CreatedAt: stored.CreatedAt,
			UpdatedBy: actorID, UpdatedAt: unixTime(now.Unix()), Note: v.Note,
		}
		v.StartedAt, v.EndedAt = unixTime(v.StartedAt.Unix()), wholeSeconds(v.EndedAt)
		if v.InvalidField() != "" || (stored.EndedAt != nil && v.EndedAt == nil) {
			return ErrInvalidSession
		}
		res, err := tx.ExecContext(ctx,
			`UPDATE tummy_sessions SET started_at = ?, ended_at = ?, note = ?, updated_by = ?, updated_at = ? WHERE kid_id = ? AND id = ?`,
			v.StartedAt.Unix(), nullableUnix(v.EndedAt), v.Note, actorID, v.UpdatedAt.Unix(), kidID, id)
		if err := oneRow(res, err); err != nil {
			return err
		}
		out = v
		return nil
	})
	if err != nil {
		return model.TummySession{}, err
	}
	return out, nil
}

// EndTummy ends the running session id at at: ErrNotRunning when it is finished, ErrInvalidSession when at precedes
// its start or the session would exceed MaxSessionDuration.
func (s *Store) EndTummy(ctx context.Context, kidID, actorID, id string, at, now time.Time) (model.TummySession, error) {
	return s.UpdateTummy(ctx, kidID, actorID, id, now, func(v model.TummySession) (model.TummySession, error) {
		if v.EndedAt != nil {
			return v, ErrNotRunning
		}
		v.EndedAt = &at
		return v, nil
	})
}

// DeleteTummy is ErrNotFound for an id that is absent or belongs to another kid.
func (s *Store) DeleteTummy(ctx context.Context, kidID, actorID, id string) error {
	return s.deleteEntry(ctx, "tummy_sessions", kidID, actorID, id)
}
