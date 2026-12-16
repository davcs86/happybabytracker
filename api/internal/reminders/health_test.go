package reminders

import (
	"context"
	"testing"
	"time"

	"github.com/davcs86/happybabytracker/api/internal/constants"
)

// TestHealthWorkerStaleness is the legacy /healthz worker rule (httpapi TestHealthWorkerStaleness), now the worker's
// health.Check that /healthz runs after the store's.
func TestHealthWorkerStaleness(t *testing.T) {
	stale := constants.WorkerStaleAfter
	t0 := at(14, 0)
	for _, tc := range []struct {
		name     string
		lastTick time.Time // zero: the worker has not finished a tick
		now      time.Time
		ok       bool
	}{
		{"ticked just now", t0, t0, true},
		{"ticked a full window ago", t0, t0.Add(stale), true},
		{"ticked just over a window ago", t0, t0.Add(stale + time.Nanosecond), false},
		{"no tick yet, a fresh start", time.Time{}, t0.Add(stale), true},
		{"no tick yet, past the first window", time.Time{}, t0.Add(stale + time.Nanosecond), false},
		{"a tick older than the start counts from the start", t0.Add(-time.Hour), t0.Add(stale), true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			w := New(Deps{})
			if !tc.lastTick.IsZero() {
				w.last.Store(tc.lastTick.UnixNano())
			}
			now := t0 // the process starts at t0
			c := w.Check(func() time.Time { return now })
			now = tc.now
			if c.Name != "reminders" {
				t.Errorf("check name %q", c.Name)
			}
			if err := c.Func(context.Background()); (err == nil) != tc.ok {
				t.Fatalf("check: %v, want ok %v", err, tc.ok)
			}
		})
	}
}
