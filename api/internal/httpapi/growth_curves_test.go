package httpapi

import (
	"net/http"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/growth"
)

func (k *kit) sources(token string) []map[string]any {
	k.t.Helper()
	rec := k.do(http.MethodGet, "/v1/growth-sources", token, nil)
	if rec.Code != http.StatusOK {
		k.t.Fatalf("growth sources: %d %q", rec.Code, rec.Body.String())
	}
	b := bodyMap(k.t, rec)
	sameKeys(k.t, b, "sources")
	var out []map[string]any
	for _, s := range b["sources"].([]any) {
		out = append(out, s.(map[string]any))
	}
	return out
}

func TestSourcesList(t *testing.T) {
	k := newKit(t)
	sources := k.sources(k.asParent("ana"))
	if len(sources) != 2 {
		t.Fatalf("%d sources, want 2", len(sources))
	}
	whoHead := 1856 / constants.DaysPerMonth
	wantCoverage := map[string][]map[string]any{
		"who": {
			{"measure": "weight", "from_months": 0, "to_months": 120},
			{"measure": "length", "from_months": 0, "to_months": 228},
			{"measure": "head", "from_months": 0, "to_months": whoHead},
			{"measure": "bmi", "from_months": 0, "to_months": 228},
		},
		"cdc": {
			{"measure": "weight", "from_months": 0, "to_months": 240},
			{"measure": "length", "from_months": 0, "to_months": 240},
			{"measure": "head", "from_months": 0, "to_months": 36},
			{"measure": "bmi", "from_months": 24, "to_months": constants.CurveMaxMonths},
		},
	}
	for i, id := range []growth.Source{growth.SourceWHO, growth.SourceCDC} {
		s := sources[i]
		sameKeys(t, s, "id", "name", "attribution", "licence", "version", "origin_url", "retrieved", "coverage")
		info, _ := growth.SourceInfo(id)
		if s["id"] != string(id) || s["name"] != info.Name || s["attribution"] != info.Attribution || s["licence"] != info.Licence ||
			s["version"] != info.Version || s["origin_url"] != info.OriginURL || s["retrieved"] != info.Retrieved {
			t.Errorf("source %d = %v, want %+v", i, s, info)
		}
		if s["licence"] == "" || s["version"] == "" {
			t.Errorf("%s: licence %q version %q, want both", id, s["licence"], s["version"])
		}
		if !equalJSON(s["coverage"], wantCoverage[string(id)]) {
			t.Errorf("%s coverage = %v, want %v", id, s["coverage"], wantCoverage[string(id)])
		}
		for _, c := range s["coverage"].([]any) {
			if to := c.(map[string]any)["to_months"].(float64); to > constants.CurveMaxMonths {
				t.Errorf("%s coverage to_months %v above the request cap %v", id, to, constants.CurveMaxMonths)
			}
		}
	}
}

func TestSourcesNeverOffersUKWHO(t *testing.T) {
	k := newKit(t)
	var ids []any
	for _, s := range k.sources(k.asParent("ana")) {
		ids = append(ids, s["id"])
	}
	if !equalJSON(ids, []string{"who", "cdc"}) {
		t.Errorf("ids = %v, want exactly who and cdc", ids)
	}
	if rec := k.do(http.MethodGet, "/v1/growth-sources", k.asAdmin(), nil); rec.Code != http.StatusForbidden {
		t.Errorf("admin: %d, want 403", rec.Code)
	}
}
