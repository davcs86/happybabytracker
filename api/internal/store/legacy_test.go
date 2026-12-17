package store

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// migrationFS is the legacy store's migrations, schema versions 1 to 12, which the importer's source database is at.
//
//go:embed legacy/*.sql
var migrationFS embed.FS

type migration struct {
	version int
	name    string
	sql     string
}

func loadMigrations() ([]migration, error) {
	entries, err := migrationFS.ReadDir("legacy")
	if err != nil {
		return nil, err
	}
	var ms []migration
	for _, e := range entries {
		prefix, _, ok := strings.Cut(e.Name(), "_")
		v, convErr := strconv.Atoi(prefix)
		if !ok || convErr != nil {
			return nil, fmt.Errorf("store: migration %q is not NNNN_name.sql", e.Name())
		}
		body, err := migrationFS.ReadFile("legacy/" + e.Name())
		if err != nil {
			return nil, err
		}
		ms = append(ms, migration{version: v, name: e.Name(), sql: string(body)})
	}
	sort.Slice(ms, func(i, j int) bool { return ms[i].version < ms[j].version })
	for i, m := range ms {
		if m.version != i+1 {
			return nil, fmt.Errorf("store: migration %s breaks the 1..n sequence", m.name)
		}
	}
	return ms, nil
}

// migrate applies every embedded migration newer than meta.schema_version, one transaction each.
func migrate(ctx context.Context, w *sql.DB) error {
	ms, err := loadMigrations()
	if err != nil {
		return err
	}
	current, err := schemaVersion(ctx, w)
	if err != nil {
		return err
	}
	if current > len(ms) {
		return fmt.Errorf("store: database schema version %d is newer than this binary (%d)", current, len(ms))
	}
	for _, m := range ms[current:] {
		if err := apply(ctx, w, m); err != nil {
			return fmt.Errorf("store: migration %s: %w", m.name, err)
		}
	}
	return nil
}

func schemaVersion(ctx context.Context, w *sql.DB) (int, error) {
	var n int
	if err := w.QueryRowContext(ctx, `SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='meta'`).Scan(&n); err != nil {
		return 0, err
	}
	if n == 0 {
		return 0, nil
	}
	var v string
	err := w.QueryRowContext(ctx, `SELECT value FROM meta WHERE key='schema_version'`).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return strconv.Atoi(v)
}

func apply(ctx context.Context, w *sql.DB, m migration) error {
	tx, err := w.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, m.sql); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO meta(key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
		strconv.Itoa(m.version)); err != nil {
		return err
	}
	return tx.Commit()
}

// dbFile is the legacy store's database file in its data dir.
const dbFile = "happybabytracker.db"

// openLegacy migrates dir's legacy database to schema version 12, as the legacy store's Open did, and returns a Store
// over it for the calls that read and write only the domain tables; the test closes it.
func openLegacy(t *testing.T, dir string) *Store {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+filepath.Join(dir, dbFile)+"?_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	if err := migrate(context.Background(), db); err != nil {
		t.Fatal(err)
	}
	return &Store{w: db, r: db}
}

// version is a legacy database's meta.schema_version.
func version(t *testing.T, s *Store) string {
	t.Helper()
	var v string
	if err := s.r.QueryRow(`SELECT value FROM meta WHERE key = 'schema_version'`).Scan(&v); err != nil {
		t.Fatalf("schema_version: %v", err)
	}
	return v
}

// legacyRole is parentID's kid_access role on kidID in a legacy database.
func legacyRole(t *testing.T, s *Store, kidID, parentID string) model.Role {
	t.Helper()
	var role model.Role
	if err := s.r.QueryRow(`SELECT role FROM kid_access WHERE kid_id = ? AND parent_id = ?`, kidID, parentID).Scan(&role); err != nil {
		t.Fatalf("kid_access %s %s: %v", kidID, parentID, err)
	}
	return role
}
