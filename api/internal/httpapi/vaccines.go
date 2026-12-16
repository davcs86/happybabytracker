package httpapi

import (
	"net/http"

	"github.com/davcs86/happybabytracker/api/internal/vaccines"
)

// loadVaccines is replaced by tests to simulate embedded schedules that failed to load.
var loadVaccines = vaccines.Load

// schedulesLoaded answers 503 when the embedded schedules failed to load; a stored schedule id is never judged then.
func schedulesLoaded(w http.ResponseWriter) bool {
	if err := loadVaccines(); err != nil {
		noteCause(w, err)
		respondError(w, http.StatusServiceUnavailable, "unavailable")
		return false
	}
	return true
}

type schemaInfoView struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Authority   string `json:"authority"`
	Edition     string `json:"edition"`
	Retrieved   string `json:"retrieved"`
	OriginURL   string `json:"origin_url"`
	Licence     string `json:"licence"`
	Attribution string `json:"attribution"`
}

func newSchemaInfoView(s vaccines.Schema) schemaInfoView {
	return schemaInfoView{ID: s.ID, Name: s.Name, Authority: s.Authority, Edition: s.Edition, Retrieved: s.Retrieved,
		OriginURL: s.OriginURL, Licence: s.Licence, Attribution: s.Attribution}
}

func (d Deps) vaccineSchemas(w http.ResponseWriter, _ *http.Request) {
	if !schedulesLoaded(w) {
		return
	}
	views := []schemaInfoView{}
	for _, s := range vaccines.Schemas() {
		views = append(views, newSchemaInfoView(s))
	}
	respondJSON(w, http.StatusOK, map[string]any{"schemas": views})
}

type antigenView struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

type productView struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Antigens []string `json:"antigens"`
}

func (d Deps) vaccineCatalogue(w http.ResponseWriter, _ *http.Request) {
	if !schedulesLoaded(w) {
		return
	}
	antigens, products := []antigenView{}, []productView{}
	for _, a := range vaccines.Antigens() {
		antigens = append(antigens, antigenView{ID: a.ID, Name: a.Name})
	}
	for _, p := range vaccines.Products() {
		products = append(products, productView{ID: p.ID, Name: p.Name, Antigens: p.Antigens})
	}
	respondJSON(w, http.StatusOK, map[string]any{"antigens": antigens, "products": products})
}
