package service

// Exported for the tests in service_test.
var CanonicalEndpoint = canonicalEndpoint

// SetLoadCatalogueVaccines replaces the vaccine schedules' loader until the returned func restores it.
func SetLoadCatalogueVaccines(load func() error) (restore func()) {
	old := loadCatalogueVaccines
	loadCatalogueVaccines = load
	return func() { loadCatalogueVaccines = old }
}
