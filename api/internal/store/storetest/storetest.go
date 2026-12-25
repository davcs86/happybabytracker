// Package storetest saves a test the migrations, which are most of what a test over a database of its own costs.
package storetest

import (
	"context"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
)

// migrated is the file of an empty, migrated database, made once per test binary.
var migrated = sync.OnceValues(func() (file []byte, err error) {
	dir, err := os.MkdirTemp("", "happybabytracker-storetest-")
	if err != nil {
		return nil, err
	}
	defer func() { err = errors.Join(err, os.RemoveAll(dir)) }()
	ctx := context.Background()
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		return nil, err
	}
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dir, Name: "migrated", SecureDelete: true})
	if err != nil {
		return nil, err
	}
	// Closed before the read: until then rows can be in the write-ahead log alone.
	if err := errors.Join(migrations.Run(ctx, db, roles), db.Close()); err != nil {
		return nil, err
	}
	return os.ReadFile(filepath.Join(dir, "migrated.db"))
})

// Migrated puts a migrated database called name into dir, unless one is there, and returns dir. Whoever opens it still
// runs the migrations, which find nothing to do.
func Migrated(t testing.TB, dir, name string) string {
	t.Helper()
	file, err := migrated()
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(dir, name+".db")
	if _, err := os.Stat(path); !errors.Is(err, fs.ErrNotExist) {
		return dir
	}
	if err := os.WriteFile(path, file, 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}
