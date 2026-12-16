// Package tasks holds happybabytracker's background tasks and health checks, which serve starts after migrations.
package tasks

import (
	"context"

	"github.com/davcs86/homelab-tenant-kit/go/app"
	"github.com/davcs86/homelab-tenant-kit/go/health"

	"github.com/davcs86/happybabytracker/api/internal/service"
)

// List returns the tasks serve runs until shutdown and the checks /healthz adds after the store's. A task that
// returns or panics before shutdown stops serve. It first opens the service from the environment: a refused setting
// refuses start-up.
func List(svc *service.Service, d app.Deps) ([]app.Task, []health.Check, error) {
	if err := svc.Open(context.Background(), d, service.Options{}); err != nil {
		return nil, nil, err
	}
	return nil, nil, nil
}
