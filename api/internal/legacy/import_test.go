package legacy_test

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/identity/ldap"
	"github.com/davcs86/homelab-tenant-kit/go/identity/local"
	"github.com/davcs86/homelab-tenant-kit/go/importer"
	"github.com/davcs86/homelab-tenant-kit/go/importer/importertest"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"
	"github.com/davcs86/homelab-tenant-kit/go/store/sqlite"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/legacy"
	"github.com/davcs86/happybabytracker/api/internal/store/migrations"
	"github.com/davcs86/happybabytracker/api/internal/store/storetest"
)

// The fixtures are testdata/legacy (its README), written by happybabytracker's own code at schema_version 12,
// synthetic only.
const (
	legacyDir = "../../../testdata/legacy"
	srcFile   = "happybabytracker.db"
	// fixtureIssuer is the fixtures' SSO identities' issuer, as the API's OIDC_ISSUER must name it.
	fixtureIssuer = "https://auth.legacy.example"
	// fixturePassword is every fixture local identity's password, a test value.
	fixturePassword = "legacy-fixture-password-not-a-secret"
)

var (
	emptyFixture    = filepath.Join(legacyDir, "hbt-v12-empty.db")
	fullFixture     = filepath.Join(legacyDir, "hbt-v12-full.db")
	accountsFixture = filepath.Join(legacyDir, "hbt-v12-accounts.db")
)

// The accounts fixture's ids (testdata/legacy/README.md), each named after its legacy username.
const (
	adminID         = "01a27b1d-b4cc-71d8-bdbd-9b309b564a52"
	linkedID        = "01a27b1d-b4cf-70d3-98bf-96d65bbbfba5"
	localID         = "01a27b1d-b4ee-7278-8baf-2ec7aa426dcb"
	ssoID           = "01a27b1d-b50e-7bf4-9d35-6e3395b9d9e2"
	caregiverID     = "01a27b1d-b512-76bc-9523-b13443bf11b6"
	invitedID       = "01a27b1d-b535-76ab-90c6-2cbcd53d0671"
	disabledSSOID   = "01a27b1d-b536-7644-88c7-bd23c8fa9c95"
	disabledLocalID = "01a27b1d-b538-70bf-af9c-a91ebb949af2"
	underscoreID    = "01a27b1d-b556-75b5-8bd3-d4d3f8d5167d"
	dottedID        = "01a27b1d-b576-7ce7-b23b-59baea54ca84"
	dashID          = "01a27b1d-b578-7aa4-b111-3d1e77068a5c"
	kidAID          = "01a27b1d-b579-7b21-adf5-d3a8fe6a2af2"
	kidBID          = "01a27b1d-b57c-722c-a54b-05b701feb097"
)

// The full fixture's ids: its admin, parent-two to parent-four, and Fixture Kid Two, whose only guardian is parent-two.
const (
	fullAdminID   = "01a27b1d-b379-7782-9d6a-74688587a1a1"
	parentTwoID   = "01a27b1d-b3a9-75c8-920d-cde05bf243e1"
	parentThreeID = "01a27b1d-b3d9-7a7b-a617-71074de31324"
	parentFourID  = "01a27b1d-b3db-73b0-a3de-c2dcfdbca9c0"
	kidTwoID      = "01a27b1d-b3e1-7971-b09f-8da2240b5eef"
)

var discard = slog.New(slog.NewTextHandler(io.Discard, nil))

// TestMain gives the package the API's OIDC_ISSUER the fixtures were written under; a test that needs another sets
// its own.
func TestMain(m *testing.M) {
	if err := os.Setenv("OIDC_ISSUER", fixtureIssuer); err != nil {
		panic(err)
	}
	os.Exit(m.Run())
}

// legacyCopy copies a fixture into a fresh IMPORT_FROM directory and returns that directory.
func legacyCopy(t testing.TB, from string) string {
	t.Helper()
	dir := t.TempDir()
	b, err := os.ReadFile(from)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, srcFile), b, 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

// tamper runs statements on the legacy copy in dir, as a legacy writer could have.
func tamper(t testing.TB, dir string, stmts ...string) {
	t.Helper()
	w, r, err := sqlite.Open(context.Background(), filepath.Join(dir, srcFile))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = r.Close(); _ = w.Close() }()
	for _, s := range stmts {
		if _, err := w.Exec(s); err != nil {
			t.Fatalf("%s: %v", s, err)
		}
	}
}

func roles(t testing.TB) acl.RoleSet {
	t.Helper()
	rs, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		t.Fatal(err)
	}
	return rs
}

// kitDB opens and migrates the kit's database in dir, as serve does before an import.
func kitDB(t testing.TB, dir string) *kitstore.DB {
	t.Helper()
	ctx := context.Background()
	storetest.Migrated(t, dir, "happybabytracker")
	db, err := kitstore.Open(ctx, kitstore.Config{Driver: "sqlite", DataDir: dir, Name: "happybabytracker", SecureDelete: true})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := migrations.Run(ctx, db, roles(t)); err != nil {
		t.Fatal(err)
	}
	return db
}

// runImportIn is serve's import into dataDir: the kit's Run on the migrated kit database, src the tenant's importer.
func runImportIn(t testing.TB, dataDir string, src importer.Source, from string, dir importer.Directory) (*kitstore.DB, importer.Outcome, error) {
	t.Helper()
	db := kitDB(t, dataDir)
	s := importer.Settings{DataDir: dataDir, From: from, File: srcFile, Directory: dir}
	out, err := importer.Run(context.Background(), db, s, src, discard)
	return db, out, err
}

func runImport(t testing.TB, src importer.Source, from string) (*kitstore.DB, importer.Outcome, error) {
	t.Helper()
	return runImportIn(t, t.TempDir(), src, from, nil)
}

// checkOnly is migrate --import-check, with --directory when dir is set.
func checkOnly(t testing.TB, from string, dir importer.Directory) (string, error) {
	t.Helper()
	var out bytes.Buffer
	s := importer.Settings{DataDir: t.TempDir(), From: from, File: srcFile}
	if dir != nil {
		s.Directory = dir
	}
	err := importer.CheckOnly(context.Background(), s, legacy.New(), &out)
	return out.String(), err
}

func refusalCode(err error) string {
	if r := (*importer.Refusal)(nil); errors.As(err, &r) {
		return r.Code
	}
	return fmt.Sprintf("not a refusal: %v", err)
}

func scalar[T any](t testing.TB, db *sql.DB, query string, args ...any) T {
	t.Helper()
	var v T
	if err := db.QueryRow(query, args...).Scan(&v); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return v
}

// carried are the tenant tables Import copies, each from its legacy table (profiles from parents).
var carried = []string{
	"profiles", "one_time_tokens", "kids", "bottle_feeds", "bottle_feed_sources", "diapers", "meals", "pumping_sessions",
	"pumping_session_sides", "sleep_sessions", "nursing_sessions", "tummy_sessions", "growth_measurements",
	"vaccine_doses", "vaccine_dismissals", "symptoms", "medications", "medication_doses", "reminders",
	"reminder_deliveries", "push_subscriptions", "push_kid_optins", "ntfy_topics", "ntfy_kid_optins",
	"milestones_reached", "visits", "kid_modules",
}

// kitTables are the kit's tables an import writes besides the carried ones.
var kitTables = []string{"users", "identities", "directory_roles", "assignments", "grants", "sessions"}

// assertNothingWritten checks a refused import: no marker, and no row in a table Import writes.
func assertNothingWritten(t testing.TB, db *kitstore.DB) {
	t.Helper()
	r := db.Reader()
	if n := scalar[int](t, r, `SELECT count(*) FROM sqlite_schema WHERE name = 'tenantkit_import'`); n != 0 {
		t.Error("the marker table exists")
	}
	for _, table := range slices.Concat(carried, kitTables) {
		if n := scalar[int](t, r, `SELECT count(*) FROM `+table); n != 0 {
			t.Errorf("%s holds %d rows, want 0", table, n)
		}
	}
}

// columns lists table's columns in schema order, without a request's key, which only the kit's tables have.
func columns(t testing.TB, db *sql.DB, table string) []string {
	t.Helper()
	var out []string
	for _, r := range quoted(t, db, `SELECT name FROM pragma_table_info($1) WHERE name NOT IN ('request_key', 'request_hash') ORDER BY cid`, table) {
		out = append(out, r[0])
	}
	return out
}

// keyOf is table's primary key columns, in key order.
func keyOf(t testing.TB, db *sql.DB, table string) string {
	t.Helper()
	var out []string
	for _, r := range quoted(t, db, `SELECT name FROM pragma_table_info($1) WHERE pk > 0 ORDER BY pk`, table) {
		out = append(out, r[0])
	}
	return strings.Join(out, ", ")
}

// quoted returns every row of query as text: quote() in the query keeps each value's type as well as its bytes.
func quoted(t testing.TB, db *sql.DB, query string, args ...any) [][]string {
	t.Helper()
	rows, err := db.Query(query, args...)
	if err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	defer rows.Close()
	cols, _ := rows.Columns()
	var out [][]string
	for rows.Next() {
		row := make([]string, len(cols))
		ptrs := make([]any, len(cols))
		for i := range row {
			ptrs[i] = &row[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			t.Fatal(err)
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return out
}

// quotedCols is the named columns of every row of table, quoted, in order.
func quotedCols(t testing.TB, db *sql.DB, table string, cols []string, order string) [][]string {
	t.Helper()
	exprs := make([]string, len(cols))
	for i, c := range cols {
		exprs[i] = "quote(" + c + ")"
	}
	return quoted(t, db, fmt.Sprintf(`SELECT %s FROM %s ORDER BY %s`, strings.Join(exprs, ", "), table, order))
}

func openSource(t testing.TB, dir string) *sql.DB {
	t.Helper()
	w, r, err := sqlite.Open(context.Background(), filepath.Join(dir, srcFile))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = r.Close(); _ = w.Close() })
	return r
}

func sameRows(got, want [][]string) bool { return slices.EqualFunc(got, want, slices.Equal) }

func TestSchemaVersion12Identified(t *testing.T) {
	for _, f := range []string{emptyFixture, fullFixture, accountsFixture} {
		t.Run(filepath.Base(f), func(t *testing.T) {
			from := legacyCopy(t, f)
			// Phase 5b lesson 2: the line the runbook and scripts/import-smoke.sh quote byte for byte.
			out, err := checkOnly(t, from, nil)
			if err != nil || !strings.HasPrefix(out, "source schema_version 12\n") || !strings.HasSuffix(out, "problems: 0\n") {
				t.Fatalf("check: %v\n%s", err, out)
			}
			db, res, err := runImport(t, legacy.New(), from)
			if err != nil {
				t.Fatalf("import: %v %v", err, res.Problems)
			}
			var kind, value string
			if err := db.Reader().QueryRow(`SELECT source_kind, source_value FROM tenantkit_import`).Scan(&kind, &value); err != nil {
				t.Fatal(err)
			}
			if kind != "schema_version" || value != "12" {
				t.Errorf("marker %s %s, want schema_version 12", kind, value)
			}
		})
	}
}

func TestOtherSchemaRefused(t *testing.T) {
	version := func(v string) func(t *testing.T) string {
		return func(t *testing.T) string {
			dir := legacyCopy(t, fullFixture)
			tamper(t, dir, `UPDATE meta SET value = '`+v+`' WHERE key = 'schema_version'`)
			return dir
		}
	}
	cases := map[string]func(t *testing.T) string{
		"another service's database": func(t *testing.T) string {
			dir := t.TempDir()
			importertest.Legacy(t, filepath.Join(dir, srcFile), 3)
			return dir
		},
		"version 11":        version("11"),
		"version 13":        version("13"),
		"version 012":       version("012"),
		"version 12 spaced": version("12 "),
		"no schema_version": func(t *testing.T) string {
			dir := legacyCopy(t, fullFixture)
			tamper(t, dir, `DELETE FROM meta WHERE key = 'schema_version'`)
			return dir
		},
		"no meta": func(t *testing.T) string {
			dir := legacyCopy(t, fullFixture)
			tamper(t, dir, `DROP TABLE meta`)
			return dir
		},
	}
	for name, build := range cases {
		t.Run(name, func(t *testing.T) {
			from := build(t)
			if _, err := checkOnly(t, from, nil); refusalCode(err) != importer.CodeSourceUnknown {
				t.Errorf("check: %v, want %s", err, importer.CodeSourceUnknown)
			}
			db, _, err := runImport(t, legacy.New(), from)
			if refusalCode(err) != importer.CodeSourceUnknown {
				t.Fatalf("import: %v, want %s", err, importer.CodeSourceUnknown)
			}
			assertNothingWritten(t, db)
		})
	}
}

// notCarried are the legacy columns the kit keeps nowhere: kid_access.created_at and both secret_changed_at (OQ-8),
// sessions (OQ-4) and meta, whose schema_version identifies the source.
var notCarried = map[string][]string{
	"kid_access":       {"created_at"},
	"identities":       {"secret_changed_at"},
	"admin_identities": {"secret_changed_at"},
	"sessions": {"id", "token_hash", "kind", "parent_id", "admin_id", "created_at", "last_seen_at", "expires_at",
		"device_label", "reauth_at"},
	"meta": {"key", "value"},
}

// accountColumns are where the kit keeps each column of the legacy tables Import does not copy verbatim.
var accountColumns = map[string]map[string]string{
	"admins": {"id": "users.id", "username": "users.username", "created_at": "users.created_at", "updated_at": "users.updated_at"},
	"parents": {"id": "users.id profiles.user_id", "username": "users.username", "display_name": "profiles.display_name",
		"disabled": "users.disabled", "unit_weight": "profiles.unit_weight", "unit_length": "profiles.unit_length",
		"unit_volume": "profiles.unit_volume", "unit_temp": "profiles.unit_temp", "created_at": "users.created_at",
		"updated_at": "users.updated_at profiles.updated_at"},
	"identities": {"parent_id": "identities.user_id", "provider": "identities.issuer", "subject": "identities.subject",
		"secret_hash": "identities.secret_hash"},
	"admin_identities": {"admin_id": "identities.user_id", "provider": "identities.issuer", "subject": "identities.subject",
		"secret_hash": "identities.secret_hash"},
	"kid_access": {"kid_id": "grants.resource_id", "parent_id": "grants.user_id", "role": "grants.role"},
}

func TestImportCarriesEveryColumn(t *testing.T) {
	from := legacyCopy(t, fullFixture)
	db, out, err := runImport(t, legacy.New(), from)
	if err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	src, kit := openSource(t, from), db.Reader()

	// Every legacy column is carried verbatim, re-derived into an account table, or listed as not carried.
	verbatim := slices.DeleteFunc(slices.Clone(carried), func(n string) bool { return n == "profiles" })
	for _, table := range quoted(t, src, `SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name`) {
		name := table[0]
		for _, col := range columns(t, src, name) {
			switch {
			case slices.Contains(verbatim, name):
				if !slices.Contains(columns(t, kit, name), col) {
					t.Errorf("%s.%s: the kit's %s has no such column", name, col, name)
				}
			case accountColumns[name][col] != "":
			case slices.Contains(notCarried[name], col):
			default:
				t.Errorf("%s.%s is neither carried nor listed as not carried", name, col)
			}
		}
	}
	// The verbatim tables have exactly the legacy columns, and every row of every column.
	for _, name := range verbatim {
		cols := columns(t, kit, name)
		if want := columns(t, src, name); !slices.Equal(slices.Sorted(slices.Values(cols)), slices.Sorted(slices.Values(want))) {
			t.Errorf("%s: kit columns %v, legacy %v", name, cols, want)
			continue
		}
		key := keyOf(t, kit, name)
		got, want := quotedCols(t, kit, name, cols, key), quotedCols(t, src, name, cols, key)
		if len(want) == 0 || !sameRows(got, want) {
			t.Errorf("%s: the kit's rows differ from the legacy rows", name)
		}
		if out.Counts[name] != int64(len(want)) {
			t.Errorf("%s: counted %d, want %d", name, out.Counts[name], len(want))
		}
	}
	// profiles is parents' profile columns.
	if got, want := quoted(t, kit, `SELECT quote(user_id), quote(display_name), quote(unit_weight), quote(unit_length), quote(unit_volume),
		quote(unit_temp), quote(updated_at) FROM profiles ORDER BY user_id`),
		quoted(t, src, `SELECT quote(id), quote(display_name), quote(unit_weight), quote(unit_length), quote(unit_volume), quote(unit_temp),
		quote(updated_at) FROM parents ORDER BY id`); len(want) != 4 || !sameRows(got, want) {
		t.Errorf("profiles %v, want %v", got, want)
	}
	// users are the admins and the parents: ids kept, disabled and both instants carried; the full fixture renames no one.
	if got, want := quoted(t, kit, `SELECT quote(id), quote(username), quote(disabled), quote(created_at), quote(updated_at) FROM users ORDER BY id`),
		quoted(t, src, `SELECT quote(id), quote(username), quote(0), quote(created_at), quote(updated_at) FROM admins
		UNION ALL SELECT quote(id), quote(username), quote(disabled), quote(created_at), quote(updated_at) FROM parents ORDER BY 1`); len(want) != 5 || !sameRows(got, want) {
		t.Errorf("users %v, want %v", got, want)
	}
	// identities: the local one under its user id with the hash byte for byte, every other verbatim with no secret.
	legacyIdentities := `SELECT %[1]s AS user_id, provider, subject, secret_hash FROM %[2]s`
	both := fmt.Sprintf(legacyIdentities, "admin_id", "admin_identities") + " UNION ALL " + fmt.Sprintf(legacyIdentities, "parent_id", "identities")
	if got, want := quoted(t, kit, `SELECT quote(user_id), quote(subject), quote(secret_hash) FROM identities WHERE issuer = 'local' ORDER BY user_id`),
		quoted(t, src, `SELECT quote(user_id), quote(user_id), quote(secret_hash) FROM (`+both+`) WHERE provider = 'local' ORDER BY user_id`); len(want) != 3 || !sameRows(got, want) {
		t.Errorf("local identities %v, want %v", got, want)
	}
	if got, want := quoted(t, kit, `SELECT quote(user_id), quote(issuer), quote(subject), quote(secret_hash) FROM identities WHERE issuer <> 'local' ORDER BY user_id`),
		quoted(t, src, `SELECT quote(user_id), quote(provider), quote(subject), 'NULL' FROM (`+both+`) WHERE provider <> 'local' ORDER BY user_id`); len(want) != 3 || !sameRows(got, want) {
		t.Errorf("external identities %v, want %v", got, want)
	}
	// grants are kid_access, without its created_at.
	if got, want := quoted(t, kit, `SELECT quote(user_id), quote(resource_type), quote(resource_id), quote(role) FROM grants ORDER BY user_id, resource_id`),
		quoted(t, src, `SELECT quote(parent_id), quote('kid'), quote(kid_id), quote(role) FROM kid_access ORDER BY parent_id, kid_id`); len(want) != 4 || !sameRows(got, want) {
		t.Errorf("grants %v, want %v", got, want)
	}
	// Sessions are not carried (OQ-4): every parent signs in once more.
	if n := scalar[int](t, src, `SELECT count(*) FROM sessions`); n != 4 {
		t.Fatalf("the fixture has %d sessions, want 4", n)
	}
	if n := scalar[int](t, kit, `SELECT count(*) FROM sessions`); n != 0 {
		t.Errorf("%d kit sessions, want none", n)
	}
	for table, n := range map[string]int64{"users": 5, "identities": 6, "directory_roles": 3, "assignments": 2, "grants": 4} {
		if out.Counts[table] != n {
			t.Errorf("counted %d %s, want %d", out.Counts[table], table, n)
		}
	}
}

// tampering is the real importer with changes made inside the import's transaction, between Import and Check.
type tampering struct {
	importer.Source
	stmts []string
}

func (s tampering) Import(ctx context.Context, tx *sql.Tx, src *sql.DB) error {
	if err := s.Source.Import(ctx, tx, src); err != nil {
		return err
	}
	// A check constraint would stop a change Check must find; foreign keys wait for a commit that never comes.
	stmts := slices.Concat([]string{`PRAGMA ignore_check_constraints = ON`}, s.stmts, []string{`PRAGMA ignore_check_constraints = OFF`})
	for _, stmt := range stmts {
		if _, err := tx.ExecContext(ctx, stmt); err != nil {
			return fmt.Errorf("%s: %w", stmt, err)
		}
	}
	return nil
}

// columnChange changes one column of table's first row, keeping its storage class: text gains a character, an
// integer grows by one, a blob becomes another of its length.
func columnChange(table, col, typ string) string {
	set := map[string]string{
		"TEXT":    `COALESCE(%[1]s, '') || '~'`,
		"INTEGER": `COALESCE(%[1]s, 0) + 1`,
		"BLOB":    `zeroblob(length(%[1]s))`,
	}[typ]
	return fmt.Sprintf(`UPDATE %[1]s SET %[2]s = %[3]s WHERE rowid = (SELECT min(rowid) FROM %[1]s)`, table, col, fmt.Sprintf(set, col))
}

type invariant struct {
	name    string
	fixture string
	// written changes what Import wrote; source changes the legacy file before the import.
	written, source []string
	code, id        string
}

// tableInvariants change each carried column of each carried table's first row in the kit's copy, which its checksum catches,
// and delete that row, which its count catches.
func tableInvariants(t *testing.T) []invariant {
	kit := kitDB(t, t.TempDir()).Reader()
	var out []invariant
	for _, table := range carried {
		for _, c := range quoted(t, kit, `SELECT name, type FROM pragma_table_info($1) WHERE name NOT IN ('request_key', 'request_hash') ORDER BY cid`, table) {
			out = append(out, invariant{name: table + "." + c[0], fixture: fullFixture,
				written: []string{columnChange(table, c[0], c[1])}, code: "checksum", id: table})
		}
		out = append(out, invariant{name: table + " row", fixture: fullFixture,
			written: []string{fmt.Sprintf(`DELETE FROM %[1]s WHERE rowid = (SELECT min(rowid) FROM %[1]s)`, table)},
			code:    "count", id: table})
	}
	return out
}

func TestCheckFailsOnEachInvariant(t *testing.T) {
	cases := tableInvariants(t)
	cases = append(cases,
		invariant{name: "foreign key", fixture: fullFixture,
			written: []string{`INSERT INTO kid_modules VALUES ('gone', 'bottles', 1, 0)`}, code: "foreign_key", id: "kid_modules/gone/bottles"},
		// CheckUsers and CheckGrants, given what the source implies.
		invariant{name: "users.updated_at", fixture: accountsFixture,
			written: []string{`UPDATE users SET updated_at = updated_at + 1 WHERE id = '` + disabledSSOID + `'`}, code: "user", id: disabledSSOID},
		invariant{name: "users.created_at", fixture: accountsFixture,
			written: []string{`UPDATE users SET created_at = created_at + 1 WHERE id = '` + adminID + `'`}, code: "user", id: adminID},
		invariant{name: "users.disabled", fixture: accountsFixture,
			written: []string{`UPDATE users SET disabled = 0 WHERE id = '` + disabledLocalID + `'`}, code: "user", id: disabledLocalID},
		invariant{name: "users rename", fixture: accountsFixture,
			written: []string{`UPDATE users SET username = 'parent-local-2' WHERE id = '` + underscoreID + `'`}, code: "rename", id: underscoreID},
		invariant{name: "local hash", fixture: accountsFixture,
			written: []string{`UPDATE identities SET secret_hash = secret_hash || 'x' WHERE user_id = '` + adminID + `' AND issuer = 'local'`},
			code:    "identity", id: adminID},
		invariant{name: "local subject", fixture: accountsFixture,
			written: []string{`UPDATE identities SET subject = 'parent-local' WHERE user_id = '` + localID + `' AND issuer = 'local'`},
			code:    "identity", id: localID},
		invariant{name: "external identity", fixture: accountsFixture,
			written: []string{`UPDATE identities SET subject = 'sub-other' WHERE user_id = '` + ssoID + `'`}, code: "identity", id: ssoID},
		invariant{name: "directory role", fixture: accountsFixture,
			written: []string{`DELETE FROM directory_roles WHERE user_id = '` + dottedID + `'`}, code: "roles", id: dottedID},
		invariant{name: "disabled directory user's role", fixture: accountsFixture,
			written: []string{`INSERT INTO directory_roles (user_id, role) VALUES ('` + disabledSSOID + `', 'parent')`}, code: "roles", id: disabledSSOID},
		invariant{name: "assignment", fixture: accountsFixture,
			written: []string{`DELETE FROM assignments WHERE user_id = '` + caregiverID + `'`}, code: "roles", id: caregiverID},
		invariant{name: "hash parameters", fixture: accountsFixture,
			source: []string{`UPDATE identities SET secret_hash = replace(secret_hash, 'm=19456', 'm=65536') WHERE parent_id = '` + localID + `'`},
			code:   "hash", id: localID},
		invariant{name: "grant role", fixture: accountsFixture,
			written: []string{`UPDATE grants SET role = 'caregiver' WHERE user_id = '` + linkedID + `'`}, code: "grant", id: linkedID},
		invariant{name: "grant missing", fixture: accountsFixture,
			written: []string{`DELETE FROM grants WHERE user_id = '` + caregiverID + `'`}, code: "grant", id: caregiverID},
		// §8.3: every kid has an active guardian (enabled, holding parent without a conflict); the admin holds no grant.
		invariant{name: "guardian disabled", fixture: fullFixture,
			written: []string{`UPDATE users SET disabled = 1 WHERE id = '` + parentTwoID + `'`}, code: "guardian", id: "kids/" + kidTwoID},
		invariant{name: "guardian without parent", fixture: fullFixture,
			written: []string{`DELETE FROM assignments WHERE user_id = '` + parentTwoID + `'`}, code: "guardian", id: "kids/" + kidTwoID},
		invariant{name: "guardian conflicted", fixture: fullFixture,
			written: []string{`INSERT INTO assignments VALUES ('` + parentTwoID + `', 'admin')`}, code: "guardian", id: "kids/" + kidTwoID},
		invariant{name: "guardian downgraded", fixture: fullFixture,
			written: []string{`UPDATE grants SET role = 'caregiver' WHERE resource_id = '` + kidTwoID + `'`}, code: "guardian", id: "kids/" + kidTwoID},
		invariant{name: "admin grant", fixture: fullFixture,
			written: []string{`INSERT INTO grants VALUES ('` + fullAdminID + `', 'kid', '` + kidTwoID + `', 'caregiver')`},
			code:    "admin_grant", id: fullAdminID},
		invariant{name: "admin role on a grant holder", fixture: fullFixture,
			written: []string{`INSERT INTO assignments VALUES ('` + parentTwoID + `', 'admin')`}, code: "admin_grant", id: parentTwoID},
		// The source's own rows (PreFlight's rules, which Run never calls): Import leaves them out; Check names them.
		invariant{name: "source kid without an enabled guardian", fixture: fullFixture,
			source: []string{`UPDATE parents SET disabled = 1 WHERE id = '` + parentTwoID + `'`}, code: "guardian", id: "kids/" + kidTwoID},
		invariant{name: "source identity two users hold", fixture: fullFixture,
			source: []string{`INSERT INTO identities (parent_id, provider, subject) VALUES ('` + parentFourID + `', '` + fixtureIssuer + `', 'sub-admin')`},
			code:   "identity_taken", id: "identities/" + parentFourID},
		invariant{name: "source local identity without a secret", fixture: fullFixture,
			source: []string{`INSERT INTO identities (parent_id, provider, subject) VALUES ('` + parentThreeID + `', 'local', 'parent-three')`},
			code:   "local_identity", id: "identities/" + parentThreeID},
		invariant{name: "source second local identity", fixture: fullFixture,
			source: []string{`INSERT INTO identities (parent_id, provider, subject, secret_hash) SELECT parent_id, 'local', 'parent-two-again', secret_hash
				FROM identities WHERE parent_id = '` + parentTwoID + `' AND provider = 'local'`},
			code: "local_identity", id: "identities/" + parentTwoID},
		invariant{name: "source external identity with a secret", fixture: fullFixture,
			source: []string{`UPDATE identities SET secret_hash = 'x' WHERE parent_id = '` + parentThreeID + `'`},
			code:   "external_secret", id: "identities/" + parentThreeID},
		invariant{name: "source identity without a user", fixture: fullFixture,
			source: []string{`PRAGMA foreign_keys = OFF`, `INSERT INTO identities (parent_id, provider, subject) VALUES ('gone', '` + fixtureIssuer + `', 'sub-gone')`},
			code:   "foreign_key", id: "identities/gone"},
		invariant{name: "source grant to no parent", fixture: fullFixture,
			source: []string{`PRAGMA foreign_keys = OFF`, `INSERT INTO kid_access VALUES ('` + kidTwoID + `', 'gone', 'caregiver', 0)`},
			code:   "foreign_key", id: "kid_access/" + kidTwoID + "/gone"},
		invariant{name: "source grant to the admin", fixture: fullFixture,
			source: []string{`PRAGMA foreign_keys = OFF`, `INSERT INTO kid_access VALUES ('` + kidTwoID + `', '` + fullAdminID + `', 'caregiver', 0)`},
			code:   "admin_grant", id: "kid_access/" + kidTwoID + "/" + fullAdminID},
	)
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			from := legacyCopy(t, c.fixture)
			src := legacy.New()
			if c.source != nil {
				tamper(t, from, c.source...)
			}
			if c.written != nil {
				src = tampering{Source: src, stmts: c.written}
			}
			db, out, err := runImport(t, src, from)
			if refusalCode(err) != importer.CodeCheckFailed {
				t.Fatalf("import: %v, want %s", err, importer.CodeCheckFailed)
			}
			if !slices.Contains(out.Problems, importer.Problem{Code: c.code, ID: c.id}) {
				t.Errorf("problems %v, want %s %s", out.Problems, c.code, c.id)
			}
			assertNothingWritten(t, db)
		})
	}
}

// accountsNames are the accounts fixture's kit names (testdata/legacy/README.md "Kit name").
var accountsNames = map[string]string{
	adminID: "admin", linkedID: "parent-linked", localID: "parent-local", ssoID: "parent-sso", caregiverID: "parent-caregiver",
	invitedID: "parent-invited", disabledSSOID: "parent-disabled-sso", disabledLocalID: "parent-disabled-local",
	underscoreID: "parent-local-01a27b", dottedID: "dotted", dashID: "admin-01a27b",
}

func kitNames(t testing.TB, db *kitstore.DB) map[string]string {
	t.Helper()
	out := map[string]string{}
	for _, r := range quoted(t, db.Reader(), `SELECT id, username FROM users`) {
		out[r[0]] = r[1]
	}
	return out
}

func TestRenamesFollowDecision21(t *testing.T) {
	from := legacyCopy(t, accountsFixture)
	// --import-check prints each rename in import order: admins, then parents, each in rowid order.
	out, err := checkOnly(t, from, nil)
	want := "source schema_version 12\n" +
		"renamed: _parent-local -> parent-local-01a27b\n" +
		"renamed: .dotted -> dotted\n" +
		"renamed: -admin -> admin-01a27b\n" +
		"problems: 0\n"
	if err != nil || out != want {
		t.Fatalf("check: %v\nprinted:\n%s\nwant:\n%s", err, out, want)
	}
	db, res, err := runImport(t, legacy.New(), from)
	if err != nil {
		t.Fatalf("import: %v %v", err, res.Problems)
	}
	// Names the kit accepts are kept, then the rest renamed: -admin strips to the admin's name, so this parent takes
	// the first 6 of its id's [a-z0-9].
	if got := kitNames(t, db); fmt.Sprint(got) != fmt.Sprint(accountsNames) {
		t.Errorf("kit names %v, want %v", got, accountsNames)
	}

	t.Run("an admin is renamed against a parent's name", func(t *testing.T) {
		from := legacyCopy(t, accountsFixture)
		tamper(t, from, `UPDATE admins SET username = '.parent-sso' WHERE id = '`+adminID+`'`)
		db, _, err := runImport(t, legacy.New(), from)
		if err != nil {
			t.Fatal(err)
		}
		names := kitNames(t, db)
		// With the admin's name free, -admin strips to admin and keeps it.
		if names[adminID] != "parent-sso-01a27b" || names[ssoID] != "parent-sso" || names[dashID] != "admin" {
			t.Errorf("admin %q, parent-sso %q, -admin %q; want parent-sso-01a27b, parent-sso, admin",
				names[adminID], names[ssoID], names[dashID])
		}
	})
	// UUIDv7 ids written within 65 s share their first 8 [a-z0-9] (B3, 3202aa7): the rule resolves a second collision
	// with 8 characters and a third not at all, which refuses the import and names the user.
	t.Run("a second collision within one UUIDv7 prefix takes 8 characters", func(t *testing.T) {
		from := legacyCopy(t, accountsFixture)
		tamper(t, from, `UPDATE parents SET username = '.parent-local' WHERE id = '`+dottedID+`'`)
		db, _, err := runImport(t, legacy.New(), from)
		if err != nil {
			t.Fatal(err)
		}
		names := kitNames(t, db)
		if names[underscoreID] != "parent-local-01a27b" || names[dottedID] != "parent-local-01a27b1d" {
			t.Errorf("_parent-local %q, .parent-local %q; want parent-local-01a27b, parent-local-01a27b1d", names[underscoreID], names[dottedID])
		}
	})
	t.Run("a third collision within one UUIDv7 prefix is refused by id", func(t *testing.T) {
		from := legacyCopy(t, accountsFixture)
		tamper(t, from,
			`UPDATE parents SET username = '.parent-local' WHERE id = '`+dottedID+`'`,
			`UPDATE parents SET username = '-parent-local' WHERE id = '`+dashID+`'`)
		out, err := checkOnly(t, from, nil)
		if refusalCode(err) != importer.CodeCheckFailed || !strings.HasSuffix(out, "problems: 1\nrename "+dashID+"\n") {
			t.Errorf("check: %v\n%s", err, out)
		}
		db, _, err := runImport(t, legacy.New(), from)
		if refusalCode(err) != importer.CodeCheckFailed {
			t.Fatalf("import: %v, want %s", err, importer.CodeCheckFailed)
		}
		assertNothingWritten(t, db)
	})
	t.Run("a name the rule cannot resolve refuses the import", func(t *testing.T) {
		from := legacyCopy(t, accountsFixture)
		tamper(t, from, `UPDATE parents SET username = '___' WHERE id = '`+caregiverID+`'`)
		out, err := checkOnly(t, from, nil)
		if refusalCode(err) != importer.CodeCheckFailed || !strings.HasSuffix(out, "rename "+caregiverID+"\n") {
			t.Errorf("check: %v\n%s", err, out)
		}
		db, _, err := runImport(t, legacy.New(), from)
		if refusalCode(err) != importer.CodeCheckFailed {
			t.Fatalf("import: %v, want %s", err, importer.CodeCheckFailed)
		}
		assertNothingWritten(t, db)
	})
}

func TestLocalSubjectBecomesID(t *testing.T) {
	from := legacyCopy(t, accountsFixture)
	db, out, err := runImport(t, legacy.New(), from)
	if err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	src, kit := openSource(t, from), db.Reader()
	// The legacy local subject is the username; the kit's is the user id, and the hash is carried byte for byte.
	got := quoted(t, kit, `SELECT quote(user_id), quote(subject), quote(secret_hash) FROM identities WHERE issuer = 'local' ORDER BY user_id`)
	want := quoted(t, src, `SELECT quote(owner), quote(owner), quote(secret_hash) FROM (
		SELECT admin_id AS owner, provider, secret_hash FROM admin_identities UNION ALL SELECT parent_id, provider, secret_hash FROM identities)
		WHERE provider = 'local' ORDER BY owner`)
	if len(want) != 6 || !sameRows(got, want) {
		t.Errorf("local identities %v, want %v", got, want)
	}
	if n := scalar[int](t, kit, `SELECT count(*) FROM identities i JOIN users u ON u.id = i.user_id
		WHERE i.issuer = 'local' AND i.subject = u.username`); n != 0 {
		t.Errorf("%d local identities keep the username as subject", n)
	}
	// The carried hash proves the fixture password under the kit name; the result's subject is the id.
	auth := local.NewSource(db)
	for name, id := range map[string]string{"admin": adminID, "parent-local": localID, "parent-local-01a27b": underscoreID} {
		res, err := auth.Authenticate(context.Background(), name, fixturePassword)
		if err != nil || res.Subject != id {
			t.Errorf("%s signs in as %q (%v), want %s", name, res.Subject, err, id)
		}
	}
}

func TestIssuerMismatchRefused(t *testing.T) {
	for name, issuer := range map[string]string{
		"another provider":    "https://auth.other.example",
		"a trailing slash":    fixtureIssuer + "/",
		"no OIDC_ISSUER set":  "",
		"another letter case": "https://Auth.legacy.example",
	} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("OIDC_ISSUER", issuer)
			db, out, err := runImport(t, legacy.New(), legacyCopy(t, accountsFixture))
			if refusalCode(err) != importer.CodeCheckFailed {
				t.Fatalf("import: %v, want %s", err, importer.CodeCheckFailed)
			}
			var want []importer.Problem
			for _, id := range []string{adminID, linkedID, ssoID, disabledSSOID, dottedID} {
				want = append(want, importer.Problem{Code: "issuer", ID: id})
			}
			var got []importer.Problem
			for _, p := range out.Problems {
				if p.Code == "issuer" {
					got = append(got, p)
				}
			}
			if fmt.Sprint(got) != fmt.Sprint(want) {
				t.Errorf("issuer problems %v, want %v", got, want)
			}
			assertNothingWritten(t, db)
		})
	}
	// The empty fixture has no identity, so no issuer to compare.
	t.Setenv("OIDC_ISSUER", "")
	if _, _, err := runImport(t, legacy.New(), legacyCopy(t, emptyFixture)); err != nil {
		t.Errorf("empty without OIDC_ISSUER: %v", err)
	}
}

// stubDirectory answers every person as found, in sso_people and the tenant's group, with the roles answer gives the
// user (parent by default) under the entry entry gives, and records whom it was asked about. RoleSet is roles.yaml's,
// as *ldap.Directory's is.
type stubDirectory struct {
	roles  acl.RoleSet
	answer map[string][]string
	entry  map[string]string
	mu     sync.Mutex
	asked  []string
}

func (d *stubDirectory) RoleSet() acl.RoleSet        { return d.roles }
func (d *stubDirectory) Probe(context.Context) error { return nil }

func (d *stubDirectory) Resolve(_ context.Context, p ldap.Person) (ldap.Answer, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	d.asked = append(d.asked, p.UserID)
	got := d.answer[p.UserID]
	if got == nil {
		got = []string{"parent"}
	}
	entry := d.entry[p.UserID]
	if entry == "" {
		entry = "entry-" + p.UserID
	}
	return ldap.Answer{Found: true, EntryUUID: entry, UID: "uid-" + entry, InPeople: true, InTenant: true, Roles: got}, nil
}

func newStubDirectory(t testing.TB) *stubDirectory {
	return &stubDirectory{roles: roles(t), answer: map[string][]string{adminID: {"admin"}}}
}

func TestDisabledUsersGetNoDirectoryRoles(t *testing.T) {
	dir := newStubDirectory(t)
	db, out, err := runImportIn(t, t.TempDir(), legacy.New(), legacyCopy(t, accountsFixture), dir)
	if err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	r := db.Reader()
	// parent-disabled-sso is disabled with an SSO identity: no role at all, resolved again before re-enabling (§7.2).
	want := [][]string{{adminID, "admin"}, {linkedID, "parent"}, {ssoID, "parent"}, {dottedID, "parent"}}
	slices.SortFunc(want, func(a, b []string) int { return strings.Compare(a[0], b[0]) })
	if got := quoted(t, r, `SELECT user_id, role FROM directory_roles ORDER BY user_id`); !sameRows(got, want) {
		t.Errorf("directory_roles %v, want %v", got, want)
	}
	if n := scalar[int](t, r, `SELECT count(*) FROM directory_roles WHERE user_id = $1`, disabledSSOID) +
		scalar[int](t, r, `SELECT count(*) FROM assignments WHERE user_id = $1`, disabledSSOID); n != 0 {
		t.Errorf("parent-disabled-sso holds %d roles, want none", n)
	}
	// A user with no SSO identity holds parent by assignment, disabled or not (5a OQ-19): parent-disabled-local keeps it.
	want = nil
	for _, id := range []string{localID, caregiverID, invitedID, disabledLocalID, underscoreID, dashID} {
		want = append(want, []string{id, "parent"})
	}
	if got := quoted(t, r, `SELECT user_id, role FROM assignments ORDER BY user_id`); !sameRows(got, want) {
		t.Errorf("assignments %v, want %v", got, want)
	}
	// The directory pre-flight resolves only the enabled SSO users, and records each check.
	slices.Sort(dir.asked)
	if fmt.Sprint(dir.asked) != fmt.Sprint([]string{adminID, linkedID, ssoID, dottedID}) {
		t.Errorf("the directory was asked about %v, want the admin, parent-linked, parent-sso and .dotted", dir.asked)
	}
	if n := scalar[int](t, r, `SELECT count(*) FROM users WHERE checked_at IS NOT NULL`); n != 4 {
		t.Errorf("%d users checked, want 4", n)
	}
}

func TestNeverRedeemedParentHoldsParent(t *testing.T) {
	db, out, err := runImport(t, legacy.New(), legacyCopy(t, accountsFixture))
	if err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	ctx := context.Background()
	if n := scalar[int](t, db.Reader(), `SELECT count(*) FROM identities WHERE user_id = $1`, invitedID); n != 0 {
		t.Fatalf("parent-invited has %d identities, want none", n)
	}
	held, err := acl.UserRoles(ctx, db, invitedID)
	if err != nil || !slices.Equal(held, []string{"parent"}) {
		t.Errorf("parent-invited holds %v (%v), want parent", held, err)
	}
	// Kid B's active guardians, as the store's last-guardian rule counts them: parent-invited stays one, as today.
	tx, err := db.Writer().BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = tx.Rollback() }()
	holders, err := acl.ActiveHolders(ctx, tx, roles(t), "kid", kidBID, "guardian", time.Now())
	want := []string{ssoID, invitedID}
	slices.Sort(want)
	if err != nil || !slices.Equal(holders, want) {
		t.Errorf("Kid B's active guardians %v (%v), want parent-sso and parent-invited", holders, err)
	}
}

func TestAdminHoldingGrantRefused(t *testing.T) {
	from := legacyCopy(t, accountsFixture)
	// Today's schema refuses it by foreign key (kid_access.parent_id references parents); a legacy writer without one.
	tamper(t, from, `PRAGMA foreign_keys = OFF`, `INSERT INTO kid_access VALUES ('`+kidAID+`', '`+adminID+`', 'caregiver', 0)`)
	out, err := checkOnly(t, from, nil)
	if refusalCode(err) != importer.CodeCheckFailed || !strings.Contains(out, "\nadmin_grant kid_access/"+kidAID+"/"+adminID+"\n") {
		t.Errorf("check: %v\n%s", err, out)
	}
	db, res, err := runImport(t, legacy.New(), from)
	if refusalCode(err) != importer.CodeCheckFailed {
		t.Fatalf("import: %v, want %s", err, importer.CodeCheckFailed)
	}
	// Check names the grant the source holds, and the admin holding it once imported.
	for _, p := range []importer.Problem{{Code: "admin_grant", ID: "kid_access/" + kidAID + "/" + adminID}, {Code: "admin_grant", ID: adminID}} {
		if !slices.Contains(res.Problems, p) {
			t.Errorf("problems %v, want %v", res.Problems, p)
		}
	}
	assertNothingWritten(t, db)
}

func TestConflictedPersonRefusedByPreFlight(t *testing.T) {
	// The admin and parent-linked are one directory person in both role groups (OQ-13 wants two persons).
	dir := func() *stubDirectory {
		d := newStubDirectory(t)
		d.answer[adminID], d.answer[linkedID] = []string{"admin", "parent"}, []string{"admin", "parent"}
		d.entry = map[string]string{adminID: "entry-one-person", linkedID: "entry-one-person"}
		return d
	}
	from := legacyCopy(t, accountsFixture)
	out, err := checkOnly(t, from, dir())
	if refusalCode(err) != importer.CodeDirectoryMismatch {
		t.Errorf("check: %v, want %s", err, importer.CodeDirectoryMismatch)
	}
	pre, post, _ := strings.Cut(out, "directory pre-flight\n")
	if !strings.HasSuffix(pre, "problems: 0\n") ||
		!strings.HasSuffix(post, "problems: 2\ndirectory_conflict "+adminID+"\ndirectory_conflict "+linkedID+"\n") {
		t.Errorf("printed:\n%s", out)
	}
	db, res, err := runImportIn(t, t.TempDir(), legacy.New(), from, dir())
	if refusalCode(err) != importer.CodeDirectoryMismatch {
		t.Fatalf("import: %v, want %s", err, importer.CodeDirectoryMismatch)
	}
	want := []importer.Problem{{Code: "directory_conflict", ID: adminID}, {Code: "directory_conflict", ID: linkedID}}
	if fmt.Sprint(res.Problems) != fmt.Sprint(want) {
		t.Errorf("problems %v, want %v", res.Problems, want)
	}
	assertNothingWritten(t, db)

	// A guardian the directory gives only admin: not the role the source implied.
	d := newStubDirectory(t)
	d.answer[ssoID] = []string{"admin"}
	db, res, err = runImportIn(t, t.TempDir(), legacy.New(), legacyCopy(t, accountsFixture), d)
	if refusalCode(err) != importer.CodeDirectoryMismatch {
		t.Fatalf("import: %v, want %s", err, importer.CodeDirectoryMismatch)
	}
	if want := []importer.Problem{{Code: "directory_role", ID: ssoID}}; fmt.Sprint(res.Problems) != fmt.Sprint(want) {
		t.Errorf("problems %v, want %v", res.Problems, want)
	}
	assertNothingWritten(t, db)
}
