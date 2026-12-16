package store

import (
	"context"
	"database/sql"
	"encoding/hex"
	"errors"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// CreateSession stores a password sign-in's session by token hash in the kit's sessions; principalID is the admin's
// user id when kind is "admin", else the parent's. A kind the user does not have is ErrConflict.
func (s *Store) CreateSession(ctx context.Context, kind, principalID string, tokenHash []byte, now, expires time.Time, deviceLabel string) (string, error) {
	check := `SELECT EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = ?)`
	if kind == "admin" {
		check = `SELECT EXISTS (SELECT 1 FROM users u WHERE u.id = ? AND ` + holdsAdmin + `)`
	} else if kind != "parent" {
		return "", ErrConflict
	}
	var ok bool
	if err := s.w.QueryRowContext(ctx, check, principalID).Scan(&ok); err != nil {
		return "", err
	}
	if !ok {
		return "", ErrConflict
	}
	return insertSession(ctx, s.w, providerLocal, principalID, tokenHash, now, expires, deviceLabel)
}

type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// insertSession writes the kit's session row: the token hash hex-encoded, as the kit stores it; source names the issuer.
func insertSession(ctx context.Context, q execer, source, userID string, tokenHash []byte, now, expires time.Time, deviceLabel string) (string, error) {
	var label any
	if deviceLabel != "" {
		label = deviceLabel
	}
	id := model.NewID()
	_, err := q.ExecContext(ctx,
		`INSERT INTO sessions(token_hash, id, user_id, source, device_label, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		hex.EncodeToString(tokenHash), id, userID, source, label, now.Unix(), now.Unix(), expires.Unix())
	if err != nil {
		return "", err
	}
	return id, nil
}

// SessionByToken returns ErrNotFound for an unknown or expired token, a disabled user's session, and a user who is
// neither a parent (a profile) nor the admin.
func (s *Store) SessionByToken(ctx context.Context, tokenHash []byte, now time.Time) (model.Principal, error) {
	var (
		p             model.Principal
		userID        string
		expires       int64
		parent, admin bool
	)
	err := s.r.QueryRowContext(ctx,
		`SELECT s.id, s.user_id, s.expires_at, EXISTS (SELECT 1 FROM profiles p WHERE p.user_id = u.id), `+holdsAdmin+`
		 FROM sessions s JOIN users u ON u.id = s.user_id
		 WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0`,
		hex.EncodeToString(tokenHash), now.Unix()).Scan(&p.SessionID, &userID, &expires, &parent, &admin)
	if errors.Is(err, sql.ErrNoRows) {
		return model.Principal{}, ErrNotFound
	}
	if err != nil {
		return model.Principal{}, err
	}
	switch {
	case parent:
		p.Kind, p.ParentID = "parent", userID
	case admin:
		p.Kind, p.AdminID = "admin", userID
	default:
		return model.Principal{}, ErrNotFound
	}
	p.ExpiresAt = time.Unix(expires, 0).UTC()
	return p, nil
}

// TouchSession records the use and moves the expiry; a vanished session is not an error.
func (s *Store) TouchSession(ctx context.Context, id string, now, expires time.Time) error {
	_, err := s.w.ExecContext(ctx,
		`UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?`, now.Unix(), expires.Unix(), id)
	return err
}

func (s *Store) DeleteSession(ctx context.Context, id string) error {
	_, err := s.w.ExecContext(ctx, `DELETE FROM sessions WHERE id = ?`, id)
	return err
}

// ParentActivity maps each parent that has a session to the newest last_seen_at among them.
func (s *Store) ParentActivity(ctx context.Context) (map[string]time.Time, error) {
	rows, err := s.r.QueryContext(ctx, `SELECT s.user_id, MAX(s.last_seen_at) FROM sessions s JOIN profiles p ON p.user_id = s.user_id GROUP BY s.user_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]time.Time{}
	for rows.Next() {
		var (
			id   string
			seen int64
		)
		if err := rows.Scan(&id, &seen); err != nil {
			return nil, err
		}
		out[id] = time.Unix(seen, 0).UTC()
	}
	return out, rows.Err()
}

// ListSessions returns the parent's unexpired sessions, newest first; never nil.
func (s *Store) ListSessions(ctx context.Context, parentID string, now time.Time) ([]model.SessionInfo, error) {
	rows, err := s.r.QueryContext(ctx,
		`SELECT id, created_at, last_seen_at, device_label FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC, id DESC`,
		parentID, now.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []model.SessionInfo{}
	for rows.Next() {
		var (
			si            model.SessionInfo
			created, seen int64
			label         sql.NullString
		)
		if err := rows.Scan(&si.ID, &created, &seen, &label); err != nil {
			return nil, err
		}
		si.DeviceLabel = label.String
		si.CreatedAt, si.LastSeenAt = time.Unix(created, 0).UTC(), time.Unix(seen, 0).UTC()
		out = append(out, si)
	}
	return out, rows.Err()
}

// DeleteParentSession ends one of the parent's own sessions; ErrNotFound when it is not theirs.
func (s *Store) DeleteParentSession(ctx context.Context, parentID, sessionID string) error {
	res, err := s.w.ExecContext(ctx, `DELETE FROM sessions WHERE id = ? AND user_id = ?`, sessionID, parentID)
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil {
		return err
	} else if n == 0 {
		return ErrNotFound
	}
	return nil
}
