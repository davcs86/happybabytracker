// Package kidapi serves the RPCs on kids and their records: kids, access, trackers, health records, the timeline and
// the downloads. The kit's chain has authenticated, validated and authorized every call (kid is deny_as_not_found).
package kidapi

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/model"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// Deps is what the handlers read: the store, the settings and the clock.
type Deps struct {
	Store *store.Store
	Cfg   config.Config
	Now   func() time.Time
	// PushOn is true when Web Push is configured (both VAPID variables).
	PushOn bool
}

// API implements the kid RPCs of HappybabytrackerServiceHandler; service.Service embeds it.
type API struct {
	d   Deps
	log *slog.Logger
}

// New returns the API over d; log receives the causes of internal errors, never request content.
func New(d Deps, log *slog.Logger) *API {
	if d.Now == nil {
		d.Now = time.Now
	}
	return &API{d: d, log: log}
}

type ctxKey int

const (
	principalKey ctxKey = iota
	kidRoleKey
)

// PrincipalFrom is the caller as a parent; the bridge sets it from the kit's principal.
func PrincipalFrom(ctx context.Context) model.Principal {
	p, _ := ctx.Value(principalKey).(model.Principal)
	return p
}

// KidRoleFrom is the caller's role on the kid in the request; zero outside a kid's RPC.
func KidRoleFrom(ctx context.Context) model.Role {
	r, _ := ctx.Value(kidRoleKey).(model.Role)
	return r
}

// respondNoKid is the one 404 for an unknown kid and for no grant, so the two stay byte-identical.
func respondNoKid(w http.ResponseWriter) { respondError(w, http.StatusNotFound, "not_found") }

// pushOn answers 409 push_unavailable and is false while Web Push is off.
func (d Deps) pushOn(w http.ResponseWriter) bool {
	if !d.PushOn {
		respondError(w, http.StatusConflict, "push_unavailable")
		return false
	}
	return true
}

// ntfyOn answers 409 ntfy_unavailable and is false while ntfy is off.
func (d Deps) ntfyOn(w http.ResponseWriter) bool {
	if !d.Cfg.NtfyEnabled {
		respondError(w, http.StatusConflict, "ntfy_unavailable")
		return false
	}
	return true
}
