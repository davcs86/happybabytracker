package httpapi

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/npi"
	"github.com/davcs86/happybabytracker/api/internal/push"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// Access is the one class a route declares; the middleware enforces it.
type Access int

const (
	Open      Access = iota // no token
	Internal                // internal token only
	Session                 // any valid session
	Admin                   // admin session
	Parent                  // parent session
	Caregiver               // parent with any role on {kid}
	Guardian                // parent with the guardian role on {kid}
)

type Route struct {
	Method, Pattern string
	Access          Access
	Handler         http.HandlerFunc
}

type Deps struct {
	Store          *store.Store
	Cfg            config.Config
	Limiter        *auth.Limiter
	Now            func() time.Time
	LastTick       func() time.Time // the reminder worker's last finished tick; required
	Log            *slog.Logger
	Push           push.Sender    // nil when Web Push is off
	Resolver       push.Resolver  // registration's DNS check; unused under HBT_ALLOW_FAKE_PUSH
	VAPIDPublicKey string         // empty when Web Push is off
	PushRecorder   *push.Recorder // nil unless HBT_ALLOW_FAKE_PUSH=1
	NPI            *npi.Searcher  // nil unless NPI_SEARCH=1
	NPILimiter     *auth.Limiter  // the per-parent search limit; set with NPI
}

// Routes is the only place routes are declared.
func Routes(d Deps) []Route {
	if d.LastTick == nil {
		panic("httpapi: Deps.LastTick is required")
	}
	routes := []Route{
		{http.MethodGet, "/healthz", Open, Health(d.Store, d.Now, d.LastTick)},
		{http.MethodGet, "/healthz/reminders", Open, RemindersHealth(d.Store, d.Now)},
		{http.MethodPost, "/v1/session", Internal, d.login},
		{http.MethodPost, "/v1/session/oidc", Internal, d.oidcLogin},
		{http.MethodGet, "/v1/auth", Internal, d.authMode},
		{http.MethodGet, "/v1/session", Session, d.currentSession},
		{http.MethodDelete, "/v1/session", Session, d.logout},

		{http.MethodPost, "/v1/admin/parents", Admin, d.createParent},
		{http.MethodGet, "/v1/admin/parents", Admin, d.listParents},
		{http.MethodPost, "/v1/admin/parents/{parent}/reset-link", Admin, d.resetLink},
		{http.MethodPost, "/v1/admin/parents/{parent}/disable", Admin, d.setDisabled(true)},
		{http.MethodPost, "/v1/admin/parents/{parent}/enable", Admin, d.setDisabled(false)},
		{http.MethodPost, "/v1/admin/parents/{parent}/unlink-sso", Admin, d.unlinkParentSSO},

		{http.MethodGet, "/v1/tokens/{token}", Internal, d.peekToken},
		{http.MethodPost, "/v1/tokens/{token}/redeem", Internal, d.redeemToken},
		{http.MethodPost, "/v1/tokens/{token}/redeem-oidc", Internal, d.redeemTokenOIDC},

		{http.MethodPatch, "/v1/me", Parent, d.updateProfile},
		{http.MethodPost, "/v1/me/password", Parent, d.changePassword},
		{http.MethodGet, "/v1/me/sessions", Parent, d.listSessions},
		{http.MethodDelete, "/v1/me/sessions/{session}", Parent, d.deleteSession},

		{http.MethodGet, "/v1/push", Parent, d.pushState},
		{http.MethodGet, "/v1/me/push-devices", Parent, d.listDevices},
		{http.MethodPut, "/v1/me/push-devices", Parent, d.upsertDevice},
		{http.MethodPatch, "/v1/me/push-devices/{device}", Parent, d.renameDevice},
		{http.MethodDelete, "/v1/me/push-devices/{device}", Parent, d.deleteDevice},
		{http.MethodGet, "/v1/me/ntfy", Parent, d.ntfyState},
		{http.MethodPut, "/v1/me/ntfy", Parent, d.setNtfyTopic(false)},
		{http.MethodPost, "/v1/me/ntfy/regenerate", Parent, d.setNtfyTopic(true)},
		{http.MethodDelete, "/v1/me/ntfy", Parent, d.deleteNtfyTopic},

		{http.MethodGet, "/v1/growth-sources", Parent, d.growthSources},
		{http.MethodGet, "/v1/vaccine-schemas", Parent, d.vaccineSchemas},
		{http.MethodGet, "/v1/vaccine-catalogue", Parent, d.vaccineCatalogue},
		{http.MethodGet, "/v1/providers", Parent, d.providerState},
	}
	if d.PushRecorder != nil {
		routes = append(routes, Route{http.MethodGet, "/v1/_test/pushes", Internal, d.testPushes})
	}
	if d.NPI != nil {
		routes = append(routes, Route{http.MethodPost, "/v1/providers/search", Parent, d.searchProviders})
	}
	return routes
}

// NewHandler panics when real Web Push is wired without the resolver registration needs: a boot error, not a request one.
func NewHandler(d Deps) http.Handler {
	if d.Push != nil && !d.Cfg.AllowFakePush && d.Resolver == nil {
		panic("httpapi: Web Push needs a resolver")
	}
	return newMux(d, Routes(d))
}

// newMux sends every request, matched or not, through the middleware.
func newMux(d Deps, routes []Route) http.Handler {
	mux := http.NewServeMux()
	for _, rt := range routes {
		mux.Handle(rt.Method+" "+rt.Pattern, d.guard(rt.Method+" "+rt.Pattern, rt.Access, rt.Handler))
	}
	mux.Handle("/", d.guard("unmatched", Internal, func(w http.ResponseWriter, _ *http.Request) {
		respondError(w, http.StatusNotFound, "not_found")
	}))
	return mux
}
