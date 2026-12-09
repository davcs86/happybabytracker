package store

import (
	"context"
	"database/sql"

	"github.com/davcs86/happybabytracker/api/internal/model"
)

// insertSleep inserts past create's checks, for the running-index backstop test.
func insertSleep(ctx context.Context, tx *sql.Tx, v model.SleepSession) error {
	return sleepTimers.insert(ctx, tx, v)
}
