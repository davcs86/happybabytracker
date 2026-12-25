package store

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
)

// requestKey is the Idempotency-Key of a request that adds an entry, and the hash of what it sent.
type requestKey struct {
	key  string
	hash []byte
}

type requestKeyCtx struct{}

// WithRequestKey gives the Create call made with ctx a key, kept with the entry it adds. A later call of the same person
// with the same key gets that entry and adds none, or ErrKeyReused when its hash differs. A visit keeps that of its last
// RecordOutcome call too.
func WithRequestKey(ctx context.Context, key string, hash []byte) context.Context {
	return context.WithValue(ctx, requestKeyCtx{}, requestKey{key: key, hash: hash})
}

// addOnce runs add as actorID, who needs an active grant on the kid (else ErrNotFound), in one transaction; add returns
// the id of the entry it added to table. When the request of ctx added one before, add does not run: again is its id.
func (s *Store) addOnce(ctx context.Context, table, kidID, actorID string, add func(tx *sql.Tx) (id string, err error)) (again string, err error) {
	req, keyed := ctx.Value(requestKeyCtx{}).(requestKey)
	err = s.inTx(ctx, func(tx *sql.Tx) error {
		if _, err := actorRole(ctx, tx, kidID, actorID); err != nil {
			return err
		}
		if keyed {
			var err error
			if again, err = req.added(ctx, tx, table, actorID); again != "" || err != nil {
				return err
			}
		}
		id, err := add(tx)
		if err != nil || !keyed {
			return err
		}
		return req.keep(ctx, tx, table, id)
	})
	return again, err
}

// entryID is the column that holds an entry's id: a vaccination has a row for each antigen.
func entryID(table string) string {
	if table == "vaccine_doses" {
		return "administration"
	}
	return "id"
}

// added is the entry of table that actorID's request with the key added, or ""; ErrKeyReused when it sent something else.
func (k requestKey) added(ctx context.Context, tx *sql.Tx, table, actorID string) (string, error) {
	var (
		id   string
		hash []byte
	)
	err := tx.QueryRowContext(ctx, `SELECT `+entryID(table)+`, request_hash FROM `+table+` WHERE created_by = ? AND request_key = ? LIMIT 1`,
		actorID, k.key).Scan(&id, &hash)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return "", nil
	case err != nil:
		return "", err
	case !bytes.Equal(hash, k.hash):
		return "", ErrKeyReused
	}
	return id, nil
}

// keep stores the key with the entry id of table.
func (k requestKey) keep(ctx context.Context, tx *sql.Tx, table, id string) error {
	_, err := tx.ExecContext(ctx, `UPDATE `+table+` SET request_key = ?, request_hash = ? WHERE `+entryID(table)+` = ?`, k.key, k.hash, id)
	return err
}

// recorded says whether the request with the key was the last to record the visit's outcome; ErrKeyReused when it sent
// something else.
func (k requestKey) recorded(ctx context.Context, tx *sql.Tx, kidID, visitID string) (bool, error) {
	var hash []byte
	err := tx.QueryRowContext(ctx, `SELECT outcome_hash FROM visits WHERE kid_id = ? AND id = ? AND outcome_key = ?`, kidID, visitID, k.key).Scan(&hash)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return false, nil
	case err != nil:
		return false, err
	case !bytes.Equal(hash, k.hash):
		return false, ErrKeyReused
	}
	return true, nil
}

// keepOutcome stores the key as that of the visit's last outcome.
func (k requestKey) keepOutcome(ctx context.Context, tx *sql.Tx, kidID, visitID string) error {
	_, err := tx.ExecContext(ctx, `UPDATE visits SET outcome_key = ?, outcome_hash = ? WHERE kid_id = ? AND id = ?`, k.key, k.hash, kidID, visitID)
	return err
}
