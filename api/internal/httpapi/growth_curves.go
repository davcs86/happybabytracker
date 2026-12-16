package httpapi

import (
	"math"
	"net/http"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/growth"
)

// growthMeasures is the order measures are listed in a source's coverage.
var growthMeasures = []growth.Measure{growth.Weight, growth.Length, growth.Head, growth.BMI}

type coverageView struct {
	Measure    string  `json:"measure"`
	FromMonths float64 `json:"from_months"`
	ToMonths   float64 `json:"to_months"`
}

type sourceView struct {
	ID          string         `json:"id"`
	Name        string         `json:"name"`
	Attribution string         `json:"attribution"`
	Licence     string         `json:"licence"`
	Version     string         `json:"version"`
	OriginURL   string         `json:"origin_url"`
	Retrieved   string         `json:"retrieved"`
	Coverage    []coverageView `json:"coverage"`
}

// newSourceView spans both sexes' tables, so a measure is listed when either sex has one.
func newSourceView(info growth.Info) sourceView {
	v := sourceView{ID: string(info.ID), Name: info.Name, Attribution: info.Attribution, Licence: info.Licence,
		Version: info.Version, OriginURL: info.OriginURL, Retrieved: info.Retrieved, Coverage: []coverageView{}}
	for _, m := range growthMeasures {
		c := coverageView{Measure: string(m), FromMonths: math.Inf(1), ToMonths: math.Inf(-1)}
		found := false
		for _, sex := range []growth.Sex{growth.Female, growth.Male} {
			if from, to, ok := growth.Coverage(info.ID, m, sex); ok {
				c.FromMonths, c.ToMonths, found = min(c.FromMonths, from), max(c.ToMonths, to), true
			}
		}
		// Capped so a client never asks curves for more than monthsParam accepts.
		c.ToMonths = min(c.ToMonths, constants.CurveMaxMonths)
		if found {
			v.Coverage = append(v.Coverage, c)
		}
	}
	return v
}

func (d Deps) growthSources(w http.ResponseWriter, _ *http.Request) {
	if err := growth.Load(); err != nil {
		respondInternal(w, err)
		return
	}
	views := []sourceView{}
	for _, s := range growth.Sources {
		if info, ok := growth.SourceInfo(s); ok {
			views = append(views, newSourceView(info))
		}
	}
	respondJSON(w, http.StatusOK, map[string]any{"sources": views})
}
