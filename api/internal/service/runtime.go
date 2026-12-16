package service

import (
	"context"
	"errors"
	"net"
	"net/http"
	"time"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	"github.com/davcs86/homelab-tenant-kit/go/app"
	"github.com/davcs86/homelab-tenant-kit/go/directory"
	"github.com/davcs86/homelab-tenant-kit/go/rpc"
	"github.com/davcs86/homelab-tenant-kit/go/session"
	"github.com/davcs86/homelab-tenant-kit/go/useradmin"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/auth"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/constants"
	"github.com/davcs86/happybabytracker/api/internal/hooks"
	"github.com/davcs86/happybabytracker/api/internal/npi"
	"github.com/davcs86/happybabytracker/api/internal/push"
	"github.com/davcs86/happybabytracker/api/internal/service/kidapi"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// Options are a test's; the zero value is serve's: the real clock, the system resolver and the NPI registry.
type Options struct {
	Now func() time.Time
	// Resolver checks a push endpoint's host; unused under HBT_ALLOW_FAKE_PUSH.
	Resolver push.Resolver
	// NPITransport stands in for the NPI registry.
	NPITransport http.RoundTripper
}

// Runtime is what Open builds from the environment: the configuration, the store, the kit's user operations with
// the tenant's hooks, and the channels.
type Runtime struct {
	Config config.Config
	Store  *store.Store
	Admin  *useradmin.Admin
	Now    func() time.Time
	// Push is nil while Web Push is off; VAPIDPublicKey is then empty.
	Push           push.Sender
	VAPIDPublicKey string
	// Recorder is the fake sender HBT_ALLOW_FAKE_PUSH=1 puts in place of Push; tests read its sends in process.
	Recorder *push.Recorder
	Resolver push.Resolver
	// NPI is nil unless NPI_SEARCH=1; NPILimiter is then its per-parent limit.
	NPI        *npi.Searcher
	NPILimiter *auth.Limiter
	// Sessions starts the session of a redeemed link, with tenantkit.yaml's lifetimes (sessionPolicies).
	Sessions *session.Manager
	// LinkLimiter is RedeemLink's per-address limit.
	LinkLimiter *auth.Limiter
	// OIDCIssuer is OIDC_ISSUER, the only issuer RedeemInviteSSO accepts; empty accepts none.
	OIDCIssuer string
}

// groupPrefix starts each directory group that grants a role: tenantkit.yaml's name and a dash, as main.go's.
const groupPrefix = "happybabytracker-"

// sessionPolicies are tenantkit.yaml's sessions, as main.go's sessionPolicy and sessionRolePolicies.
func sessionPolicies() (session.Policy, map[string]session.Policy) {
	return session.Policy{TTL: constants.AdminSessionTTL, TouchInterval: constants.SessionTouchInterval},
		map[string]session.Policy{store.RoleParent: {TTL: constants.ParentSessionTTL, Sliding: true, TouchInterval: constants.SessionTouchInterval}}
}

// Open reads the environment (config.Load) and builds the runtime over the kit's database. serve calls it from
// tasks.List, before any listener starts; a refusal stops serve.
func (s *Service) Open(_ context.Context, d app.Deps, o Options) error {
	if s.rt != nil {
		return errors.New("service: already open")
	}
	cfg, err := config.Load(d.Getenv)
	if err != nil {
		return err
	}
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		return err
	}
	rt := &Runtime{Config: cfg, Store: store.New(s.db, roles), Now: o.Now, Resolver: o.Resolver,
		Admin: useradmin.New(s.db, roles, s.log, useradmin.WithRoleLossHook(hooks.RoleLoss), useradmin.WithPreChangeHook(hooks.PreChange),
			useradmin.WithSignInChanges(directory.SignIn)),
		OIDCIssuer: d.Getenv("OIDC_ISSUER")}
	if rt.Now == nil {
		rt.Now = time.Now
	}
	if rt.Resolver == nil {
		rt.Resolver = net.DefaultResolver
	}
	if cfg.VAPIDKey != nil {
		if cfg.AllowFakePush {
			rt.Recorder = &push.Recorder{}
			rt.Push = rt.Recorder
		} else {
			sig, err := push.NewSigner(cfg.VAPIDKey, cfg.VAPIDSubject)
			if err != nil {
				return err
			}
			rt.Push = push.NewSender(sig, time.Now)
		}
		rt.VAPIDPublicKey = push.PublicKey(cfg.VAPIDKey)
	}
	internal, err := rpc.InternalTokenAuthenticator(cfg.InternalAPIToken)
	if err != nil {
		return err
	}
	def, perRole := sessionPolicies()
	if rt.Sessions, err = session.NewManager(s.db, internal, def.TTL, session.WithPolicies(def, perRole), session.WithLogger(s.log)); err != nil {
		return err
	}
	rt.LinkLimiter = auth.NewLimiter(constants.LoginAttemptsPerMinute, rt.Now)
	if cfg.NPISearch {
		rt.NPI, rt.NPILimiter = npi.New(o.NPITransport, rt.Now, cfg.NPIRegistryURL), auth.NewLimiter(constants.NPISearchesPerMinute, rt.Now)
	}
	s.rt = rt
	s.API = kidapi.New(kidapi.Deps{Store: rt.Store, Cfg: cfg, Now: rt.Now, PushOn: rt.Push != nil}, s.log)
	return nil
}

// Runtime is what Open built; nil before Open.
func (s *Service) Runtime() *Runtime { return s.rt }
