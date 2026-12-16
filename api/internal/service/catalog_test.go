package service_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/growth"
	"github.com/davcs86/happybabytracker/api/internal/service"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

func TestSourcesList(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	res, err := e.client.ListGrowthSources(context.Background(), as(ana, &apiv1.ListGrowthSourcesRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	sources := res.Msg.GetSources()
	if len(sources) != 2 {
		t.Fatalf("%d sources, want 2", len(sources))
	}
	whoHead := 1856 / constants.DaysPerMonth
	type cov struct {
		measure  string
		from, to float64
	}
	wantCoverage := map[string][]cov{
		"who": {{"weight", 0, 120}, {"length", 0, 228}, {"head", 0, whoHead}, {"bmi", 0, 228}},
		"cdc": {{"weight", 0, 240}, {"length", 0, 240}, {"head", 0, 36}, {"bmi", 24, constants.CurveMaxMonths}},
	}
	for i, id := range []growth.Source{growth.SourceWHO, growth.SourceCDC} {
		s := sources[i]
		info, _ := growth.SourceInfo(id)
		if s.GetId() != string(id) || s.GetName() != info.Name || s.GetAttribution() != info.Attribution || s.GetLicence() != info.Licence ||
			s.GetVersion() != info.Version || s.GetOriginUrl() != info.OriginURL || s.GetRetrieved() != info.Retrieved {
			t.Errorf("source %d = %v, want %+v", i, s, info)
		}
		if s.GetLicence() == "" || s.GetVersion() == "" {
			t.Errorf("%s: licence %q version %q, want both", id, s.GetLicence(), s.GetVersion())
		}
		var got []cov
		for _, c := range s.GetCoverage() {
			got = append(got, cov{c.GetMeasure(), c.GetFromMonths(), c.GetToMonths()})
			if c.GetToMonths() > constants.CurveMaxMonths {
				t.Errorf("%s coverage to_months %v above the request cap %v", id, c.GetToMonths(), constants.CurveMaxMonths)
			}
		}
		if !slices.Equal(got, wantCoverage[string(id)]) {
			t.Errorf("%s coverage = %v, want %v", id, got, wantCoverage[string(id)])
		}
	}
}

func TestSourcesNeverOffersUKWHO(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	res, err := e.client.ListGrowthSources(context.Background(), as(ana, &apiv1.ListGrowthSourcesRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	var ids []string
	for _, s := range res.Msg.GetSources() {
		ids = append(ids, s.GetId())
	}
	if !slices.Equal(ids, []string{"who", "cdc"}) {
		t.Errorf("ids = %v, want exactly who and cdc", ids)
	}
}

func TestVaccineSchemasAndCatalogue(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	schemas, err := e.client.ListVaccineSchemas(ctx, as(ana, &apiv1.ListVaccineSchemasRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	var ids []string
	for _, s := range schemas.Msg.GetSchemas() {
		ids = append(ids, s.GetId())
		if s.GetName() == "" || s.GetAuthority() == "" || s.GetEdition() == "" || s.GetRetrieved() == "" || s.GetOriginUrl() == "" ||
			s.GetLicence() == "" || s.GetAttribution() == "" {
			t.Errorf("schema %v lacks a field", s)
		}
	}
	if !slices.Equal(ids, []string{"us", "uk", "mx"}) {
		t.Errorf("schema ids = %v", ids)
	}
	cat, err := e.client.GetVaccineCatalogue(ctx, as(ana, &apiv1.GetVaccineCatalogueRequest{}))
	if err != nil {
		t.Fatal(err)
	}
	if a := cat.Msg.GetAntigens(); len(a) == 0 || a[0].GetId() == "" || a[0].GetName() == "" {
		t.Errorf("antigens = %v", a)
	}
	if p := cat.Msg.GetProducts(); len(p) == 0 || p[0].GetId() == "" || p[0].GetName() == "" || len(p[0].GetAntigens()) == 0 {
		t.Errorf("products = %v", p)
	}
}

func TestFailedVaccineLoadIsUnavailable(t *testing.T) {
	e := newEnv(t)
	ctx := context.Background()
	_, ana := e.asParent(t, "ana")
	t.Cleanup(service.SetLoadCatalogueVaccines(func() error { return errors.New("vaccines: schedules unavailable") }))
	_, err := e.client.ListVaccineSchemas(ctx, as(ana, &apiv1.ListVaccineSchemasRequest{}))
	wantRefusal(t, "schemas", err, connect.CodeUnavailable, "unavailable", "")
	_, err = e.client.GetVaccineCatalogue(ctx, as(ana, &apiv1.GetVaccineCatalogueRequest{}))
	wantRefusal(t, "catalogue", err, connect.CodeUnavailable, "unavailable", "")
	if !strings.Contains(e.log.String(), "schedules unavailable") {
		t.Errorf("the cause is not logged:\n%s", e.log.String())
	}
}

func TestProviderState(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	res, err := e.client.GetProviderState(context.Background(), as(ana, &apiv1.GetProviderStateRequest{}))
	if err != nil || !res.Msg.GetSearchEnabled() {
		t.Errorf("flag on: %v %v", res, err)
	}
	off := newEnvWith(t, map[string]string{"NPI_SEARCH": ""}, service.Options{})
	_, ana = off.asParent(t, "ana")
	res, err = off.client.GetProviderState(context.Background(), as(ana, &apiv1.GetProviderStateRequest{}))
	if err != nil || res.Msg.GetSearchEnabled() {
		t.Errorf("flag off: %v %v", res, err)
	}
}

// oneProvider is an NPPES page with one active NPI-1 record practising in Port Angeles, WA (fictional).
const oneProvider = `{"result_count":1,"results":[{"number":"9123456789","enumeration_type":"NPI-1",
	"basic":{"first_name":"AVERY","last_name":"QUILLFEATHER","credential":"MD","status":"A"},
	"addresses":[{"address_purpose":"LOCATION","address_1":"12 PINE ST","city":"PORT ANGELES","state":"WA",
	"postal_code":"983620000","telephone_number":"360-555-0100"}],
	"taxonomies":[{"desc":"Pediatrics","primary":true}]}]}`

// searchRequest is base with over applied, a nil value unsetting a field, read as the request's JSON.
func searchRequest(t *testing.T, base, over map[string]any) *apiv1.SearchProvidersRequest {
	t.Helper()
	m := map[string]any{}
	for k, v := range base {
		m[k] = v
	}
	for k, v := range over {
		if v == nil {
			delete(m, k)
		} else {
			m[k] = v
		}
	}
	b, err := json.Marshal(m)
	if err != nil {
		t.Fatal(err)
	}
	req := &apiv1.SearchProvidersRequest{}
	if err := protojson.Unmarshal(b, req); err != nil {
		t.Fatal(err)
	}
	return req
}

func personSearch(t *testing.T, over map[string]any) *apiv1.SearchProvidersRequest {
	return searchRequest(t, map[string]any{"kind": "person", "lastName": "quillfeather", "state": "WA"}, over)
}

func (e env) search(token string, req *apiv1.SearchProvidersRequest) (*apiv1.SearchProvidersResponse, error) {
	res, err := e.client.SearchProviders(context.Background(), as(token, req))
	if err != nil {
		return nil, err
	}
	return res.Msg, nil
}

func TestProviderSearchAnswers(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	e.registry.set(http.StatusOK, oneProvider)
	res, err := e.search(ana, personSearch(t, map[string]any{"firstName": "Avery", "city": "Port Angeles", "postalCode": "98362"}))
	if err != nil {
		t.Fatal(err)
	}
	got, _ := protojson.Marshal(res)
	want := `{"results":[{"npi":"9123456789","name":"AVERY QUILLFEATHER","credential":"MD","taxonomy":"Pediatrics",` +
		`"address":"12 PINE ST, PORT ANGELES, WA 98362","phone":"360-555-0100"}]}`
	if strings.ReplaceAll(string(got), " ", "") != strings.ReplaceAll(want, " ", "") {
		t.Errorf("search: %s, want %s", got, want)
	}
	e.registry.set(http.StatusOK, `{"result_count":0,"results":[]}`)
	org := searchRequest(t, map[string]any{"kind": "organization", "organization": "A&B Kids 2", "state": "wa"}, nil)
	if res, err := e.search(ana, org); err != nil || len(res.GetResults()) != 0 || res.GetMore() {
		t.Errorf("empty organization search: %v %v", res, err)
	}
	e.registry.set(http.StatusInternalServerError, "")
	_, err = e.search(ana, personSearch(t, map[string]any{"lastName": "other"}))
	wantRefusal(t, "registry error", err, connect.CodeUnavailable, "unavailable", "")
	e.registry.set(http.StatusOK, `{"Errors":[{"description":"Field state requires additional search criteria","field":"state","number":"07"}]}`)
	_, err = e.search(ana, personSearch(t, map[string]any{"lastName": "another"}))
	wantRefusal(t, "registry refusal", err, connect.CodeUnavailable, "unavailable", "")
}

func TestProviderSearchValidation(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	org := func(over map[string]any) *apiv1.SearchProvidersRequest {
		return searchRequest(t, map[string]any{"kind": "organization", "organization": "Quill Clinic", "state": "WA"}, over)
	}
	for _, c := range []struct {
		field string
		req   *apiv1.SearchProvidersRequest
	}{
		{"kind", personSearch(t, map[string]any{"kind": nil})},
		{"kind", personSearch(t, map[string]any{"kind": "clinic", "lastName": "J"})},
		{"last_name", personSearch(t, map[string]any{"lastName": nil})},
		{"last_name", personSearch(t, map[string]any{"lastName": "quil*"})},
		{"last_name", personSearch(t, map[string]any{"lastName": "J", "state": "XX"})},
		{"last_name", personSearch(t, map[string]any{"lastName": "ab$"})},
		{"last_name", personSearch(t, map[string]any{"lastName": "O'Brien 2"})},
		{"last_name", personSearch(t, map[string]any{"lastName": strings.Repeat("a", constants.NPINameMaxLen+1)})},
		{"last_name", personSearch(t, map[string]any{"lastName": " J "})},
		{"last_name", org(map[string]any{"lastName": "Quill"})},
		{"first_name", personSearch(t, map[string]any{"firstName": "a"})},
		{"first_name", org(map[string]any{"firstName": "Avery"})},
		{"organization", personSearch(t, map[string]any{"organization": "Quill Clinic"})},
		{"organization", org(map[string]any{"organization": nil})},
		{"organization", org(map[string]any{"organization": "Quill*"})},
		{"organization", org(map[string]any{"organization": "&B Kids"})},
		{"organization", org(map[string]any{"organization": "Quill $"})},
		{"state", personSearch(t, map[string]any{"state": "XX"})},
		{"state", personSearch(t, map[string]any{"state": nil})},
		{"state", personSearch(t, map[string]any{"state": "Washington", "city": "S"})},
		{"city", personSearch(t, map[string]any{"city": "S"})},
		{"city", personSearch(t, map[string]any{"city": "Seattle 1"})},
		{"postal_code", personSearch(t, map[string]any{"postalCode": "9810"})},
		{"postal_code", personSearch(t, map[string]any{"postalCode": "98101-1234"})},
		{"postal_code", personSearch(t, map[string]any{"postalCode": "9810a"})},
	} {
		before := e.log.String()
		_, err := e.search(ana, c.req)
		wantRefusal(t, c.field, err, connect.CodeInvalidArgument, "invalid", c.field)
		if strings.Contains(strings.TrimPrefix(e.log.String(), before), constants.LogFieldNPIOutcome) {
			t.Errorf("%v: a refusal logged %s", c.req, constants.LogFieldNPIOutcome)
		}
	}
	for _, req := range []*apiv1.SearchProvidersRequest{
		personSearch(t, map[string]any{"firstName": "Mary-Jo", "city": "Coeur d'Alene", "state": "id", "postalCode": "83814"}),
		personSearch(t, map[string]any{"lastName": " St. James ", "state": " PR "}),
		org(map[string]any{"organization": "3 Rivers & Co. Pediatrics", "state": "VI"}),
	} {
		if _, err := e.search(ana, req); err != nil {
			t.Errorf("%v: %v", req, err)
		}
	}
	if e.registry.hits != 3 {
		t.Errorf("the registry saw %d requests, want only the 3 valid ones", e.registry.hits)
	}
}

func TestProviderSearchRateLimit(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	_, bo := e.asParent(t, "bo")
	for i := range constants.NPISearchesPerMinute {
		if _, err := e.search(ana, personSearch(t, nil)); err != nil {
			t.Fatalf("search %d: %v", i+1, err)
		}
	}
	_, err := e.search(ana, personSearch(t, nil))
	wantRefusal(t, "over the limit", err, connect.CodeResourceExhausted, "rate_limited", "")
	if !retryAfter(err, constants.LimiterWindow) {
		t.Errorf("rate_limited without a retry delay of %v: %v", constants.LimiterWindow, err)
	}
	if _, err := e.search(bo, personSearch(t, nil)); err != nil {
		t.Errorf("another parent: %v", err)
	}
	if e.registry.hits != 1 {
		t.Errorf("the registry saw %d requests, want 1 (the rest are cache hits)", e.registry.hits)
	}
}

// npiLines are the service's npi log lines, as their two npi fields.
func npiLines(t *testing.T, log string) (outcomes []string, results []float64) {
	t.Helper()
	for _, line := range strings.Split(strings.TrimSpace(log), "\n") {
		var m map[string]any
		if err := json.Unmarshal([]byte(line), &m); err != nil {
			t.Fatalf("log line %q: %v", line, err)
		}
		o, ok := m[constants.LogFieldNPIOutcome].(string)
		if !ok {
			continue
		}
		n, _ := m[constants.LogFieldNPIResults].(float64)
		outcomes, results = append(outcomes, o), append(results, n)
	}
	return outcomes, results
}

func TestProviderSearchLogsNoTerms(t *testing.T) {
	e := newEnv(t)
	_, ana := e.asParent(t, "ana")
	_, bo := e.asParent(t, "bo")
	terms := map[string]any{"firstName": "Avery", "city": "Port Angeles", "postalCode": "98362"}
	e.registry.set(http.StatusOK, oneProvider)
	e.search(ana, personSearch(t, terms))
	e.registry.set(http.StatusOK, `{"result_count":0,"results":[]}`)
	e.search(ana, personSearch(t, map[string]any{"lastName": "Zanzibarr"}))
	e.search(ana, personSearch(t, terms))
	for range constants.NPISearchesPerMinute - 3 {
		e.search(ana, personSearch(t, terms))
	}
	e.search(ana, personSearch(t, terms))
	e.registry.set(http.StatusInternalServerError, "")
	e.search(bo, personSearch(t, map[string]any{"lastName": "Marchbanks"}))

	outcomes, results := npiLines(t, e.log.String())
	want := []string{"ok", "empty"}
	for range constants.NPISearchesPerMinute - 2 {
		want = append(want, "cache_hit")
	}
	want = append(want, "rate_limited", "upstream_error")
	if !slices.Equal(outcomes, want) {
		t.Errorf("npi outcomes %v, want %v", outcomes, want)
	}
	if results[0] != 1 || results[1] != 0 || results[2] != 1 || results[len(results)-2] != 0 || results[len(results)-1] != 0 {
		t.Errorf("npi results %v", results)
	}
	banned := []string{"quillfeather", "QUILLFEATHER", "Avery", "AVERY", "Port Angeles", "PORT ANGELES", "98362", "Zanzibarr",
		"Marchbanks", "12 PINE", "360-555-0100", "9123456789", "Pediatrics"}
	wantNoLeak(t, e.log.String(), banned...)
	for _, b := range banned {
		if strings.Contains(strings.ToLower(e.log.String()), strings.ToLower(b)) {
			t.Errorf("the log carries %q", b)
		}
	}
}

func TestProviderSearchFollowsFlag(t *testing.T) {
	e := newEnvWith(t, map[string]string{"NPI_SEARCH": ""}, service.Options{})
	_, ana := e.asParent(t, "ana")
	_, err := e.search(ana, personSearch(t, nil))
	wantCode(t, "flag off", err, connect.CodeUnimplemented)
	if e.registry.hits != 0 {
		t.Errorf("the registry saw %d requests with the flag off", e.registry.hits)
	}
}

// retryAfter reports whether err carries google.rpc.RetryInfo with delay d.
func retryAfter(err error, d time.Duration) bool {
	ce := new(connect.Error)
	if !errors.As(err, &ce) {
		return false
	}
	for _, det := range ce.Details() {
		if v, derr := det.Value(); derr == nil {
			if ri, ok := v.(*errdetails.RetryInfo); ok && ri.GetRetryDelay().AsDuration() == d {
				return true
			}
		}
	}
	return false
}
