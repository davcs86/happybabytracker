// Package tasks holds happybabytracker's background tasks and health checks, which serve starts after migrations.
package tasks

import (
	"context"

	"github.com/davcs86/homelab-tenant-kit/go/app"
	"github.com/davcs86/homelab-tenant-kit/go/health"

	"github.com/davcs86/happybabytracker/api/internal/ntfy"
	"github.com/davcs86/happybabytracker/api/internal/reminders"
	"github.com/davcs86/happybabytracker/api/internal/service"
)

// List returns the tasks serve runs until shutdown and the checks /healthz adds after the store's. A task that
// returns or panics before shutdown stops serve. It first opens the service from the environment: a refused setting
// refuses start-up.
func List(svc *service.Service, d app.Deps) ([]app.Task, []health.Check, error) {
	ctx := context.Background()
	if err := svc.Open(ctx, d, service.Options{}); err != nil {
		return nil, nil, err
	}
	rt := svc.Runtime()
	var publisher ntfy.Publisher
	if rt.Config.NtfyEnabled {
		publisher = ntfy.NewPublisher(rt.Config.Ntfy)
	}
	d.Log.Info("channels", "push", onOff(rt.Push != nil), "ntfy", onOff(publisher != nil))
	// Before the first tick: a row left sending may have been delivered, so it is never resent.
	if err := rt.Store.MarkUnconfirmed(ctx); err != nil {
		return nil, nil, err
	}
	w := reminders.New(reminders.Deps{Store: rt.Store, Push: rt.Push, Ntfy: publisher, Origin: rt.Config.PublicOrigin, Now: rt.Now,
		Log: d.Log})
	run := func(ctx context.Context) error {
		w.Run(ctx)
		return nil
	}
	return []app.Task{{Name: "reminders", Run: run}}, []health.Check{w.Check(rt.Now)}, nil
}

func onOff(on bool) string {
	if on {
		return "on"
	}
	return "off"
}
