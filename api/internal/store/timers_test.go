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

// Every registry exclusion needs a timer table that carries it; the Refused tests prove the refusal.
func TestEveryRegistryExclusionHasATimerTable(t *testing.T) {
	enforced := map[string]string{sleepTimers.table: sleepTimers.other, tummyTimers.table: tummyTimers.other}
	for _, m := range model.Registry {
		if m.Excludes == "" {
			continue
		}
		excluded, _ := model.Info(m.Excludes)
		if got, ok := enforced[m.Table]; !ok || got != excluded.Table {
			t.Errorf("module %q excludes %q, but no timer table carries that exclusion", m.ID, m.Excludes)
		}
	}
}
