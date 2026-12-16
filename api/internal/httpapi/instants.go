package httpapi

import "time"

func instantString(t time.Time) string { return t.UTC().Format(time.RFC3339) }

func optionalInstant(t *time.Time) *string {
	if t == nil {
		return nil
	}
	s := instantString(*t)
	return &s
}
