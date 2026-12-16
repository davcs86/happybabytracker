package service

import (
	"context"
	"errors"
	"log/slog"
	"math"
	"regexp"
	"slices"
	"strings"

	"connectrpc.com/connect"
	"github.com/davcs86/homelab-tenant-kit/go/principal"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"

	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/growth"
	"github.com/davcs86/happybabytracker/api/internal/npi"
	"github.com/davcs86/happybabytracker/api/internal/vaccines"
	apiv1 "github.com/davcs86/happybabytracker/gen/happybabytracker/v1"
)

// sourceMeasures is the order measures are listed in a source's coverage.
var sourceMeasures = []growth.Measure{growth.Weight, growth.Length, growth.Head, growth.BMI}

// loadCatalogueVaccines is replaced by tests to simulate embedded schedules that failed to load.
var loadCatalogueVaccines = vaccines.Load

var (
	npiNameRE = regexp.MustCompile(constants.NPINamePattern)
	npiOrgRE  = regexp.MustCompile(constants.NPIOrgPattern)
)

// growthSource spans both sexes' tables, so a measure is listed when either sex has one.
func growthSource(info growth.Info) *apiv1.GrowthSourceInfo {
	v := &apiv1.GrowthSourceInfo{Id: string(info.ID), Name: info.Name, Attribution: info.Attribution, Licence: info.Licence,
		Version: info.Version, OriginUrl: info.OriginURL, Retrieved: info.Retrieved, Coverage: []*apiv1.GrowthSourceCoverage{}}
	for _, m := range sourceMeasures {
		c := &apiv1.GrowthSourceCoverage{Measure: string(m), FromMonths: math.Inf(1), ToMonths: math.Inf(-1)}
		found := false
		for _, sex := range []growth.Sex{growth.Female, growth.Male} {
			if from, to, ok := growth.Coverage(info.ID, m, sex); ok {
				c.FromMonths, c.ToMonths, found = min(c.FromMonths, from), max(c.ToMonths, to), true
			}
		}
		// Capped so a client never asks curves for more than a curves request accepts.
		c.ToMonths = min(c.ToMonths, constants.CurveMaxMonths)
		if found {
			v.Coverage = append(v.Coverage, c)
		}
	}
	return v
}

func (s *Service) ListGrowthSources(ctx context.Context, _ *connect.Request[apiv1.ListGrowthSourcesRequest]) (*connect.Response[apiv1.ListGrowthSourcesResponse], error) {
	if err := growth.Load(); err != nil {
		return nil, s.internal(ctx, "load growth tables", err)
	}
	res := &apiv1.ListGrowthSourcesResponse{Sources: []*apiv1.GrowthSourceInfo{}}
	for _, src := range growth.Sources {
		if info, ok := growth.SourceInfo(src); ok {
			res.Sources = append(res.Sources, growthSource(info))
		}
	}
	return connect.NewResponse(res), nil
}

// vaccinesLoaded answers unavailable, logging the cause, when the embedded schedules failed to load.
func (s *Service) vaccinesLoaded(ctx context.Context) error {
	if err := loadCatalogueVaccines(); err != nil {
		s.log.ErrorContext(ctx, "service: load vaccine schedules failed", slog.String("error", err.Error()))
		return rpc.Refuse(connect.CodeUnavailable, "unavailable")
	}
	return nil
}

func (s *Service) ListVaccineSchemas(ctx context.Context, _ *connect.Request[apiv1.ListVaccineSchemasRequest]) (*connect.Response[apiv1.ListVaccineSchemasResponse], error) {
	if err := s.vaccinesLoaded(ctx); err != nil {
		return nil, err
	}
	res := &apiv1.ListVaccineSchemasResponse{Schemas: []*apiv1.VaccineSchemaInfo{}}
	for _, v := range vaccines.Schemas() {
		res.Schemas = append(res.Schemas, &apiv1.VaccineSchemaInfo{Id: v.ID, Name: v.Name, Authority: v.Authority,
			Edition: v.Edition, Retrieved: v.Retrieved, OriginUrl: v.OriginURL, Licence: v.Licence, Attribution: v.Attribution})
	}
	return connect.NewResponse(res), nil
}

func (s *Service) GetVaccineCatalogue(ctx context.Context, _ *connect.Request[apiv1.GetVaccineCatalogueRequest]) (*connect.Response[apiv1.GetVaccineCatalogueResponse], error) {
	if err := s.vaccinesLoaded(ctx); err != nil {
		return nil, err
	}
	res := &apiv1.GetVaccineCatalogueResponse{Antigens: []*apiv1.VaccineAntigen{}, Products: []*apiv1.VaccineProduct{}}
	for _, a := range vaccines.Antigens() {
		res.Antigens = append(res.Antigens, &apiv1.VaccineAntigen{Id: a.ID, Name: a.Name})
	}
	for _, p := range vaccines.Products() {
		res.Products = append(res.Products, &apiv1.VaccineProduct{Id: p.ID, Name: p.Name, Antigens: p.Antigens})
	}
	return connect.NewResponse(res), nil
}

// GetProviderState says whether search is on, so the UI needs no flag of its own (visits spec 10).
func (s *Service) GetProviderState(context.Context, *connect.Request[apiv1.GetProviderStateRequest]) (*connect.Response[apiv1.GetProviderStateResponse], error) {
	return connect.NewResponse(&apiv1.GetProviderStateResponse{SearchEnabled: s.rt.NPI != nil}), nil
}

// searchText is v trimmed: unset is fine unless required, set is refused unless allowed, and it must match re.
func searchText(v *string, allowed, required bool, re *regexp.Regexp) (string, bool) {
	if v == nil {
		return "", !required
	}
	t := strings.TrimSpace(*v)
	return t, allowed && re.MatchString(t)
}

// providerQuery validates in (plan 10 B4) and names the first invalid field in request order; "" when valid.
func providerQuery(in *apiv1.SearchProvidersRequest) (npi.Query, string) {
	var q npi.Query
	if in.Kind == nil || (in.GetKind() != string(npi.Person) && in.GetKind() != string(npi.Organization)) {
		return q, "kind"
	}
	q.Kind = npi.Kind(in.GetKind())
	person := q.Kind == npi.Person
	var ok bool
	if q.LastName, ok = searchText(in.LastName, person, person, npiNameRE); !ok {
		return q, "last_name"
	}
	if q.FirstName, ok = searchText(in.FirstName, person, false, npiNameRE); !ok {
		return q, "first_name"
	}
	if q.Organization, ok = searchText(in.Organization, !person, !person, npiOrgRE); !ok {
		return q, "organization"
	}
	if in.State == nil {
		return q, "state"
	}
	if q.State = strings.ToUpper(strings.TrimSpace(in.GetState())); !slices.Contains(constants.NPIStates, q.State) {
		return q, "state"
	}
	if q.City, ok = searchText(in.City, true, false, npiNameRE); !ok {
		return q, "city"
	}
	if in.PostalCode != nil {
		if q.PostalCode = in.GetPostalCode(); len(q.PostalCode) != constants.NPIPostalCodeLen || strings.Trim(q.PostalCode, "0123456789") != "" {
			return q, "postal_code"
		}
	}
	return q, ""
}

// SearchProviders checks the request, then the per-parent limit (cache hits count), then searches; it logs the
// outcome and the result count, never a term.
func (s *Service) SearchProviders(ctx context.Context, req *connect.Request[apiv1.SearchProvidersRequest]) (*connect.Response[apiv1.SearchProvidersResponse], error) {
	if s.rt.NPI == nil {
		return nil, connect.NewError(connect.CodeUnimplemented, errors.New("provider search is off"))
	}
	q, field := providerQuery(req.Msg)
	if field != "" {
		return nil, refuseInvalid(field)
	}
	note := func(outcome npi.Outcome, results int) {
		s.log.InfoContext(ctx, "npi search", slog.String(constants.LogFieldNPIOutcome, string(outcome)),
			slog.Int(constants.LogFieldNPIResults, results))
	}
	if !s.rt.NPILimiter.Allow("npi:" + principal.FromContext(ctx).UserID) {
		note(npi.RateLimited, 0)
		return nil, rpc.Refuse(connect.CodeResourceExhausted, "rate_limited", rpc.WithRetryAfter(constants.LimiterWindow))
	}
	page, outcome, err := s.rt.NPI.Search(ctx, q)
	note(outcome, len(page.Results))
	if err != nil {
		return nil, rpc.Refuse(connect.CodeUnavailable, "unavailable")
	}
	res := &apiv1.SearchProvidersResponse{Results: make([]*apiv1.ProviderRecord, len(page.Results)), More: page.More}
	for i, r := range page.Results {
		res.Results[i] = &apiv1.ProviderRecord{Npi: r.NPI, Name: r.Name, Credential: r.Credential, Taxonomy: r.Taxonomy,
			Address: r.Address, Phone: r.Phone}
	}
	return connect.NewResponse(res), nil
}
