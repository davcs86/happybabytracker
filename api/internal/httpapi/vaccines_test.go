package httpapi

import (
	"errors"
	"net/http"
	"slices"
	"testing"
)

// The vaccine catalogue routes; the kid's vaccine routes moved with their tests to service/kidapi
// (TestVaccinesShape, TestVaccinesRoutesRoles and TestFailedLoadAnswers503 there keep the kid parts).

func TestVaccineCatalogueShape(t *testing.T) {
	k := newKit(t)
	cara := k.asParent("cara")
	rec := k.do(http.MethodGet, "/v1/vaccine-schemas", cara, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("schemas: %d %q", rec.Code, rec.Body.String())
	}
	m := bodyMap(t, rec)
	sameKeys(t, m, "schemas")
	var ids []string
	for _, s := range m["schemas"].([]any) {
		s := s.(map[string]any)
		sameKeys(t, s, "id", "name", "authority", "edition", "retrieved", "origin_url", "licence", "attribution")
		ids = append(ids, s["id"].(string))
	}
	if !slices.Equal(ids, []string{"us", "uk", "mx"}) {
		t.Errorf("schema ids = %v", ids)
	}

	rec = k.do(http.MethodGet, "/v1/vaccine-catalogue", cara, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("catalogue: %d %q", rec.Code, rec.Body.String())
	}
	m = bodyMap(t, rec)
	sameKeys(t, m, "antigens", "products")
	sameKeys(t, m["antigens"].([]any)[0].(map[string]any), "id", "name")
	sameKeys(t, m["products"].([]any)[0].(map[string]any), "id", "name", "antigens")
}

func TestVaccineCatalogueRefusesTheAdmin(t *testing.T) {
	k := newKit(t)
	admin := k.asAdmin()
	for _, p := range []string{"/v1/vaccine-schemas", "/v1/vaccine-catalogue"} {
		wantErr(t, k.do(http.MethodGet, p, admin, nil), http.StatusForbidden, "forbidden")
	}
}

func TestVaccineCatalogueFailedLoadAnswers503(t *testing.T) {
	k := newKit(t)
	ana := k.asParent("ana")
	saved := loadVaccines
	loadVaccines = func() error { return errors.New("vaccines: schedules unavailable") }
	t.Cleanup(func() { loadVaccines = saved })
	for _, p := range []string{"/v1/vaccine-schemas", "/v1/vaccine-catalogue"} {
		wantErr(t, k.do(http.MethodGet, p, ana, nil), http.StatusServiceUnavailable, "unavailable")
	}
}
