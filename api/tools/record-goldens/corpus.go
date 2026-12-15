package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/tools/record-goldens/golden"
)

const fullFixture = "hbt-v12-full.db"

// icsCases: each visit of the full fixture (one per kind, so the kind names it) with each detail the UI sends, and
// the API's default when no detail is sent. The UI sends detail=full or detail=generic, never nothing.
var icsCases = []struct{ name, kind, query string }{
	{"upcoming_full", "well_child", "?detail=full"},
	{"upcoming_generic", "well_child", "?detail=generic"},
	{"upcoming_no_detail", "well_child", ""},
	{"upcoming_minimal_full", "other", "?detail=full"},
	{"upcoming_minimal_generic", "other", "?detail=generic"},
	{"cancelled_full", "dental", "?detail=full"},
	{"cancelled_generic", "dental", "?detail=generic"},
	{"past_with_outcome_full", "sick", "?detail=full"},
	{"past_with_outcome_generic", "sick", "?detail=generic"},
	{"past_no_provider_full", "emergency", "?detail=full"},
	{"past_no_provider_generic", "emergency", "?detail=generic"},
	{"rescheduled_escaped_folded_full", "specialist", "?detail=full"},
	{"rescheduled_escaped_folded_generic", "specialist", "?detail=generic"},
}

// pdfCases: the export as a guardian in metric units, as a guardian in US units, and as a caregiver for two modules.
var pdfCases = []struct {
	name, as, from, to string
	modules            []string
}{
	{"all_modules_metric", "parent-one", "2026-09-03", "2026-12-02", constants.ExportModules},
	{"all_modules_us_units", "parent-two", "2026-09-03", "2026-12-02", constants.ExportModules},
	{"caregiver_visits_medication", "parent-three", "2026-11-01", "2026-11-30", []string{"visits", "medication"}},
}

// recordGoldens records every .ics and PDF golden from legacy/hbt-v12-full.db into dir.
func recordGoldens(dir, legacy string) (int, error) {
	full := filepath.Join(legacy, fullFixture)
	kid, visits, err := fullIDs(full)
	if err != nil {
		return 0, err
	}
	n := 0
	for _, c := range icsCases {
		id, ok := visits[c.kind]
		if !ok {
			return n, fmt.Errorf("the full fixture has no %s visit", c.kind)
		}
		g := &golden.Golden{Fixture: fullFixture, As: "parent-one",
			Request: golden.Request{Method: http.MethodGet, Path: "/v1/kids/" + kid + "/visits/" + id + "/calendar" + c.query}}
		if err := record(dir, "ics", c.name, ".ics", full, g); err != nil {
			return n, err
		}
		n++
	}
	for _, c := range pdfCases {
		body, err := json.Marshal(map[string]any{"from": c.from, "to": c.to, "modules": c.modules})
		if err != nil {
			return n, err
		}
		g := &golden.Golden{Fixture: fullFixture, As: c.as,
			Request: golden.Request{Method: http.MethodPost, Path: "/v1/kids/" + kid + "/export", Body: body}}
		if err := record(dir, "pdf", c.name, ".pdf", full, g); err != nil {
			return n, err
		}
		n++
	}
	return n, nil
}

// record serves g on the fixture, requires a 200, and writes <family>/<name>.json and its body file.
func record(dir, family, name, ext, fixture string, g *golden.Golden) error {
	resp, body, err := golden.Serve(fixture, g)
	if err != nil {
		return fmt.Errorf("%s/%s: %w", family, name, err)
	}
	if resp.Status != http.StatusOK {
		return fmt.Errorf("%s/%s: %d %s", family, name, resp.Status, body)
	}
	g.Response, g.BodyFile = resp, name+ext
	raw, err := golden.Marshal(g)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Join(dir, family), 0o755); err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(dir, family, name+".json"), raw, 0o644); err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(dir, family, g.BodyFile), body, 0o644)
}

// fullIDs reads the full fixture's kid and its visit ids by kind.
func fullIDs(path string) (kid string, visits map[string]string, err error) {
	db, err := sql.Open("sqlite", "file:"+path+"?mode=ro&immutable=1")
	if err != nil {
		return "", nil, err
	}
	defer db.Close()
	if err := db.QueryRow(`SELECT id FROM kids WHERE name = 'Fixture Kid'`).Scan(&kid); err != nil {
		return "", nil, err
	}
	rows, err := db.Query(`SELECT kind, id FROM visits WHERE kid_id = ?`, kid)
	if err != nil {
		return "", nil, err
	}
	defer rows.Close()
	visits = map[string]string{}
	for rows.Next() {
		var kind, id string
		if err := rows.Scan(&kind, &id); err != nil {
			return "", nil, err
		}
		if _, dup := visits[kind]; dup {
			return "", nil, fmt.Errorf("two %s visits: the kind no longer names one", kind)
		}
		visits[kind] = id
	}
	return kid, visits, rows.Err()
}

// textFile is a golden compared as text after golden.NormaliseIDs by --self-test; anything else is compared as bytes.
func textFile(name string) bool {
	return strings.HasSuffix(name, ".json") || strings.HasSuffix(name, ".ics")
}
