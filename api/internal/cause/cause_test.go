package cause

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"testing"
)

// Moved from httpapi's cause_test.go, where cause.Of and cause.SQLite were storeCause and sqliteCause.

func TestCauseOfSQLiteErrors(t *testing.T) {
	db, err := sql.Open("sqlite", "file::memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(`CREATE TABLE t (v TEXT UNIQUE)`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO t VALUES ('planted-secret-value')`); err != nil {
		t.Fatal(err)
	}
	_, unique := db.Exec(`INSERT INTO t VALUES ('planted-secret-value')`)
	_, other := db.Exec(`SELECT * FROM missing_table`)

	if got := Of(unique); got != "SQLITE_CONSTRAINT(2067)" {
		t.Errorf("unique violation: %q", got)
	}
	if got := Of(fmt.Errorf("wrapped: %w", unique)); got != "SQLITE_CONSTRAINT(2067)" {
		t.Errorf("wrapped unique violation: %q", got)
	}
	if got := Of(other); got != "sqlite(1)" {
		t.Errorf("code outside the map: %q, want sqlite(1)", got)
	}
	for _, leak := range []string{"planted-secret-value", "missing_table", "UNIQUE", "t.v"} {
		if got := Of(unique) + Of(other); strings.Contains(got, leak) {
			t.Errorf("cause leaks %q: %q", leak, got)
		}
	}
}

func TestCauseNamesTheFixedSQLiteCodes(t *testing.T) {
	cases := map[int]string{
		5: "SQLITE_BUSY(5)", 6: "SQLITE_LOCKED(6)", 8: "SQLITE_READONLY(8)", 10: "SQLITE_IOERR(10)",
		13: "SQLITE_FULL(13)", 14: "SQLITE_CANTOPEN(14)", 11: "SQLITE_CORRUPT(11)", 19: "SQLITE_CONSTRAINT(19)",
		// An extended code keeps its number and takes its primary code's name.
		776: "SQLITE_READONLY(776)", 1811: "SQLITE_CONSTRAINT(1811)",
		1: "sqlite(1)", 9999: "sqlite(9999)",
	}
	for code, want := range cases {
		if got := SQLite(code); got != want {
			t.Errorf("SQLite(%d) = %q, want %q", code, got, want)
		}
	}
}

func TestCauseOfOtherErrorsIsTheTypeOnly(t *testing.T) {
	err := errors.New("password=hunter2-planted-secret at /data/x.db")
	got := Of(err)
	if got != "other:*errors.errorString" {
		t.Errorf("cause = %q", got)
	}
	if strings.Contains(got, "hunter2") || strings.Contains(got, "/data") {
		t.Errorf("cause leaks the error text: %q", got)
	}
	if got := Of(fmt.Errorf("ctx: %w", err)); got != "other:*fmt.wrapError" {
		t.Errorf("wrapped: %q", got)
	}
	if got := Of(nil); got != "" {
		t.Errorf("nil error: %q, want empty", got)
	}
}
