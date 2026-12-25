//go:build !race

package store

import "time"

// The step of a walk through the hours, and what divides the rounds of a random one: walk_race_test.go says why.
const (
	walkStep = time.Minute
	roundsBy = 1
)
