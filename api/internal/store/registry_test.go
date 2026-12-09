package store

import (
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

var checkList = regexp.MustCompile(`CHECK \(module IN \(([^)]*)\)\)`)

// TestKidModulesCheckMatchesRegistry fails until a new module's kid_modules rebuild migration exists.
func TestKidModulesCheckMatchesRegistry(t *testing.T) {
	s := openMem(t)
	var ddl string
	if err := s.r.QueryRowContext(ctx, `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'kid_modules'`).Scan(&ddl); err != nil {
		t.Fatal(err)
	}
	match := checkList.FindStringSubmatch(ddl)
	if match == nil {
		t.Fatalf("no module CHECK in %q", ddl)
	}
	var allowed []model.Module
	for _, v := range strings.Split(match[1], ",") {
		allowed = append(allowed, model.Module(strings.Trim(strings.TrimSpace(v), "'")))
	}
	for _, m := range model.Modules {
		if !slices.Contains(allowed, m) {
			t.Errorf("kid_modules CHECK lacks module %q", m)
		}
	}
	for _, m := range allowed {
		if !slices.Contains(model.Modules, m) {
			t.Errorf("kid_modules CHECK allows %q, which the registry lacks", m)
		}
	}
}

func TestEveryTimelineTypeHasAQuery(t *testing.T) {
	s := openMem(t)
	ana := mustParent(t, s, "ana")
	k := mustKid(t, s, ana.ID, "Lía")
	for _, typ := range TimelineFeedTypes {
		if _, err := s.Timeline(ctx, k.ID, []string{typ}, wideQuery()); err != nil {
			t.Errorf("timeline type %q: %v", typ, err)
		}
	}
	err := s.inReadTx(ctx, func(q querier) error {
		for _, typ := range TimelineTypes {
			if _, err := exportEntries(ctx, q, typ, k.ID, wideQuery()); err != nil {
				t.Errorf("export entries of timeline type %q: %v", typ, err)
			}
			if exportTables[typ].table == "" {
				t.Errorf("timeline type %q has no export table", typ)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}

// noDaySummary is the one tracker without a daily total: DaySummary, a wire shape, has no symptom field.
const noDaySummary = "symptom"

func TestEveryTimelineTypeHasASummary(t *testing.T) {
	var types []string
	for _, q := range summaryQueries(t0) {
		types = append(types, q.typ)
	}
	for _, typ := range TimelineTypes {
		if !slices.Contains(types, typ) && typ != noDaySummary {
			t.Errorf("timeline type %q has no summary aggregate", typ)
		}
	}
	for _, typ := range types {
		if !slices.Contains(TimelineTypes, typ) {
			t.Errorf("summary aggregate %q names no timeline type", typ)
		}
	}
}
