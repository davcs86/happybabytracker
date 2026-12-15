// Command record-goldens records the legacy SQLite fixtures and the goldens in process from this commit's packages
// (README.md).
package main

import (
	"bytes"
	"flag"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/davcs86/happybabytracker/api/tools/record-goldens/golden"
)

func main() {
	selfTest := flag.Bool("self-test", false, "record twice into a temp dir and require the same output")
	testdata := flag.String("testdata", "../testdata", "the repository's testdata directory")
	ui := flag.String("ui", "../ui", "the repository's ui directory, built with pnpm build")
	flag.Parse()
	if err := runAll(*selfTest, *testdata, *ui); err != nil {
		fmt.Fprintln(os.Stderr, "record-goldens:", err)
		os.Exit(1)
	}
}

func runAll(selfTest bool, testdata, ui string) error {
	rev, err := cleanRevision()
	if err != nil {
		return err
	}
	tools, err := toolVersions()
	if err != nil {
		return err
	}
	if !selfTest {
		// The goldens and the fixtures go; testdata/legacy/README.md stays.
		stale, err := filepath.Glob(filepath.Join(testdata, "legacy", "*.db"))
		if err != nil {
			return err
		}
		for _, p := range append(stale, filepath.Join(testdata, "goldens"), filepath.Join(testdata, "legacy", "logical.sha256")) {
			if err := os.RemoveAll(p); err != nil {
				return err
			}
		}
		n, err := recordAll(testdata, ui, rev, tools)
		if err != nil {
			return err
		}
		fmt.Printf("recorded %d fixtures, %d API goldens and %d UI files from %s\n", len(fixtures), n, len(uiFiles), rev)
		return nil
	}
	tmp, err := os.MkdirTemp("", "record-goldens-self-test-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmp)
	a, b := filepath.Join(tmp, "a"), filepath.Join(tmp, "b")
	for _, d := range []string{a, b} {
		if _, err := recordAll(d, ui, rev, tools); err != nil {
			return err
		}
	}
	n, err := compareTrees(a, b)
	if err != nil {
		return err
	}
	fmt.Printf("self-test: two recordings match: %d files (.db by logical checksum, .json and .ics after id "+
		"numbering, everything else byte for byte)\n", n)
	return nil
}

// recordAll writes dir/legacy (the fixtures and logical.sha256) and dir/goldens (with SOURCE).
func recordAll(dir, ui, rev, tools string) (int, error) {
	legacy := filepath.Join(dir, "legacy")
	if err := writeFixtures(legacy); err != nil {
		return 0, err
	}
	goldens := filepath.Join(dir, "goldens")
	n, err := recordGoldens(goldens, legacy)
	if err != nil {
		return n, err
	}
	if err := recordUI(goldens, ui); err != nil {
		return n, err
	}
	return n, os.WriteFile(filepath.Join(goldens, "SOURCE"), []byte(source(rev, tools)), 0o644)
}

func source(rev, tools string) string {
	return "commit " + rev + "\n" +
		"recorded in process by api/tools/record-goldens from this commit's api/internal packages (Phase 5b OQ-1's\n" +
		"method); no image, no container. ui/ is this commit's ui/ built by `pnpm build` (" + tools + ").\n" +
		"This commit was main's head. Task B1's release/legacy (the preparatory commit) branches from it and, by the\n" +
		"Phase 6 plan, changes no file under api/ or ui/, so the preparatory commit's code is this commit's.\n" +
		"release/legacy did not exist when this was recorded, so its SHA and images are not named here.\n" +
		"T0 " + golden.T0.Format("2006-01-02T15:04:05Z07:00") + "\n"
}

// cleanRevision is HEAD, refused when the code the goldens describe (tests aside) differs from it.
func cleanRevision() (string, error) {
	out, err := exec.Command("git", "rev-parse", "HEAD").Output()
	if err != nil {
		return "", fmt.Errorf("git rev-parse HEAD: %w", err)
	}
	rev := strings.TrimSpace(string(out))
	top, err := exec.Command("git", "rev-parse", "--show-toplevel").Output()
	if err != nil {
		return "", err
	}
	cmd := exec.Command("git", "status", "--porcelain", "--", "api/internal", "api/cmd", "api/go.mod", "api/go.sum", "ui",
		":(exclude)ui/e2e", ":(exclude)ui/tests", ":(exclude,glob)**/*_test.go", ":(exclude,glob)**/*.test.ts")
	cmd.Dir = strings.TrimSpace(string(top))
	dirty, err := cmd.Output()
	if err != nil {
		return "", err
	}
	if len(dirty) > 0 {
		return "", fmt.Errorf("non-test code under api/internal, api/cmd or ui, or go.mod, differs from HEAD; record from a clean commit:\n%s", dirty)
	}
	return rev, nil
}

// compareTrees requires the same files in a and b: a .db by golden.LogicalSum, a textFile after golden.NormaliseIDs,
// anything else byte for byte.
func compareTrees(a, b string) (int, error) {
	names, err := listFiles(a)
	if err != nil {
		return 0, err
	}
	other, err := listFiles(b)
	if err != nil {
		return 0, err
	}
	if len(other) != len(names) {
		return 0, fmt.Errorf("%s holds %d files, %s %d", a, len(names), b, len(other))
	}
	for _, n := range names {
		pa, pb := filepath.Join(a, n), filepath.Join(b, n)
		if filepath.Ext(n) == ".db" {
			sa, err := golden.LogicalSum(pa)
			if err != nil {
				return 0, err
			}
			sb, err := golden.LogicalSum(pb)
			if err != nil {
				return 0, err
			}
			if sa != sb {
				return 0, fmt.Errorf("%s: logical checksums differ", n)
			}
			continue
		}
		ra, err := os.ReadFile(pa)
		if err != nil {
			return 0, err
		}
		rb, err := os.ReadFile(pb)
		if err != nil {
			return 0, fmt.Errorf("%s: missing from the second recording", n)
		}
		if textFile(n) {
			ra, rb = golden.NormaliseIDs(ra), golden.NormaliseIDs(rb)
		}
		if !bytes.Equal(ra, rb) {
			return 0, fmt.Errorf("%s: the two recordings differ: %s", n, golden.FirstDifference(ra, rb))
		}
	}
	return len(names), nil
}

func listFiles(dir string) ([]string, error) {
	var names []string
	err := filepath.WalkDir(dir, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() {
			rel, _ := filepath.Rel(dir, p)
			names = append(names, rel)
		}
		return err
	})
	return names, err
}
