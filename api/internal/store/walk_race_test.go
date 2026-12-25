//go:build race

package store

import "time"

// The race detector makes a walk 16 times slower and, in its one goroutine, has nothing to find: the walk is coarser here,
// and at full depth without the detector, in the store-walks job of .github/workflows/tenant.yml.
const (
	walkStep = 5 * time.Minute
	roundsBy = 8
)
