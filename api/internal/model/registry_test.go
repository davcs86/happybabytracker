package model

import (
	"bytes"
	"encoding/json"
	"flag"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

var update = flag.Bool("update", false, "rewrite testdata/modules.json from the registry")

const goldenFile = "testdata/modules.json"

type goldenModule struct {
	ID           string `json:"id"`
	Route        string `json:"route"`
	TimelineType string `json:"timeline_type"`
	FeedOnly     bool   `json:"feed_only"`
	Timer        bool   `json:"timer"`
	Excludes     string `json:"excludes"`
}

type golden struct {
	Modules      []goldenModule `json:"modules"`
	TrackerOrder []string       `json:"tracker_order"`
}

func renderGolden(t *testing.T) []byte {
	t.Helper()
	var g golden
	for _, m := range Registry {
		excluded, _ := Info(m.Excludes)
		g.Modules = append(g.Modules, goldenModule{ID: string(m.ID), Route: m.Route, TimelineType: m.TimelineType, FeedOnly: m.FeedOnly, Timer: m.Timer, Excludes: excluded.Route})
	}
	for _, id := range TrackerOrder {
		info, _ := Info(id)
		g.TrackerOrder = append(g.TrackerOrder, info.Route)
	}
	out, err := json.MarshalIndent(g, "", "  ")
	if err != nil {
		t.Fatal(err)
	}
	return append(out, '\n')
}

// TestRegistryGolden pins the fields the UI registry mirrors; the UI's registry.test.ts reads the same file.
func TestRegistryGolden(t *testing.T) {
	got := renderGolden(t)
	if *update {
		if err := os.MkdirAll(filepath.Dir(goldenFile), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(goldenFile, got, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(goldenFile)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Equal(got, want) {
		return
	}
	var file golden
	if err := json.Unmarshal(want, &file); err != nil {
		t.Fatalf("%s: %v", goldenFile, err)
	}
	for _, m := range file.Modules {
		if _, ok := Info(Module(m.ID)); !ok {
			t.Errorf("module %q is in %s but not in the registry", m.ID, goldenFile)
		}
	}
	for _, m := range Registry {
		if !slices.ContainsFunc(file.Modules, func(g goldenModule) bool { return g.ID == string(m.ID) }) {
			t.Errorf("module %q is in the registry but not in %s", m.ID, goldenFile)
		}
	}
	t.Errorf("%s is stale (go test ./internal/model -run TestRegistryGolden -update)\ngot:\n%s\nwant:\n%s", goldenFile, got, want)
}

func TestRegistryInvariants(t *testing.T) {
	ids := map[Module]bool{}
	types := map[string]bool{}
	var trackers []Module
	for _, m := range Registry {
		if ids[m.ID] {
			t.Errorf("module %q is listed twice", m.ID)
		}
		ids[m.ID] = true
		if m.TimelineType != "" {
			if types[m.TimelineType] {
				t.Errorf("timeline type %q is listed twice", m.TimelineType)
			}
			types[m.TimelineType] = true
		}
		if m.Route != "" {
			trackers = append(trackers, m.ID)
			if m.TimelineType == "" || m.FeedOnly || m.Table == "" || m.TimeCol == "" {
				t.Errorf("tracker %q needs a timeline type, a table and a time column, and is never feed-only", m.ID)
			}
		}
		if m.FeedOnly && (m.Route != "" || m.TimelineType == "") {
			t.Errorf("feed-only module %q needs a timeline type and no route", m.ID)
		}
		if m.Timer && m.Route == "" {
			t.Errorf("timer module %q is not a tracker", m.ID)
		}
		if other, ok := Info(m.Excludes); m.Excludes != "" && (!ok || m.Excludes == m.ID || !m.Timer || !other.Timer || other.Excludes != m.ID) {
			t.Errorf("timer %q excludes %q, which must be a timer that excludes it back", m.ID, m.Excludes)
		}
		if m.Title == "" || len(m.DefaultBands) == 0 {
			t.Errorf("module %q needs a title and default bands", m.ID)
		}
	}
	for _, m := range trackers {
		if !slices.Contains(TrackerOrder, m) {
			t.Errorf("tracker %q is missing from TrackerOrder", m)
		}
	}
	for i, m := range TrackerOrder {
		if !slices.Contains(trackers, m) || slices.Contains(TrackerOrder[:i], m) {
			t.Errorf("TrackerOrder entry %q is not a tracker or is listed twice", m)
		}
	}
}

// TestDerivedLists keeps hand-written literals: a careless -update rewrites testdata/modules.json, never these.
func TestDerivedLists(t *testing.T) {
	want := []Module{"bottles", "nursing", "pumping", "diapers", "sleep", "tummy", "feeding",
		"milestones", "growth", "vaccination", "sickness", "medication", "visits"}
	if !slices.Equal(Modules, want) {
		t.Errorf("Modules = %q, want %q", Modules, want)
	}
	types := []string{"bottle", "nursing", "pumping", "sleep", "tummy", "diaper", "meal", "symptom"}
	if !slices.Equal(TimelineTypes, types) {
		t.Errorf("TimelineTypes = %q, want %q", TimelineTypes, types)
	}
	if feed := append(slices.Clone(types), "visit"); !slices.Equal(TimelineFeedTypes, feed) {
		t.Errorf("TimelineFeedTypes = %q, want %q", TimelineFeedTypes, feed)
	}
	for typ, m := range map[string]Module{"bottle": "bottles", "diaper": "diapers", "meal": "feeding", "symptom": "sickness", "visit": "visits", "tummy": "tummy"} {
		if TimelineModule[typ] != m {
			t.Errorf("TimelineModule[%q] = %q, want %q", typ, TimelineModule[typ], m)
		}
	}
	if len(TimelineModule) != len(TimelineFeedTypes) {
		t.Errorf("TimelineModule has %d types, want %d", len(TimelineModule), len(TimelineFeedTypes))
	}
}
