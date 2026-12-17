package testmap

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"os/exec"
	"path"
	"regexp"
	"slices"
	"strings"
	"testing"
)

const (
	root    = "../../.."
	mapFile = root + "/docs/test-map.md"
	// legacyTests and legacySum are eed1177's Go Test functions: the count, and the SHA-256 of their sorted
	// "<file> <name>" lines (`git grep -n '^func Test' eed1177 -- 'api/*_test.go'`).
	legacyTests = 1125
	legacySum   = "e65b01a47cc7bbf81fb4846a4a69d779c8814f884497c7cadb153b6dab09f64e"
	legacyRef   = "eed1177"
)

var (
	pkgHeading = regexp.MustCompile("^### `(api/[^`]+)`$")
	row        = regexp.MustCompile("^\\| `([^`/]+_test\\.go)` `(Test\\w*)` \\| ([^|]+?) \\| (.*) \\|$")
	target     = regexp.MustCompile("^`(api/[^`]+_test\\.go)` `(Test\\w*)`")
)

type entry struct{ disposition, where string }

// goSection returns the rows of docs/test-map.md's Go section by "<file> <name>", failing on a malformed or repeated row.
func goSection(t *testing.T) map[string]entry {
	t.Helper()
	b, err := os.ReadFile(mapFile)
	if err != nil {
		t.Fatal(err)
	}
	in, pkg := false, ""
	rows := map[string]entry{}
	for i, line := range strings.Split(string(b), "\n") {
		switch {
		case strings.HasPrefix(line, "## "):
			in = strings.HasPrefix(line, "## Go")
			continue
		case !in:
			continue
		}
		if m := pkgHeading.FindStringSubmatch(line); m != nil {
			pkg = m[1]
			continue
		}
		if !strings.HasPrefix(line, "| `") {
			continue
		}
		m := row.FindStringSubmatch(line)
		if m == nil || pkg == "" {
			t.Errorf("test-map.md:%d: not a row of the Go section: %s", i+1, line)
			continue
		}
		key := path.Join(pkg, m[1]) + " " + m[2]
		if _, dup := rows[key]; dup {
			t.Errorf("test-map.md:%d: %s is mapped twice", i+1, key)
		}
		rows[key] = entry{strings.TrimSpace(m[3]), strings.TrimSpace(m[4])}
	}
	return rows
}

// TestGoTestMapIsComplete: every legacy Go test is mapped once, and only those; each to a test that exists, or with a
// basis.
func TestGoTestMapIsComplete(t *testing.T) {
	rows := goSection(t)
	keys := slices.Sorted(func(yield func(string) bool) {
		for k := range rows {
			if !yield(k) {
				return
			}
		}
	})
	sum := sha256.Sum256([]byte(strings.Join(keys, "\n") + "\n"))
	if len(keys) != legacyTests || hex.EncodeToString(sum[:]) != legacySum {
		t.Errorf("the Go section maps %d tests (SHA-256 %x), want eed1177's %d (%s)", len(keys), sum, legacyTests, legacySum)
	}
	if legacy, ok := legacyFromGit(t); ok {
		for _, k := range legacy {
			if _, mapped := rows[k]; !mapped {
				t.Errorf("%s is not mapped", k)
			}
		}
		for _, k := range keys {
			if !slices.Contains(legacy, k) {
				t.Errorf("%s is mapped but is no test at %s", k, legacyRef)
			}
		}
	}
	sources := map[string]string{}
	for _, k := range keys {
		e := rows[k]
		legacyFile, _, _ := strings.Cut(k, " ")
		switch e.disposition {
		case "kept", "moved":
			m := target.FindStringSubmatch(e.where)
			if m == nil {
				t.Errorf("%s: %s names no `file` `Test`", k, e.disposition)
				continue
			}
			if e.disposition == "kept" && m[1] != legacyFile {
				t.Errorf("%s: kept in %s, another file; that is moved", k, m[1])
			}
			src, seen := sources[m[1]]
			if !seen {
				b, err := os.ReadFile(root + "/" + m[1])
				if err != nil {
					t.Errorf("%s: %v", k, err)
					continue
				}
				src = string(b)
				sources[m[1]] = src
			}
			if !regexp.MustCompile(`(?m)^func ` + m[2] + `\(`).MatchString(src) {
				t.Errorf("%s: %s has no %s", k, m[1], m[2])
			}
		case "replaced (§4.2)", "dropped":
			if len(e.where) < 20 {
				t.Errorf("%s: %s without a basis", k, e.disposition)
			}
		default:
			t.Errorf("%s: disposition %q is not kept, moved, replaced (§4.2) or dropped", k, e.disposition)
		}
	}
}

// legacyFromGit lists eed1177's tests when the clone holds that commit; a shallow clone relies on legacySum.
func legacyFromGit(t *testing.T) ([]string, bool) {
	t.Helper()
	out, err := exec.Command("git", "-C", root, "grep", "-n", "^func Test", legacyRef, "--", "api/*_test.go").Output()
	if err != nil {
		t.Logf("%s is not in this clone; the count and legacySum hold the set", legacyRef)
		return nil, false
	}
	var keys []string
	for _, line := range strings.Split(strings.TrimSpace(string(out)), "\n") {
		parts := strings.SplitN(line, ":", 4) // eed1177:<file>:<line>:func TestX(...
		name, _, _ := strings.Cut(strings.TrimPrefix(parts[3], "func "), "(")
		keys = append(keys, parts[1]+" "+name)
	}
	slices.Sort(keys)
	return keys, true
}
