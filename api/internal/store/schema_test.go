package store

import (
	"context"
	"database/sql"
	"fmt"
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
)

// replacedTables are the legacy tables the kit's own tables replace (users, identities, sessions, grants); profiles
// takes parents' columns beyond the kit's users columns.
var replacedTables = []string{"admin_identities", "admins", "identities", "kid_access", "meta", "parents", "sessions"}

// profileColumns are the parents columns profiles keeps, with id renamed user_id.
var profileColumns = []string{"display_name", "unit_weight", "unit_length", "unit_volume", "unit_temp", "updated_at"}

// entryTables are the tables whose entries keep the key of the request that added them (0002_request_keys).
var entryTables = []string{"bottle_feeds", "diapers", "growth_measurements", "meals", "medication_doses", "medications",
	"milestones_reached", "nursing_sessions", "pumping_sessions", "sleep_sessions", "symptoms", "tummy_sessions", "vaccine_doses", "visits"}

// tableShape is what the equivalence compares of one table: columns, foreign keys, indexes, checks and STRICT.
type tableShape struct {
	Columns []string
	FKs     []string
	Indexes []string
	Checks  []string
	Strict  bool
}

// TestMigrationKeepsTheLegacySchema: the migrations hold the 25 domain tables and one_time_tokens exactly as the legacy
// ones leave them at schema version 12, each parents (id) reference made users (id) and entryTables with a request's
// key, and profiles holds parents' columns beyond the kit's users columns.
func TestMigrationKeepsTheLegacySchema(t *testing.T) {
	legacy := legacySchemaDB(t)
	kit := kitSchemaDB(t)
	want, err := shapes(legacy)
	if err != nil {
		t.Fatal(err)
	}
	got, err := shapes(kit)
	if err != nil {
		t.Fatal(err)
	}
	if len(want) != 33 {
		t.Fatalf("legacy schema version 12 has %d tables, want 33", len(want))
	}
	for _, name := range replacedTables {
		if _, ok := want[name]; !ok {
			t.Fatalf("legacy table %s is missing", name)
		}
	}
	kept := 0
	for name, w := range want {
		if slices.Contains(replacedTables, name) {
			continue
		}
		kept++
		g, ok := got[name]
		if !ok {
			t.Errorf("%s is missing from the tenant migration", name)
			continue
		}
		w.FKs = usersForParents(w.FKs)
		if slices.Contains(entryTables, name) {
			w = withRequestKey(name, w)
		}
		compareShape(t, name, g, w)
	}
	if kept != 26 {
		t.Errorf("%d tables kept, want 26 (25 domain tables and one_time_tokens)", kept)
	}

	parents, profiles := want["parents"], got["profiles"]
	wantProfile := tableShape{
		Columns: []string{"user_" + parents.Columns[0]},
		FKs:     []string{"user_id -> users(id) on_update=NO ACTION on_delete=CASCADE"},
		Checks:  nil,
		Strict:  true,
	}
	for _, col := range profileColumns {
		i := slices.IndexFunc(parents.Columns, func(c string) bool { return strings.HasPrefix(c, col+" ") })
		if i < 0 {
			t.Fatalf("parents has no %s", col)
		}
		wantProfile.Columns = append(wantProfile.Columns, parents.Columns[i])
	}
	for _, c := range parents.Checks {
		if strings.HasPrefix(c, "CHECK(unit_") {
			wantProfile.Checks = append(wantProfile.Checks, c)
		}
	}
	slices.Sort(wantProfile.Checks)
	wantProfile.Indexes = []string{"auto unique=1 origin=pk partial=0 (user_id)"}
	compareShape(t, "profiles", profiles, wantProfile)

	tenant, err := tenantTables(kit)
	if err != nil {
		t.Fatal(err)
	}
	wantTenant := slices.Collect(maps.Keys(want))
	wantTenant = slices.DeleteFunc(wantTenant, func(n string) bool { return slices.Contains(replacedTables, n) })
	wantTenant = append(wantTenant, "profiles")
	slices.Sort(wantTenant)
	if !slices.Equal(tenant, wantTenant) {
		t.Errorf("tenant tables = %v, want %v", tenant, wantTenant)
	}
}

// withRequestKey adds to an entry table's shape what 0002_request_keys adds.
func withRequestKey(name string, w tableShape) tableShape {
	unique := "created_by, request_key"
	if name == "vaccine_doses" {
		unique += ", antigen"
	}
	w.Columns = append(w.Columns, "request_key TEXT notnull=0 dflt=<nil> pk=0", "request_hash BLOB notnull=0 dflt=<nil> pk=0")
	w.Indexes = append(w.Indexes, normalise(fmt.Sprintf("CREATE UNIQUE INDEX %[1]s_request ON %[1]s (%[2]s) WHERE request_key IS NOT NULL", name, unique)))
	slices.Sort(w.Indexes)
	if name == "visits" {
		w.Columns = append(w.Columns, "outcome_key TEXT notnull=0 dflt=<nil> pk=0", "outcome_hash BLOB notnull=0 dflt=<nil> pk=0")
	}
	return w
}

func compareShape(t *testing.T, name string, got, want tableShape) {
	t.Helper()
	for _, part := range []struct {
		what      string
		got, want []string
	}{
		{"columns", got.Columns, want.Columns},
		{"foreign keys", got.FKs, want.FKs},
		{"indexes", got.Indexes, want.Indexes},
		{"checks", got.Checks, want.Checks},
	} {
		if !slices.Equal(part.got, part.want) {
			t.Errorf("%s %s:\n got  %q\n want %q", name, part.what, part.got, part.want)
		}
	}
	if got.Strict != want.Strict {
		t.Errorf("%s: STRICT %v, want %v", name, got.Strict, want.Strict)
	}
}

// usersForParents rewrites each foreign key to parents(id) as the same key to users(id).
func usersForParents(fks []string) []string {
	out := make([]string, len(fks))
	for i, fk := range fks {
		out[i] = strings.Replace(fk, "-> parents(id)", "-> users(id)", 1)
	}
	slices.Sort(out)
	return out
}

// legacySchemaDB applies the legacy migrations, as the legacy store did, to an empty file.
func legacySchemaDB(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", "file:"+filepath.Join(t.TempDir(), "legacy.db")+"?_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	t.Cleanup(func() { db.Close() })
	if err := migrate(context.Background(), db); err != nil {
		t.Fatal(err)
	}
	return db
}

// kitSchemaDB opens and migrates the kit's store as serve does: the kit's stream, then the tenant's.
func kitSchemaDB(t *testing.T) *sql.DB {
	t.Helper()
	ctx := context.Background()
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: t.TempDir(), Name: "happybabytracker", SecureDelete: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if err := migrations.Run(ctx, db, roles); err != nil {
		t.Fatal(err)
	}
	return db.Writer()
}

// tenantTables lists the tables no kit migration creates, by name.
func tenantTables(db *sql.DB) ([]string, error) {
	all, err := names(db, `SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
	if err != nil {
		return nil, err
	}
	var out []string
	for _, n := range all {
		if !strings.HasPrefix(n, "tenantkit_") && !slices.Contains(kitTables, n) {
			out = append(out, n)
		}
	}
	slices.Sort(out)
	return out, nil
}

// kitTables are the tables the kit's own stream creates (go/migrate/kit/sqlite, v1.5.0).
var kitTables = []string{"users", "identities", "sessions", "roles", "role_permissions", "assignments", "grants",
	"access_tokens", "directory_roles", "idempotency_keys"}

// shapes reads every table's shape from db's catalog.
func shapes(db *sql.DB) (map[string]tableShape, error) {
	tables, err := names(db, `SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
	if err != nil {
		return nil, err
	}
	out := map[string]tableShape{}
	for _, tbl := range tables {
		var s tableShape
		if s.Columns, err = rowsOf(db, `SELECT name, type, "notnull", dflt_value, pk FROM pragma_table_xinfo(?) ORDER BY cid`,
			tbl, "%s %s notnull=%v dflt=%v pk=%v"); err != nil {
			return nil, err
		}
		if s.FKs, err = rowsOf(db, `SELECT "from", "table", "to", on_update, on_delete FROM pragma_foreign_key_list(?)`,
			tbl, "%s -> %s(%s) on_update=%s on_delete=%s"); err != nil {
			return nil, err
		}
		slices.Sort(s.FKs)
		if s.Indexes, err = indexes(db, tbl); err != nil {
			return nil, err
		}
		var ddl string
		if err := db.QueryRow(`SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = ?`, tbl).Scan(&ddl); err != nil {
			return nil, err
		}
		s.Checks = checks(ddl)
		if err := db.QueryRow(`SELECT strict FROM pragma_table_list WHERE name = ? AND schema = 'main'`, tbl).Scan(&s.Strict); err != nil {
			return nil, err
		}
		out[tbl] = s
	}
	return out, nil
}

// indexes describes each index of tbl: a declared one by its normalised CREATE INDEX, an automatic one (a primary key
// or UNIQUE constraint) by its kind and columns, whatever its generated name.
func indexes(db *sql.DB, tbl string) ([]string, error) {
	type ix struct {
		name, origin  string
		unique, parts int
	}
	rows, err := db.Query(`SELECT name, "unique", origin, partial FROM pragma_index_list(?)`, tbl)
	if err != nil {
		return nil, err
	}
	var list []ix
	for rows.Next() {
		var i ix
		if err := rows.Scan(&i.name, &i.unique, &i.origin, &i.parts); err != nil {
			rows.Close()
			return nil, err
		}
		list = append(list, i)
	}
	rows.Close()
	var out []string
	for _, i := range list {
		if i.origin == "c" {
			var ddl string
			if err := db.QueryRow(`SELECT sql FROM sqlite_schema WHERE type = 'index' AND name = ?`, i.name).Scan(&ddl); err != nil {
				return nil, err
			}
			out = append(out, normalise(ddl))
			continue
		}
		cols, err := names(db, `SELECT name FROM pragma_index_info(?) ORDER BY seqno`, i.name)
		if err != nil {
			return nil, err
		}
		out = append(out, fmt.Sprintf("auto unique=%d origin=%s partial=%d (%s)", i.unique, i.origin, i.parts, strings.Join(cols, ", ")))
	}
	slices.Sort(out)
	return out, nil
}

// checks returns every CHECK (...) in ddl, normalised, sorted.
func checks(ddl string) []string {
	var out []string
	upper := strings.ToUpper(ddl)
	for i := 0; ; {
		j := strings.Index(upper[i:], "CHECK")
		if j < 0 {
			break
		}
		start := i + j + len("CHECK")
		k := start
		for k < len(ddl) && (ddl[k] == ' ' || ddl[k] == '\n' || ddl[k] == '\t') {
			k++
		}
		if k >= len(ddl) || ddl[k] != '(' {
			i = start
			continue
		}
		depth, end := 0, k
		for ; end < len(ddl); end++ {
			if ddl[end] == '(' {
				depth++
			} else if ddl[end] == ')' {
				depth--
				if depth == 0 {
					break
				}
			}
		}
		out = append(out, "CHECK"+normalise(ddl[k:end+1]))
		i = end + 1
	}
	slices.Sort(out)
	return out
}

// normalise collapses whitespace runs to one space and drops it inside parentheses' edges.
func normalise(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	return strings.NewReplacer("( ", "(", " )", ")").Replace(s)
}

func names(db *sql.DB, query string, args ...any) ([]string, error) {
	rows, err := db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

// rowsOf formats each row of query (run with arg) through format.
func rowsOf(db *sql.DB, query, arg, format string) ([]string, error) {
	rows, err := db.Query(query, arg)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	var out []string
	for rows.Next() {
		vals := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		out = append(out, fmt.Sprintf(format, vals...))
	}
	return out, rows.Err()
}
