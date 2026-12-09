package store

import (
	"context"
	"database/sql"
	"testing"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// insertSleep inserts past create's checks, for the running-index backstop test.
func insertSleep(ctx context.Context, tx *sql.Tx, v model.SleepSession) error {
	return sleepTimers.insert(ctx, tx, v)
}

// A registry exclusion only holds if a timer table enforces it on start.
func TestEveryRegistryExclusionIsEnforced(t *testing.T) {
	enforced := map[string]string{sleepTimers.table: sleepTimers.other, tummyTimers.table: tummyTimers.other}
	for _, m := range model.Registry {
		if m.Excludes == "" {
			continue
		}
		excluded, _ := model.Info(m.Excludes)
		if got, ok := enforced[m.Table]; !ok || got != excluded.Table {
			t.Errorf("module %q excludes %q, but no timer table refuses its start on that", m.ID, m.Excludes)
		}
	}
}
