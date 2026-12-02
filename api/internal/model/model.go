// Package model holds the domain types shared by the store and the HTTP layer.
package model

import (
	"time"

	"github.com/google/uuid"
)

// NewID returns a new UUIDv7 string.
func NewID() string {
	return uuid.Must(uuid.NewV7()).String()
}

// Role is a parent's access to one kid: "guardian" or "caregiver".
type Role string

const (
	RoleGuardian  Role = "guardian"
	RoleCaregiver Role = "caregiver"
)

// One-time token kinds.
const (
	TokenInvite = "invite"
	TokenReset  = "reset"
)

// Principal is who a request acts as; Kind is "admin" (AdminID set) or "parent" (ParentID set).
type Principal struct {
	Kind      string
	ParentID  string
	AdminID   string
	SessionID string
	ExpiresAt time.Time
	ReauthAt  time.Time // zero when the session never re-authenticated
}

type Units struct {
	Weight, Length, Volume, Temp string
}

type Parent struct {
	ID, Username, DisplayName string
	Disabled, HasPassword     bool
	SSOLinked                 bool // holds an identity whose provider is not local
	Units                     Units
	CreatedAt                 time.Time
	PasswordChangedAt         *time.Time // nil when the local password predates the column or is unset
}

// Admin is the one admin principal; it is never a parent and holds no kid access.
type Admin struct {
	ID, Username           string
	HasPassword, SSOLinked bool
	CreatedAt              time.Time
}

// PendingLink is a parent's unused one-time token; an expired one is still pending.
type PendingLink struct {
	Kind      string
	ExpiresAt time.Time
}

type SessionInfo struct {
	ID                    string
	DeviceLabel           string // empty when the sign-in sent none
	CreatedAt, LastSeenAt time.Time
	Current               bool
}

type Kid struct {
	ID, Name, BirthDate, Sex, TimeZone string
	GestationWeeks, GestationDays      *int
	GrowthSource                       string  // a growth.Source: "who" or "cdc"
	VaccineSchema                      *string // a vaccines schedule id; nil until a guardian chooses one
	ReminderOverdueMinutes             int     // minutes after a due time before a reminder counts as overdue
	TummyGoalMinutes                   int     // the daily tummy-time goal
}

// Administration is one vaccination visit's dose: one stored row per antigen, sharing ID; Antigens are sorted.
type Administration struct {
	ID, KidID, GivenOn          string
	Antigens                    []string
	Lot, Product, Note, VisitID *string
	CreatedBy, UpdatedBy        string
	CreatedAt, UpdatedAt        time.Time
}

// VaccineDose is one stored row: one antigen of the administration it belongs to.
type VaccineDose struct {
	ID, KidID, Administration, Antigen, GivenOn string
	Lot, Product, Note, VisitID                 *string
	CreatedBy, UpdatedBy                        string
	CreatedAt, UpdatedAt                        time.Time
}

type KidWithRole struct {
	Kid
	Role Role
}

type Grant struct {
	ParentID, Username, DisplayName string
	Role                            Role
	Disabled                        bool
}

// PushDevice is a parent's Web Push subscription as the API shows it: never the endpoint or the keys.
type PushDevice struct {
	ID, Label string
	CreatedAt time.Time
	Kids      []string // kids the device is opted in for that the parent still holds a grant on
}

// NtfyTopic is a parent's ntfy topic; it is shown only to that parent.
type NtfyTopic struct {
	Topic string
	Kids  []string // kids opted in that the parent still holds a grant on
}
