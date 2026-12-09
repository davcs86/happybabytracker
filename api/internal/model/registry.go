package model

import "github.com/davcs86/happybabytracker/api/internal/kidtime"

// ModuleInfo is one module. Route is a tracker's path segment ("" for any other module); Table, TimeCol and
// Timer are set for trackers and milestones; FeedOnly types are on the timeline feed but not in TimelineTypes.
type ModuleInfo struct {
	ID             Module
	Title          string
	DefaultBands   []kidtime.Band
	Table, TimeCol string
	Timer          bool
	Excludes       Module // the timer whose running row refuses this one's start, and the reverse
	Route          string
	TimelineType   string
	FeedOnly       bool
}

var (
	infantBands = []kidtime.Band{kidtime.Band0to11}
	under24     = []kidtime.Band{kidtime.Band0to11, kidtime.Band12to23}
	everyBand   = []kidtime.Band{kidtime.Band0to11, kidtime.Band12to23, kidtime.Band24Plus}
)

// Registry lists every module in display order; the UI mirrors it (testdata/modules.json pins both).
var Registry = []ModuleInfo{
	{ID: "bottles", Title: "Bottles", DefaultBands: under24, Table: "bottle_feeds", TimeCol: "at", Route: "bottles", TimelineType: "bottle"},
	{ID: "nursing", Title: "Nursing", DefaultBands: under24, Table: "nursing_sessions", TimeCol: "started_at", Timer: true, Route: "nursing", TimelineType: "nursing"},
	{ID: "pumping", Title: "Pumping", DefaultBands: under24, Table: "pumping_sessions", TimeCol: "started_at", Route: "pumping", TimelineType: "pumping"},
	{ID: "diapers", Title: "Diapers", DefaultBands: under24, Table: "diapers", TimeCol: "at", Route: "diapers", TimelineType: "diaper"},
	{ID: "sleep", Title: "Sleep", DefaultBands: under24, Table: "sleep_sessions", TimeCol: "started_at", Timer: true, Excludes: "tummy", Route: "sleep", TimelineType: "sleep"},
	{ID: "tummy", Title: "Tummy time", DefaultBands: infantBands, Table: "tummy_sessions", TimeCol: "started_at", Timer: true, Excludes: "sleep", Route: "tummy", TimelineType: "tummy"},
	{ID: "feeding", Title: "Feeding", DefaultBands: under24, Table: "meals", TimeCol: "at", Route: "meals", TimelineType: "meal"},
	{ID: "milestones", Title: "Milestones", DefaultBands: under24, Table: "milestones_reached", TimeCol: "created_at"},
	{ID: "growth", Title: "Growth", DefaultBands: everyBand},
	{ID: "vaccination", Title: "Vaccination", DefaultBands: everyBand},
	{ID: "sickness", Title: "Sickness", DefaultBands: everyBand, Table: "symptoms", TimeCol: "at", Route: "symptoms", TimelineType: "symptom"},
	{ID: "medication", Title: "Medication", DefaultBands: everyBand},
	{ID: "visits", Title: "Medical visits", DefaultBands: everyBand, TimelineType: "visit", FeedOnly: true},
}

// TrackerOrder lists every tracker (Route set) in the timeline's filter order.
var TrackerOrder = []Module{"bottles", "nursing", "pumping", "sleep", "tummy", "diapers", "feeding", "sickness"}

var (
	// Modules lists every module id in display order.
	Modules = moduleIDs()
	// TimelineTypes names every tracker's timeline type in TrackerOrder: the summary and export subset.
	TimelineTypes = trackerTypes()
	// TimelineFeedTypes is TimelineTypes, then the feed-only types in display order.
	TimelineFeedTypes = feedTypes()
	// TimelineModule maps each TimelineFeedTypes name to the module that switches it.
	TimelineModule = typeModules()
)

// Info is m's registry entry; false for an unknown module.
func Info(m Module) (ModuleInfo, bool) {
	for _, info := range Registry {
		if info.ID == m {
			return info, true
		}
	}
	return ModuleInfo{}, false
}

func moduleIDs() []Module {
	out := make([]Module, len(Registry))
	for i, m := range Registry {
		out[i] = m.ID
	}
	return out
}

func trackerTypes() []string {
	out := make([]string, len(TrackerOrder))
	for i, m := range TrackerOrder {
		info, _ := Info(m)
		out[i] = info.TimelineType
	}
	return out
}

func feedTypes() []string {
	out := trackerTypes()
	for _, m := range Registry {
		if m.FeedOnly {
			out = append(out, m.TimelineType)
		}
	}
	return out
}

func typeModules() map[string]Module {
	out := map[string]Module{}
	for _, m := range Registry {
		if m.TimelineType != "" {
			out[m.TimelineType] = m.ID
		}
	}
	return out
}
