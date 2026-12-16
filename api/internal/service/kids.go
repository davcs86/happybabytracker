package service

import (
	"log/slog"

	"github.com/davcs86/homelab-tenant-kit/go/acl"
	kitstore "github.com/davcs86/homelab-tenant-kit/go/store"

	aclfiles "github.com/davcs86/happybabytracker/api/acl"
	"github.com/davcs86/happybabytracker/api/internal/config"
	"github.com/davcs86/happybabytracker/api/internal/ntfy"
	"github.com/davcs86/happybabytracker/api/internal/service/kidapi"
	"github.com/davcs86/happybabytracker/api/internal/store"
)

// kidDeps is the kid RPCs' store and settings: PUBLIC_ORIGIN (a visit's calendar link), Web Push on when both VAPID
// variables are set, and ntfy from NTFY_URL; a malformed ntfy setting leaves ntfy off and is logged by name.
func kidDeps(db *kitstore.DB, getenv func(string) string, log *slog.Logger) kidapi.Deps {
	roles, err := acl.LoadRoles(aclfiles.FS, "roles.yaml")
	if err != nil {
		panic("service: roles.yaml: " + err.Error()) // serve loaded the same embedded file before migrating
	}
	cfg := config.Config{PublicOrigin: getenv("PUBLIC_ORIGIN")}
	if cfg.Ntfy, cfg.NtfyEnabled, err = ntfy.LoadConfig(getenv); err != nil {
		log.Error("service: ntfy is off", slog.String("error", err.Error()))
	}
	return kidapi.Deps{Store: store.New(db, roles), Cfg: cfg, PushOn: getenv("VAPID_PRIVATE_KEY") != "" && getenv("VAPID_SUBJECT") != ""}
}
