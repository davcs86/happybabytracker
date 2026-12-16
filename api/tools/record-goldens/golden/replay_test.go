package golden_test

import (
	"bufio"
	"bytes"
	"database/sql"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/davcs86/happybabytracker/api/tools/record-goldens/golden"
)

// The goldens and fixtures recorded from testdata/goldens/SOURCE's commit. The recorder is gone (Phase 6 Task B10):
// it wrote the legacy schema through the legacy REST API, neither of which this tree holds.
const (
	goldensDir  = "../../../../testdata/goldens"
	legacyDir   = "../../../../testdata/legacy"
	fullFixture = "hbt-v12-full.db"
)

// fixtures are the three legacy fixtures (testdata/legacy/README.md).
var fixtures = []string{"hbt-v12-empty.db", "hbt-v12-full.db", "hbt-v12-accounts.db"}

// TestEveryGoldenReproduced replays each golden on a copy of its fixture at golden.T0 and requires the recorded
// answer and body byte for byte.
func TestEveryGoldenReproduced(t *testing.T) {
	for _, family := range golden.Families {
		files, err := golden.Files(goldensDir, family)
		if err != nil || len(files) == 0 {
			t.Fatalf("no %s goldens in %s (%v)", family, goldensDir, err)
		}
		for _, file := range files {
			t.Run(family+"/"+strings.TrimSuffix(filepath.Base(file), ".json"), func(t *testing.T) {
				want, err := os.ReadFile(file)
				if err != nil {
					t.Fatal(err)
				}
				g, err := golden.Read(file)
				if err != nil {
					t.Fatal(err)
				}
				wantBody, err := os.ReadFile(filepath.Join(filepath.Dir(file), g.BodyFile))
				if err != nil {
					t.Fatal(err)
				}
				resp, body, err := golden.Serve(filepath.Join(legacyDir, g.Fixture), g)
				if err != nil {
					t.Fatal(err)
				}
				g.Response = resp
				got, err := golden.Marshal(g)
				if err != nil {
					t.Fatal(err)
				}
				if !bytes.Equal(got, want) {
					t.Errorf("answer not reproduced: %s", golden.FirstDifference(got, want))
				}
				if !bytes.Equal(body, wantBody) {
					t.Errorf("%s not reproduced (%d bytes, want %d): %s", g.BodyFile, len(body), len(wantBody),
						golden.FirstDifference(body, wantBody))
				}
			})
		}
	}
}

// TestLegacyFixturesMatchLogicalSums holds testdata/legacy/*.db to logical.sha256, which the recorder wrote.
func TestLegacyFixturesMatchLogicalSums(t *testing.T) {
	f, err := os.Open(filepath.Join(legacyDir, "logical.sha256"))
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	listed := map[string]bool{}
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		sum, name, ok := strings.Cut(sc.Text(), "  ")
		if !ok {
			t.Fatalf("malformed line %q", sc.Text())
		}
		listed[name] = true
		got, err := golden.LogicalSum(filepath.Join(legacyDir, name))
		if err != nil {
			t.Fatal(err)
		}
		if got != sum {
			t.Errorf("%s: logical sum %s, want %s", name, got, sum)
		}
	}
	dbs, _ := filepath.Glob(filepath.Join(legacyDir, "*.db"))
	if len(dbs) != len(fixtures) || len(listed) != len(fixtures) {
		t.Fatalf("%d fixtures, %d listed, want %d", len(dbs), len(listed), len(fixtures))
	}
	for _, db := range dbs {
		if !listed[filepath.Base(db)] {
			t.Errorf("%s is not in logical.sha256", filepath.Base(db))
		}
	}
}

// TestLegacyFixturesCoverTheSchema: the empty fixture holds only schema_version, and the full one a row in every
// one of the 33 tables of schema_version 12.
func TestLegacyFixturesCoverTheSchema(t *testing.T) {
	empty, err := tableCounts(filepath.Join(legacyDir, "hbt-v12-empty.db"))
	if err != nil {
		t.Fatal(err)
	}
	full, err := tableCounts(filepath.Join(legacyDir, fullFixture))
	if err != nil {
		t.Fatal(err)
	}
	if len(empty) != 33 || len(full) != 33 {
		t.Fatalf("%d and %d tables, want 33", len(empty), len(full))
	}
	for table, n := range empty {
		if want := map[bool]int{true: 1}[table == "meta"]; n != want {
			t.Errorf("empty fixture: %s holds %d rows, want %d", table, n, want)
		}
	}
	for table, n := range full {
		if n == 0 {
			t.Errorf("full fixture: %s is empty", table)
		}
	}
}

func TestServiceWorkerNormalisation(t *testing.T) {
	in := []byte("globalThis.__sveltekit_1enwejd={base:x,env:{},version:`1797361243410`};var e=1;")
	got, err := golden.NormaliseServiceWorker(in)
	if err != nil {
		t.Fatal(err)
	}
	want := "globalThis.__sveltekit_{{version_hash}}={base:x,env:{},version:`{{version}}`};var e=1;"
	if string(got) != want {
		t.Errorf("got %s, want %s", got, want)
	}
	if _, err := golden.NormaliseServiceWorker([]byte("var e=1;")); err == nil {
		t.Error("a worker without the build version passed")
	}
}

// tableCounts maps every table to its row count.
func tableCounts(path string) (map[string]int, error) {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&immutable=1")
	if err != nil {
		return nil, err
	}
	defer db.Close()
	rows, err := db.Query(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	var names []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			rows.Close()
			return nil, err
		}
		names = append(names, n)
	}
	rows.Close()
	out := map[string]int{}
	for _, n := range names {
		var c int
		if err := db.QueryRow(`SELECT COUNT(*) FROM "` + n + `"`).Scan(&c); err != nil {
			return nil, err
		}
		out[n] = c
	}
	return out, nil
}
