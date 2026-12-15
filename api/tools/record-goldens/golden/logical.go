package golden

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"fmt"
	"regexp"
	"strings"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	_ "modernc.org/sqlite"
)

// NtfyPrefix is the topic prefix of every fixture ntfy topic.
const NtfyPrefix = "hbt"

var ntfyTopicRE = regexp.MustCompile(fmt.Sprintf(`^%s-[0-9A-Za-z]{%d}$`, NtfyPrefix, constants.NtfyTopicRandomLen))

// The values two writes of one fixture do not share, and what LogicalSum puts in their place once each is checked.
const (
	hashMask  = "<argon2id>"   // argon2id salts are random: each hash must verify FixturePassword
	topicMask = "<ntfy-topic>" // the store draws topics from crypto/rand: each must be NtfyPrefix-<22 base62>
)

// LogicalSum is the SHA-256 of Dump(path).
func LogicalSum(path string) (string, error) {
	d, err := Dump(path)
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(d)
	return hex.EncodeToString(sum[:]), nil
}

// Dump is a canonical text of a SQLite file: sqlite_master's rows, then every table's rows in rowid order, each value
// typed. Password hashes and ntfy topics are checked and masked, then every UUID is numbered by NormaliseIDs.
func Dump(path string) ([]byte, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&immutable=1")
	if err != nil {
		return nil, err
	}
	defer db.Close()
	var b strings.Builder
	var names []string
	rows, err := db.Query(`SELECT type, name, tbl_name, COALESCE(sql, '') FROM sqlite_master ORDER BY type, name`)
	if err != nil {
		return nil, err
	}
	for rows.Next() {
		var typ, name, tbl, ddl string
		if err := rows.Scan(&typ, &name, &tbl, &ddl); err != nil {
			rows.Close()
			return nil, err
		}
		fmt.Fprintf(&b, "master %q %q %q %q\n", typ, name, tbl, ddl)
		if typ == "table" && !strings.HasPrefix(name, "sqlite_") {
			names = append(names, name)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for _, t := range names {
		fmt.Fprintf(&b, "table %q\n", t)
		if err := dumpTable(db, t, &b); err != nil {
			return nil, fmt.Errorf("%s: %w", t, err)
		}
	}
	return NormaliseIDs([]byte(b.String())), nil
}

func dumpTable(db *sql.DB, t string, b *strings.Builder) error {
	rows, err := db.Query(`SELECT * FROM "` + t + `" ORDER BY rowid`)
	if err != nil {
		return err
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return err
	}
	for rows.Next() {
		vals := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			return err
		}
		for i, c := range cols {
			v, err := mask(t, c, vals[i])
			if err != nil {
				return err
			}
			fmt.Fprintf(b, "%s=%s ", c, typed(v))
		}
		b.WriteString("\n")
	}
	return rows.Err()
}

func mask(table, col string, v any) (any, error) {
	switch {
	case (table == "identities" || table == "admin_identities") && col == "secret_hash" && v != nil:
		s, ok := v.(string)
		if !ok || !strings.HasPrefix(s, "$argon2id$") || !auth.VerifyPassword(s, FixturePassword) {
			return nil, fmt.Errorf("%s.secret_hash does not verify the fixture password", table)
		}
		return hashMask, nil
	case table == "ntfy_topics" && col == "topic":
		s, ok := v.(string)
		if !ok || !ntfyTopicRE.MatchString(s) {
			return nil, fmt.Errorf("ntfy_topics.topic is not %s-<%d base62>", NtfyPrefix, constants.NtfyTopicRandomLen)
		}
		return topicMask, nil
	}
	return v, nil
}

func typed(v any) string {
	switch x := v.(type) {
	case nil:
		return "null"
	case int64:
		return fmt.Sprintf("int:%d", x)
	case float64:
		return fmt.Sprintf("real:%v", x)
	case string:
		return fmt.Sprintf("text:%q", x)
	case []byte:
		return "blob:" + hex.EncodeToString(x)
	}
	return fmt.Sprintf("other:%T:%v", v, v)
}
