package legacy_test

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"runtime/metrics"
	"slices"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/store/sqlite"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/legacy"
)

// The largest source the test imports. The capped tables are filled to their limits; the trackers have none, so each
// gets a heavy family's daily rate for trackedDays, every row with a note of MaxNoteLen.
const (
	maxKids     = 3
	trackedDays = 3 * 365
	parentOneID = "01a27b1d-b37c-717b-b788-5a3f18c327f6"
)

// dailyRows are the uncapped trackers' rows a day, each a statement over ($id, $kid, $note, $by, $at).
var dailyRows = []struct {
	perDay int
	stmt   string
}{
	{10, `INSERT INTO bottle_feeds VALUES ($1, $2, $3, $4, $4, $5, $5, $5, 0, 1, 0, 0, 120, 406, 'ml')`},
	{10, `INSERT INTO diapers VALUES ($1, $2, $3, $4, $4, $5, $5, $5, 'both')`},
	{5, `INSERT INTO sleep_sessions VALUES ($1, $2, $3, $4, $4, $5, $5, $5, $5 + 3600)`},
	{8, `INSERT INTO nursing_sessions (id, kid_id, note, created_by, updated_by, created_at, updated_at, started_at, ended_at,
		left_seconds, right_seconds) VALUES ($1, $2, $3, $4, $4, $5, $5, $5, $5 + 900, 450, 450)`},
	{6, `INSERT INTO pumping_sessions VALUES ($1, $2, $3, $4, $4, $5, $5, $5, 900, 120, 406, 'ml', 'both')`},
	{4, `INSERT INTO meals VALUES ($1, $2, $3, $4, $4, $5, $5, $5, 'Load meal', NULL)`},
	{3, `INSERT INTO tummy_sessions VALUES ($1, $2, $3, $4, $4, $5, $5, $5, $5 + 600)`},
	{1, `INSERT INTO symptoms (id, kid_id, note, created_by, updated_by, created_at, updated_at, at, symptom)
		VALUES ($1, $2, $3, $4, $4, $5, $5, $5, 'cough')`},
}

// fillToMax adds maxKids kids, guarded by the full fixture's parent-one, to the legacy copy in dir, each holding the
// rows above and the capped tables at their limits, and returns the rows added.
func fillToMax(t testing.TB, dir string) int64 {
	t.Helper()
	ctx := context.Background()
	w, r, err := sqlite.Open(ctx, filepath.Join(dir, srcFile))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = r.Close(); _ = w.Close() }()
	note := strings.Repeat("n", constants.MaxNoteLen)
	base := time.Date(2023, 12, 1, 0, 0, 0, 0, time.UTC).Unix()
	var rows, n int64
	id := func() string { n++; return fmt.Sprintf("00000000-0000-7000-8000-%012d", n) }
	for k := range maxKids {
		tx, err := w.BeginTx(ctx, nil)
		if err != nil {
			t.Fatal(err)
		}
		run := func(stmt string, args ...any) {
			if _, err := tx.Exec(stmt, args...); err != nil {
				t.Fatalf("%s: %v", stmt, err)
			}
			rows++
		}
		kid := id()
		run(`INSERT INTO kids (id, name, birth_date, sex, time_zone, created_by, updated_by, created_at, updated_at)
			VALUES ($1, $2, '2023-12-01', 'female', 'UTC', $3, $3, $4, $4)`, kid, fmt.Sprintf("Load Kid %d", k), parentOneID, base)
		run(`INSERT INTO kid_access VALUES ($1, $2, 'guardian', $3)`, kid, parentOneID, base)
		for _, d := range dailyRows {
			for i := range trackedDays * d.perDay {
				run(d.stmt, id(), kid, note, parentOneID, base+int64(i)*86400/int64(d.perDay))
			}
		}
		for i := range constants.MaxGrowthPerKid {
			run(`INSERT INTO growth_measurements (id, kid_id, measured_on, weight_g, weight_oz_h, weight_typed, note, created_by,
				updated_by, created_at, updated_at) VALUES ($1, $2, date($3, 'unixepoch'), 6400, 22575, 'kg', $4, $5, $5, $3, $3)`,
				id(), kid, base+int64(i)*3600, note, parentOneID)
		}
		for i := range constants.MaxVaccineAdministrationsPerKid {
			run(`INSERT INTO vaccine_doses (id, kid_id, administration, given_on, antigen, note, created_by, updated_by, created_at,
				updated_at) VALUES ($1, $2, $1, date($3, 'unixepoch'), 'dtap', $4, $5, $5, $3, $3)`, id(), kid, base+int64(i)*3600, note, parentOneID)
		}
		var meds []string
		for range constants.MaxMedicationsPerKid {
			med := id()
			meds = append(meds, med)
			run(`INSERT INTO medications (id, kid_id, note, created_by, updated_by, created_at, updated_at, name, dose, schedule_kind,
				start_at, active) VALUES ($1, $2, $3, $4, $4, $5, $5, 'Load medication', '1 ml', 'none', $5, 0)`, med, kid, note, parentOneID, base)
		}
		for i := range constants.MaxMedicationDosesPerKid {
			run(`INSERT INTO medication_doses VALUES ($1, $2, $3, $4, $4, $5, $5, $6, $5, '1 ml')`,
				id(), kid, note, parentOneID, base+int64(i)*60, meds[i%len(meds)])
		}
		if err := tx.Commit(); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := w.Exec(`PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(filepath.Join(dir, srcFile))
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("fixture: %d rows added, %d bytes", rows, info.Size())
	return rows
}

// statusBytes reads a kB field of /proc/self/status.
func statusBytes(field string) (int64, error) {
	b, err := os.ReadFile("/proc/self/status")
	if err != nil {
		return 0, err
	}
	for line := range strings.Lines(string(b)) {
		if v, ok := strings.CutPrefix(line, field+":"); ok {
			kb, err := strconv.ParseInt(strings.TrimSuffix(strings.TrimSpace(v), " kB"), 10, 64)
			return kb << 10, err
		}
	}
	return 0, fmt.Errorf("no %s in /proc/self/status", field)
}

// TestImportOfMaxSizeFixtureUnderBudget measures the process's resident set, which holds SQLite's own memory (outside
// the Go heap) as well as Go's, from before the kit database opens until the import's marker is written.
func TestImportOfMaxSizeFixtureUnderBudget(t *testing.T) {
	if testing.Short() {
		t.Skip("generates a large fixture; CI runs it without -short")
	}
	if raceBuild() {
		runWithoutRace(t)
		return
	}
	from := legacyCopy(t, fullFixture)
	added := fillToMax(t, from)

	runtime.GC()
	debug.FreeOSMemory()
	start, err := statusBytes("VmRSS")
	if err != nil {
		t.Skipf("no resident set to measure: %v", err)
	}
	reset := os.WriteFile("/proc/self/clear_refs", []byte("5"), 0) // resets VmHWM to the current RSS
	var mu sync.Mutex
	var sampled, goPeak int64
	done := make(chan struct{})
	var wg sync.WaitGroup
	wg.Go(func() {
		s := []metrics.Sample{{Name: "/memory/classes/total:bytes"}}
		for {
			metrics.Read(s)
			rss, _ := statusBytes("VmRSS")
			mu.Lock()
			sampled, goPeak = max(sampled, rss), max(goPeak, int64(s[0].Value.Uint64()))
			mu.Unlock()
			select {
			case <-done:
				return
			case <-time.After(5 * time.Millisecond):
			}
		}
	})
	began := time.Now()
	_, out, err := runImport(t, legacy.New(), from)
	took := time.Since(began)
	close(done)
	wg.Wait()
	peak := sampled
	if hwm, err := statusBytes("VmHWM"); reset == nil && err == nil {
		peak = max(peak, hwm)
	}
	t.Logf("import of %d added rows took %s; peak RSS %.1f MiB (%.1f MiB at the start; VmHWM reset: %v), Go runtime peak %.1f MiB",
		added, took.Round(time.Second), float64(peak)/(1<<20), float64(start)/(1<<20), reset == nil, float64(goPeak)/(1<<20))
	if err != nil {
		t.Fatalf("import: %v %v", err, out.Problems)
	}
	if want := int64(maxKids * trackedDays * 10); out.Counts["diapers"] != want+5 || out.Counts["kids"] != maxKids+2 {
		t.Errorf("counts %v, want %d diapers and %d kids", out.Counts, want+5, maxKids+2)
	}
	if peak >= constants.ImportPeakMaxBytes {
		t.Errorf("peak RSS %d bytes, over the %d budget", peak, constants.ImportPeakMaxBytes)
	}
}

// raceBuild reports a test binary built with -race: its detector slows SQLite's transpiled code past the test's
// timeout, and its shadow memory is no part of the image's resident set.
func raceBuild() bool {
	bi, ok := debug.ReadBuildInfo()
	return ok && slices.ContainsFunc(bi.Settings, func(s debug.BuildSetting) bool { return s.Key == "-race" && s.Value == "true" })
}

// runWithoutRace runs t in this package's test binary built as the image builds the API, without -race.
func runWithoutRace(t *testing.T) {
	gobin, err := exec.LookPath("go")
	if err != nil {
		t.Fatalf("no go command to build the test without -race: %v", err)
	}
	bin := filepath.Join(t.TempDir(), "legacy.test")
	if out, err := exec.Command(gobin, "test", "-c", "-race=false", "-o", bin, ".").CombinedOutput(); err != nil {
		t.Fatalf("build without -race: %v\n%s", err, out)
	}
	args := []string{"-test.run=^" + t.Name() + "$", "-test.v"}
	if d, ok := t.Deadline(); ok {
		args = append(args, "-test.timeout="+time.Until(d).Round(time.Second).String())
	}
	out, err := exec.Command(bin, args...).CombinedOutput()
	t.Logf("without -race:\n%s", out)
	if err != nil || !strings.Contains(string(out), "--- PASS: "+t.Name()) {
		t.Fatalf("the test without -race: %v", err)
	}
}
