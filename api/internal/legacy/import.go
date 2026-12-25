// Package legacy holds happybabytracker's one-time import from the database it replaces (schema_version 12); serve runs
// it when IMPORT_FROM is set.
package legacy

import (
	"bytes"
	"cmp"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/binary"
	"encoding/hex"
	"fmt"
	"io"
	"math"
	"os"
	"slices"
	"strconv"
	"strings"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/identity"
	"github.com/davcs86/homelab-tenant-kit/go/importer"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// schemaVersion is the only legacy meta.schema_version imported (store/legacy, migrations 0001 to 0012).
const schemaVersion = "12"

// resourceKid is the grants' resource type of a kid (roles.yaml resource_types).
const resourceKid = "kid"

// table is one tenant table Import copies row for row from a legacy table; rename maps a kit column to its legacy
// column where the names differ. The kit's columns, in schema order, are the ones copied and compared.
type table struct {
	name, source string
	rename       map[string]string
}

// carried are the tenant tables of migrations/0001_happybabytracker.sql: profiles from parents, the rest verbatim.
// kid_access goes to the kit's grants, the accounts to its users and identities; sessions and meta are not carried.
var carried = []table{
	{name: "profiles", source: "parents", rename: map[string]string{"user_id": "id"}},
	{name: "one_time_tokens"}, {name: "kids"}, {name: "bottle_feeds"}, {name: "bottle_feed_sources"}, {name: "diapers"},
	{name: "meals"}, {name: "pumping_sessions"}, {name: "pumping_session_sides"}, {name: "sleep_sessions"},
	{name: "nursing_sessions"}, {name: "tummy_sessions"}, {name: "growth_measurements"}, {name: "vaccine_doses"},
	{name: "vaccine_dismissals"}, {name: "symptoms"}, {name: "medications"}, {name: "medication_doses"},
	{name: "reminders"}, {name: "reminder_deliveries"}, {name: "push_subscriptions"}, {name: "push_kid_optins"},
	{name: "ntfy_topics"}, {name: "ntfy_kid_optins"}, {name: "milestones_reached"}, {name: "visits"},
	{name: "kid_modules"},
}

func (t table) from() string { return cmp.Or(t.source, t.name) }

// shape is a carried table's kit columns, its legacy columns in the same order, and both keys.
type shape struct {
	kit, src, kitKey, srcKey []string
}

// shapeOf reads t's columns and primary key from the kit's schema through tx, without the key of the request that added
// an entry (0002_request_keys): the legacy service kept none.
func (t table) shapeOf(ctx context.Context, tx *sql.Tx) (shape, error) {
	rows, err := tx.QueryContext(ctx, `SELECT name, pk FROM pragma_table_info($1) WHERE name NOT IN ('request_key', 'request_hash', 'outcome_key', 'outcome_hash') ORDER BY cid`, t.name)
	if err != nil {
		return shape{}, fmt.Errorf("legacy: read %s: %w", t.name, err)
	}
	defer rows.Close()
	var s shape
	var pks []int
	for rows.Next() {
		var col string
		var pk int
		if err := rows.Scan(&col, &pk); err != nil {
			return shape{}, fmt.Errorf("legacy: read %s: %w", t.name, err)
		}
		s.kit = append(s.kit, col)
		s.src = append(s.src, cmp.Or(t.rename[col], col))
		pks = append(pks, pk)
	}
	if err := rows.Err(); err != nil {
		return shape{}, fmt.Errorf("legacy: read %s: %w", t.name, err)
	}
	for n := 1; slices.Contains(pks, n); n++ {
		i := slices.Index(pks, n)
		s.kitKey, s.srcKey = append(s.kitKey, s.kit[i]), append(s.srcKey, s.src[i])
	}
	if len(s.kit) == 0 || len(s.kitKey) == 0 {
		return shape{}, fmt.Errorf("legacy: the kit has no table %s with a primary key", t.name)
	}
	return s, nil
}

func (s shape) kitQuery(t table) string {
	return fmt.Sprintf(`SELECT %s FROM %s ORDER BY %s`, strings.Join(s.kit, ", "), t.name, strings.Join(s.kitKey, ", "))
}

func (s shape) srcQuery(t table) string {
	return fmt.Sprintf(`SELECT %s FROM %s ORDER BY %s`, strings.Join(s.src, ", "), t.from(), strings.Join(s.srcKey, ", "))
}

// New returns the importer serve and migrate --import run. Imported identities are held to the API's OIDC_ISSUER
// (5a OQ-20), which serve reads from the same environment.
func New() importer.Source { return source{issuer: os.Getenv("OIDC_ISSUER")} }

type source struct{ issuer string }

var _ importer.UserSource = source{}

// Identify accepts a source whose meta.schema_version is the text 12.
func (source) Identify(ctx context.Context, src *sql.DB) (importer.SourceID, error) {
	var version any
	err := src.QueryRowContext(ctx, `SELECT value FROM meta WHERE key = 'schema_version'`).Scan(&version)
	if v, ok := version.(string); err != nil || !ok || v != schemaVersion {
		return importer.SourceID{}, &importer.Refusal{Code: importer.CodeSourceUnknown}
	}
	return importer.SourceID{Kind: "schema_version", Value: schemaVersion}, nil
}

type querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// eachRow calls fn on query's rows, one row in memory at a time; v is reused between rows.
func eachRow(ctx context.Context, db querier, query string, fn func(v []any) error, args ...any) error {
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return fmt.Errorf("legacy: %w", err)
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return fmt.Errorf("legacy: %w", err)
	}
	v := make([]any, len(cols))
	dest := make([]any, len(cols))
	for i := range v {
		dest[i] = &v[i]
	}
	for rows.Next() {
		if err := rows.Scan(dest...); err != nil {
			return fmt.Errorf("legacy: %w", err)
		}
		if err := fn(v); err != nil {
			return err
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("legacy: %w", err)
	}
	return nil
}

// rowID is <table>/<key values>: ids and enumerated names only, never content.
func rowID(table string, key ...any) string {
	parts := []string{table}
	for _, k := range key {
		switch k := k.(type) {
		case []byte:
			parts = append(parts, hex.EncodeToString(k))
		default:
			parts = append(parts, fmt.Sprint(k))
		}
	}
	return strings.Join(parts, "/")
}

// accounts are the source's users as the kit imports them, in rename order (admins, then parents, each by rowid), with
// the problems of rows today's store would not have written.
type accounts struct {
	users    []importer.ImportedUser
	admins   map[string]bool
	problems []importer.Problem
}

// readAccounts reads admins, parents and both identity tables. A local identity becomes the user's password hash, any
// other an external identity; an identity row with a problem is left out, for Check to name.
func readAccounts(ctx context.Context, src *sql.DB) (accounts, error) {
	a := accounts{admins: map[string]bool{}}
	index := map[string]int{}
	add := func(u importer.ImportedUser) {
		index[u.ID] = len(a.users)
		a.users = append(a.users, u)
	}
	err := eachRow(ctx, src, `SELECT id, username, created_at, updated_at FROM admins ORDER BY rowid`, func(v []any) error {
		a.admins[v[0].(string)] = true
		add(importer.ImportedUser{ID: v[0].(string), Username: v[1].(string), CreatedAt: v[2].(int64), UpdatedAt: v[3].(int64),
			Role: store.RoleAdmin})
		return nil
	})
	if err != nil {
		return a, err
	}
	err = eachRow(ctx, src, `SELECT id, username, disabled, created_at, updated_at FROM parents ORDER BY rowid`, func(v []any) error {
		add(importer.ImportedUser{ID: v[0].(string), Username: v[1].(string), Disabled: v[2].(int64) != 0,
			CreatedAt: v[3].(int64), UpdatedAt: v[4].(int64), Role: store.RoleParent})
		return nil
	})
	if err != nil {
		return a, err
	}
	// pairTaken (store/identities.go at schema 12): one non-local (provider, subject) across admins and parents.
	pairs := map[[2]string]bool{}
	for _, it := range []struct{ table, owner string }{{"admin_identities", "admin_id"}, {"identities", "parent_id"}} {
		query := fmt.Sprintf(`SELECT %s, provider, subject, secret_hash FROM %s ORDER BY rowid`, it.owner, it.table)
		err := eachRow(ctx, src, query, func(v []any) error {
			owner, provider, subject := v[0].(string), v[1].(string), v[2].(string)
			secret, _ := v[3].(string)
			i, ok := index[owner]
			if ok && a.admins[owner] != (it.table == "admin_identities") {
				ok = false
			}
			code := ""
			switch {
			case !ok:
				code = "foreign_key"
			case provider == identity.LocalIssuer && (secret == "" || a.users[i].PasswordHash != ""):
				code = "local_identity"
			case provider != identity.LocalIssuer && v[3] != nil:
				code = "external_secret"
			case provider != identity.LocalIssuer && pairs[[2]string{provider, subject}]:
				code = "identity_taken"
			}
			if code != "" {
				a.problems = append(a.problems, importer.Problem{Code: code, ID: rowID(it.table, owner)})
				return nil
			}
			if provider == identity.LocalIssuer {
				a.users[i].PasswordHash = secret
				return nil
			}
			pairs[[2]string{provider, subject}] = true
			a.users[i].External = append(a.users[i].External, importer.ExternalIdentity{Issuer: provider, Subject: subject})
			return nil
		})
		if err != nil {
			return a, err
		}
	}
	return a, nil
}

// readGrants returns kid_access as the kit's grants; kid_access.created_at is not carried (OQ-8).
func readGrants(ctx context.Context, src *sql.DB) ([]importer.ImportedGrant, error) {
	var out []importer.ImportedGrant
	err := eachRow(ctx, src, `SELECT parent_id, kid_id, role FROM kid_access ORDER BY kid_id, parent_id`, func(v []any) error {
		out = append(out, importer.ImportedGrant{UserID: v[0].(string), ResourceType: resourceKid, ResourceID: v[1].(string),
			Role: v[2].(string)})
		return nil
	})
	return out, err
}

// PreFlight returns, by id, the source rows today's code would not have written: an identity whose owner is missing,
// a second or empty local identity, an external identity with a secret, a non-local identity two users hold, a grant
// to the admin or to no parent, and a kid without an enabled guardian. The tables are STRICT, so no type is checked.
func (source) PreFlight(ctx context.Context, src *sql.DB) ([]importer.Problem, error) {
	a, err := readAccounts(ctx, src)
	if err != nil {
		return nil, err
	}
	problems := a.problems
	err = eachRow(ctx, src, `SELECT k.kid_id, k.parent_id FROM kid_access k
		WHERE NOT EXISTS (SELECT 1 FROM parents p WHERE p.id = k.parent_id) ORDER BY k.kid_id, k.parent_id`, func(v []any) error {
		code := "foreign_key"
		if a.admins[v[1].(string)] {
			code = "admin_grant"
		}
		problems = append(problems, importer.Problem{Code: code, ID: rowID("kid_access", v...)})
		return nil
	})
	if err != nil {
		return nil, err
	}
	err = eachRow(ctx, src, `SELECT id FROM kids k WHERE NOT EXISTS (SELECT 1 FROM kid_access g JOIN parents p ON p.id = g.parent_id
		WHERE g.kid_id = k.id AND g.role = $1 AND p.disabled = 0) ORDER BY id`, func(v []any) error {
		problems = append(problems, importer.Problem{Code: "guardian", ID: rowID("kids", v...)})
		return nil
	}, string(model.RoleGuardian))
	return problems, err
}

// Users are the source's users as Import hands them to the kit, for the directory pre-flight.
func (source) Users(ctx context.Context, src *sql.DB) ([]importer.ImportedUser, error) {
	a, err := readAccounts(ctx, src)
	return a.users, err
}

// Import copies the tenant tables (foreign keys wait for commit, so Check can name a broken one by id), then the users
// through the kit's ImportUsers, then kid_access through ImportGrants.
func (s source) Import(ctx context.Context, tx *sql.Tx, src *sql.DB) error {
	if _, err := tx.ExecContext(ctx, `PRAGMA defer_foreign_keys = ON`); err != nil {
		return fmt.Errorf("legacy: %w", err)
	}
	for _, t := range carried {
		if err := copyTable(ctx, tx, src, t); err != nil {
			return err
		}
	}
	a, err := readAccounts(ctx, src)
	if err != nil {
		return err
	}
	// The renames are the host terminal's: the kit's Run prints them, and CheckUsers re-derives each one.
	if _, err := importer.ImportUsers(ctx, tx, a.users, importer.UserOptions{OIDCIssuer: s.issuer}); err != nil {
		return err
	}
	grants, err := readGrants(ctx, src)
	if err != nil {
		return err
	}
	return importer.ImportGrants(ctx, tx, grants)
}

func copyTable(ctx context.Context, tx *sql.Tx, src *sql.DB, t table) error {
	s, err := t.shapeOf(ctx, tx)
	if err != nil {
		return err
	}
	marks := make([]string, len(s.kit))
	for i := range marks {
		marks[i] = "$" + strconv.Itoa(i+1)
	}
	ins, err := tx.PrepareContext(ctx, fmt.Sprintf(`INSERT INTO %s (%s) VALUES (%s)`, t.name, strings.Join(s.kit, ", "), strings.Join(marks, ", ")))
	if err != nil {
		return fmt.Errorf("legacy: import %s: %w", t.name, err)
	}
	defer ins.Close()
	return eachRow(ctx, src, s.srcQuery(t), func(v []any) error {
		if _, err := ins.ExecContext(ctx, v...); err != nil {
			return fmt.Errorf("legacy: import %s: %w", t.name, err)
		}
		return nil
	})
}

// Check holds what Import wrote to the source: each carried table's count and SHA-256 over every column in key order;
// the foreign keys; PreFlight's rules (Run never calls PreFlight); CheckUsers and CheckGrants; and the invariants of
// spec §8.3: every kid has an active guardian, and the admin holds no grant (CheckUsers holds every issuer to OIDC_ISSUER).
func (s source) Check(ctx context.Context, tx *sql.Tx, src *sql.DB) (importer.Counts, []importer.Problem, error) {
	counts := importer.Counts{}
	var problems []importer.Problem
	seen := map[importer.Problem]bool{}
	add := func(ps ...importer.Problem) {
		for _, p := range ps {
			if !seen[p] {
				seen[p] = true
				problems = append(problems, p)
			}
		}
	}
	for _, t := range carried {
		sh, err := t.shapeOf(ctx, tx)
		if err != nil {
			return nil, nil, err
		}
		var n [2]int64
		var sums [2][]byte
		for i, side := range []struct {
			db    querier
			query string
		}{{src, sh.srcQuery(t)}, {tx, sh.kitQuery(t)}} {
			h := sha256.New()
			err := eachRow(ctx, side.db, side.query, func(v []any) error {
				n[i]++
				writeRow(h, v)
				return nil
			})
			if err != nil {
				return nil, nil, err
			}
			sums[i] = h.Sum(nil)
		}
		counts[t.name] = n[1]
		if n[0] != n[1] {
			add(importer.Problem{Code: "count", ID: t.name})
		}
		if !bytes.Equal(sums[0], sums[1]) {
			add(importer.Problem{Code: "checksum", ID: t.name})
		}
	}
	fks, err := foreignKeys(ctx, tx)
	if err != nil {
		return nil, nil, err
	}
	add(fks...)
	pre, err := s.PreFlight(ctx, src)
	if err != nil {
		return nil, nil, err
	}
	add(pre...)

	a, err := readAccounts(ctx, src)
	if err != nil {
		return nil, nil, err
	}
	userCounts, userProblems, err := importer.CheckUsers(ctx, tx, a.users, importer.UserOptions{OIDCIssuer: s.issuer})
	if err != nil {
		return nil, nil, err
	}
	grants, err := readGrants(ctx, src)
	if err != nil {
		return nil, nil, err
	}
	grantCounts, grantProblems, err := importer.CheckGrants(ctx, tx, grants)
	if err != nil {
		return nil, nil, err
	}
	for _, c := range []importer.Counts{userCounts, grantCounts} {
		for k, v := range c {
			counts[k] = v
		}
	}
	add(userProblems...)
	add(grantProblems...)
	invariants, err := checkInvariants(ctx, tx, a.admins)
	if err != nil {
		return nil, nil, err
	}
	add(invariants...)
	return counts, problems, nil
}

// foreignKeys are the kit's rows a foreign key refuses at commit, by table and key.
func foreignKeys(ctx context.Context, tx *sql.Tx) ([]importer.Problem, error) {
	type violation struct {
		table string
		rowid int64
	}
	var found []violation
	err := eachRow(ctx, tx, `SELECT "table", rowid FROM pragma_foreign_key_check`, func(v []any) error {
		found = append(found, violation{v[0].(string), v[1].(int64)})
		return nil
	})
	if err != nil {
		return nil, err
	}
	var out []importer.Problem
	for _, f := range found {
		var key []string
		err := eachRow(ctx, tx, `SELECT name FROM pragma_table_info($1) WHERE pk > 0 ORDER BY pk`, func(v []any) error {
			key = append(key, v[0].(string))
			return nil
		}, f.table)
		if err != nil {
			return nil, err
		}
		if len(key) == 0 {
			key = []string{"rowid"}
		}
		err = eachRow(ctx, tx, fmt.Sprintf(`SELECT %s FROM %s WHERE rowid = $1`, strings.Join(key, ", "), f.table), func(v []any) error {
			out = append(out, importer.Problem{Code: "foreign_key", ID: rowID(f.table, v...)})
			return nil
		}, f.rowid)
		if err != nil {
			return nil, err
		}
	}
	return out, nil
}

// checkInvariants are spec §8.3's, read through tx: every kid has an active guardian, counted as acl.ActiveHolders
// counts at the marker's time, when no imported directory user is past its bound; and no admin holds a grant.
func checkInvariants(ctx context.Context, tx *sql.Tx, admins map[string]bool) ([]importer.Problem, error) {
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		return nil, fmt.Errorf("legacy: %w", err)
	}
	var kids []string
	if err := eachRow(ctx, tx, `SELECT id FROM kids ORDER BY id`, func(v []any) error {
		kids = append(kids, v[0].(string))
		return nil
	}); err != nil {
		return nil, err
	}
	type grant struct{ user, kid, role string }
	var grants []grant
	var users []string
	if err := eachRow(ctx, tx, `SELECT g.user_id, g.resource_id, g.role, u.disabled FROM grants g JOIN users u ON u.id = g.user_id
		WHERE g.resource_type = $1 ORDER BY g.user_id, g.resource_id`, func(v []any) error {
		if v[3].(int64) == 0 {
			grants = append(grants, grant{v[0].(string), v[1].(string), v[2].(string)})
		}
		if u := v[0].(string); !slices.Contains(users, u) {
			users = append(users, u)
		}
		return nil
	}, resourceKid); err != nil {
		return nil, err
	}
	var out []importer.Problem
	active := map[string]bool{}
	for _, u := range users {
		held, err := acl.UserRolesTx(ctx, tx, u)
		if err != nil {
			return nil, err
		}
		if admins[u] || slices.Contains(held, store.RoleAdmin) {
			out = append(out, importer.Problem{Code: "admin_grant", ID: u})
		}
		conflict, err := roles.Conflicted(ctx, tx, u, held)
		if err != nil {
			return nil, err
		}
		active[u] = !conflict && slices.Contains(roles.Effective(held), store.RoleParent)
	}
	for _, kid := range kids {
		if !slices.ContainsFunc(grants, func(g grant) bool {
			return g.kid == kid && g.role == string(model.RoleGuardian) && active[g.user]
		}) {
			out = append(out, importer.Problem{Code: "guardian", ID: rowID("kids", kid)})
		}
	}
	return out, nil
}

// writeRow writes each value with its storage class and length, so that no two different rows write the same bytes.
func writeRow(w io.Writer, v []any) {
	for _, x := range v {
		var b []byte
		switch x := x.(type) {
		case nil:
			_, _ = w.Write([]byte{'n'})
			continue
		case int64:
			_, _ = w.Write([]byte{'i'})
			b = strconv.AppendInt(nil, x, 10)
		case float64:
			_, _ = w.Write([]byte{'r'})
			b = binary.BigEndian.AppendUint64(nil, math.Float64bits(x))
		case string:
			_, _ = w.Write([]byte{'t'})
			b = []byte(x)
		case []byte:
			_, _ = w.Write([]byte{'b'})
			b = x
		default:
			_, _ = fmt.Fprintf(w, "?%T", x)
		}
		_, _ = w.Write(binary.BigEndian.AppendUint64(nil, uint64(len(b))))
		_, _ = w.Write(b)
	}
}
