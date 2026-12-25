// Package store is happybabytracker's persistence layer on the kit's SQLite database: its one writer connection and its
// read-only pool.
package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
)

// dbName names the kit's database file in the data dir: happybabytracker.db, as before.
const dbName = "happybabytracker"

var (
	ErrNotFound     = errors.New("store: not found")
	ErrConflict     = errors.New("store: conflict")
	ErrDuplicate    = errors.New("store: duplicate")
	ErrLastGuardian = errors.New("store: last guardian")
	ErrForbidden    = errors.New("store: forbidden")
	// ErrNotLinked is an OIDC pair that names no principal, or names a disabled parent.
	ErrNotLinked = errors.New("store: not linked")
	// ErrAlreadyLinked is an OIDC pair held by anyone, or a principal that already has an identity for the issuer.
	ErrAlreadyLinked = errors.New("store: already linked")
	// ErrInvalidContents is a bottle whose contents are empty, repeat a name or name an unknown one.
	ErrInvalidContents = errors.New("store: invalid bottle contents")
	// ErrInvalidSides is a pumping session whose sides repeat a name, name an unknown one or imply another Side.
	ErrInvalidSides = errors.New("store: invalid pumping sides")
	// ErrInvalidAntigens is an administration whose antigen list is empty or repeats one.
	ErrInvalidAntigens = errors.New("store: invalid antigens")
	// ErrInvalidSchedule is a course whose schedule the engine refuses.
	ErrInvalidSchedule = errors.New("store: invalid schedule")
	// ErrInvalidMedication is a dose naming a course that is not the kid's.
	ErrInvalidMedication = errors.New("store: invalid medication")
	// ErrAlreadyRunning is a timer start while the kid already has one running in that table.
	ErrAlreadyRunning = errors.New("store: already running")
	// ErrOtherTimerRunning is a sleep or tummy-time start while the other of the two runs.
	ErrOtherTimerRunning = errors.New("store: other timer running")
	// ErrNotRunning is an end or side switch on a finished session.
	ErrNotRunning = errors.New("store: not running")
	// ErrInvalidSession is a timer write that breaks a session invariant (model's InvalidField, or a re-opened session).
	ErrInvalidSession = errors.New("store: invalid session")
	// ErrSummaryRange is a Summaries range longer than constants.SummaryMaxDays days.
	ErrSummaryRange = errors.New("store: summary range too long")
	// ErrHasOutcome is a cancel, or a move into the future, of a visit with notes or linked rows (visits spec 5.3).
	ErrHasOutcome = errors.New("store: visit has an outcome")
	// ErrNotPast is an outcome on a visit that is upcoming or cancelled.
	ErrNotPast = errors.New("store: visit is not past")
	// ErrStale is a write whose form shows what is no longer so: an outcome with a revision the visit no longer has, or
	// a vaccination with a listed line that is not open any more.
	ErrStale = errors.New("store: the form is stale")
	// ErrRecorded is a vaccination with an antigen that the kid has on that date already.
	ErrRecorded = errors.New("store: recorded on that date already")
	// ErrKeyReused refuses a request whose key came with other content before; see WithRequestKey.
	ErrKeyReused = errors.New("store: request key reused")
	// ErrParentNotFound is an ErrNotFound naming the grant's target, not the kid or the actor.
	ErrParentNotFound = fmt.Errorf("%w: parent", ErrNotFound)
)

// Cursor names the last row of a page, by unix seconds and id; the next page is strictly older.
type Cursor struct {
	At int64
	ID string
}

// ListQuery selects a kid's rows with a time in [From, To), newest first; Limit is at least 1.
type ListQuery struct {
	From, To time.Time
	Limit    int
	After    *Cursor
}

type Store struct {
	w, r    *sql.DB
	db      *kitstore.DB
	roles   acl.RoleSet
	owned   bool
	cleanup string
}

// New is the store over the kit's database, which serve opens and migrates (migrations/0001_happybabytracker.sql):
// its writer and its read-only pool, with roles.yaml's rules for grants. Close leaves them to the kit.
func New(db *kitstore.DB, roles acl.RoleSet) *Store {
	return &Store{w: db.Writer(), r: db.Reader(), db: db, roles: roles}
}

// Open opens (creating if needed) dataDir/happybabytracker.db through the kit and applies its migrations and the
// tenant's, as serve does; Close closes it.
func Open(dataDir string) (*Store, error) {
	ctx := context.Background()
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		return nil, err
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dataDir, Name: dbName, SecureDelete: true})
	if err != nil {
		return nil, err
	}
	if err := migrations.Run(ctx, db, roles); err != nil {
		return nil, errors.Join(err, db.Close())
	}
	s := New(db, roles)
	s.owned = true
	return s, nil
}

// OpenMemory returns a throwaway store backed by a temp dir removed on Close.
func OpenMemory() (*Store, error) {
	dir, err := os.MkdirTemp("", "happybabytracker-store-")
	if err != nil {
		return nil, err
	}
	s, err := Open(dir)
	if err != nil {
		os.RemoveAll(dir)
		return nil, err
	}
	s.cleanup = dir
	return s, nil
}

// Close closes a store Open opened; a store New made leaves the kit's database open.
func (s *Store) Close() error {
	if !s.owned {
		return nil
	}
	err := s.db.Close()
	if s.cleanup != "" {
		err = errors.Join(err, os.RemoveAll(s.cleanup))
	}
	return err
}

// DB is the kit's database the store reads and writes.
func (s *Store) DB() *kitstore.DB { return s.db }

// Roles is roles.yaml's role set the store grants under.
func (s *Store) Roles() acl.RoleSet { return s.roles }

// Ping runs a trivial query on the read pool.
func (s *Store) Ping(ctx context.Context) error {
	var one int
	return s.r.QueryRowContext(ctx, `SELECT 1`).Scan(&one)
}
