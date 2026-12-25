// Package constants holds every limit, duration and default of the API; no other package spells one.
package constants

import "time"

const (
	MinPasswordLen      = 12
	MaxPasswordLen      = 256
	MinAdminPasswordLen = 16
	CLIPasswordMaxBytes = 4*MaxPasswordLen + 2
	MinSecretLen        = 32

	InviteTTL            = 72 * time.Hour
	ResetTTL             = 1 * time.Hour
	ParentSessionTTL     = 720 * time.Hour
	SessionTouchInterval = 1 * time.Hour
	AdminSessionTTL      = 12 * time.Hour

	LoginAttemptsPerMinute = 5
	LimiterWindow          = time.Minute
	LimiterMaxKeys         = 10000
	TokenBytes             = 32
	MaxBodyBytes           = 64 << 10

	Argon2MemoryKiB   = 19456
	Argon2Iterations  = 2
	Argon2Parallelism = 1
	Argon2SaltBytes   = 16
	Argon2KeyBytes    = 32

	MaxConcurrentHashes = 2

	UsernamePattern = `^[a-z0-9._-]{3,32}$`

	DeviceLabelPattern = `^[A-Za-z0-9 ]{1,48}$`

	OIDCIssuerMaxLen  = 512
	OIDCSubjectMaxLen = 255

	DisplayNameMinLen = 1
	DisplayNameMaxLen = 64

	KidNameMinLen     = 1
	KidNameMaxLen     = 64
	KidMinBirthDate   = "1900-01-01"
	GestationWeeksMin = 22
	GestationWeeksMax = 44
	GestationDaysMin  = 0
	GestationDaysMax  = 6

	FlOzMicroMLNumerator   = 295735
	FlOzMicroMLDenominator = 10000
	MaxVolumeAmount        = 1 << 24

	GramsPerOzNumerator   = 28349523125
	GramsPerOzDenominator = 1000000000
	MaxWeightAmount       = 1 << 24

	// 1.03 g/ml: an approximation in the range commonly used (1.0–1.03 g/ml); not measured.
	MilkDensityHundredths = 103

	MMPerInchNumerator   = 254
	MMPerInchDenominator = 10
	MaxLengthAmount      = 1 << 24

	TrackerPageDefault   = 50
	TrackerPageMax       = 100
	MaxFutureSkew        = 5 * time.Minute
	MinSessionDuration   = time.Second
	MaxSessionDuration   = 24 * time.Hour
	MaxNoteLen           = 500
	SummaryMaxDays       = 93
	BandOverrideLookback = 60 * 24 * time.Hour
	CursorIDPattern      = `^[A-Za-z0-9-]{1,64}$`

	MinBottleVolumeML = 1
	MaxBottleVolumeML = 1000

	MinPumpingVolumeML = 1
	MaxPumpingVolumeML = 2000

	MaxMealTextLen = 200

	MinWeightGrams     = 200
	MaxWeightGrams     = 250000
	MinLengthMM        = 150
	MaxLengthMM        = 2500
	MinHeadMM          = 150
	MaxHeadMM          = 800
	MaxGrowthPerKid    = 3000
	ZScoreDecimals     = 2
	PercentileDecimals = 1
	BMIDecimals        = 2
	// Percentiles outside [PercentileShownMin, PercentileShownMax] print as a bound (ui/src/lib/constants.ts PERCENTILE_SHOWN).
	PercentileShownMin = 0.1
	PercentileShownMax = 99.9

	BandSecondStartMonths = 12
	BandThirdStartMonths  = 24

	TermGestationDays   = 280
	PretermBelowDays    = 259
	CorrectionEndsYears = 2

	DaysPerMonth          = 30.4375
	CurveFineStepMonths   = 0.5
	CurveCoarseStepMonths = 1
	CurveFineUntilMonths  = 24

	CurveMaxMonths          = 240
	CurveDefaultMinToMonths = 24
	CurveDefaultAheadMonths = 6
	// Display-only factors for the curves' imperial column; stored measurements use the exact ratios above.
	PoundsPerKG = 2.2046226218
	CMPerInch   = 2.54

	MaxVaccineAdministrationsPerKid = 500
	VaccineLotMaxLen                = 40
	VaccineProductMaxLen            = 80
	VaccineDefaultWindowMonths      = 1
	// Schedule ages above about 130 years are refused, per unit.
	VaccineMaxAgeDays   = 47482
	VaccineMaxAgeWeeks  = 6783
	VaccineMaxAgeMonths = 1560
	VaccineMaxAgeYears  = 130
	// A mixed-unit until must lead from by this many mean days, so the window is non-empty for every birth date.
	VaccineMinMixedUnitGapDays = 4

	MaxMedicationsPerKid     = 50
	MaxMedicationDosesPerKid = 5000
	MaxScheduleTimes         = 12
	MinTimesApart            = 30 * time.Minute // Between two times of one course, over midnight too.
	MinEveryHours            = 1
	MaxEveryHours            = 168
	MaxScheduleOccurrences   = 1000 // Occurrences returns the earliest this many, truncated silently.
	MedicationTextMaxLen     = 80
	SymptomOtherMaxLen       = 80
	MinTempCHundredths       = 3000
	MaxTempCHundredths       = 4500

	DefaultReminderOverdueMinutes = 60
	MinReminderOverdueMinutes     = 5
	MaxReminderOverdueMinutes     = 1440

	DefaultTummyGoalMinutes = 30
	MinTummyGoalMinutes     = 5
	MaxTummyGoalMinutes     = 120
	TummyGoalStepMinutes    = 5

	PushDevicesPerParent = 10
	PushLabelMaxLen      = 40
	PushEndpointMaxLen   = 2048
	DefaultPushLabel     = "This device" // a new device's name when the upsert sends none

	NightEndsHour       = 5 // On the kid's clock: what is due before it is still tonight's, as the UI's NIGHT_ENDS says it.
	ReminderTick        = 30 * time.Second
	ReminderExpiry      = 30 * time.Minute
	DoseDoneLead        = 30 * time.Minute
	EarlyDoseShare      = 4                // With the one before missed, a dose is early for a due time only in the last 1/4 of the gap.
	SameDoseWithin      = 30 * time.Minute // A dose less than this after another is the same one, logged twice.
	CloseDueTimes       = time.Hour        // In a course with times this close no dose is: a late one and the next may be that near.
	AnsweringDoses      = 50               // A course's latest doses that decide which due times are answered; all, when none of them stands alone.
	ReminderHealthStale = 15 * time.Minute
	WorkerStaleAfter    = 60 * time.Second
	// A settle outlives the worker's cancelled context by at most this, so a send cut off by shutdown is still stored.
	ReminderSettleTimeout = 5 * time.Second

	PushTTLMax                 = 3600 * time.Second
	PushTimeout                = 10 * time.Second
	PushJWTLifetime            = 12 * time.Hour
	PushResponseMaxBytes       = 4096
	PushResponseHeaderMaxBytes = 8192
	PushIdleConnTimeout        = 30 * time.Second
	DeliveryConcurrency        = 8

	NtfyTimeout          = 10 * time.Second
	NtfyTopicRandomLen   = 22
	NtfyPrefixPattern    = `^[a-z0-9-]{1,32}$`
	NtfyMessageMaxBytes  = 4096
	NtfyResponseMaxBytes = 4096

	DefaultAddr    = ":9210"
	DefaultDataDir = "/data"

	ReadHeaderTimeout = 5 * time.Second
	ReadTimeout       = 15 * time.Second
	WriteTimeout      = 30 * time.Second
	ShutdownTimeout   = 10 * time.Second

	LogFieldCause = "cause"
	LogFieldSlide = "slide"

	LogFieldOutcomeGrowth       = "outcome_growth"
	LogFieldOutcomeVaccinations = "outcome_vaccinations"
	LogFieldOutcomeMedications  = "outcome_medications"
	SlideFailed                 = "failed"
	CauseSQLite                 = "sqlite"
	CauseOtherPrefix            = "other:"

	// ImportPeakMaxBytes is 75% of the API's 128m, the most the one-time import may take (spec decision 25).
	ImportPeakMaxBytes = 96 << 20
)

// VaccineSchedules lists the schedule ids the API may ship, in display order.
var VaccineSchedules = []string{"us", "uk", "mx"}

// ExportModules lists the module ids an export accepts, in model.Modules order.
var ExportModules = []string{"bottles", "nursing", "pumping", "diapers", "sleep", "tummy", "feeding", "milestones", "growth", "vaccination",
	"sickness", "medication", "visits"}

// MilestoneCatalogTextMaxLen caps one catalog item's text, in characters.
const MilestoneCatalogTextMaxLen = 200

// MilestoneCatalogAges lists the checklist ages, in months, a catalog item may carry.
var MilestoneCatalogAges = []int{2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60}

// MilestoneCatalogSlugMaxLen caps the slug after `<age>m-<domain>-` in a catalog item id.
const MilestoneCatalogSlugMaxLen = 48

// MilestoneCatalogUntilYears is the age in whole years from which the checklists are no longer shown.
const MilestoneCatalogUntilYears = 5

// MilestoneTextMaxLen caps a custom milestone's text, in characters after trimming.
const MilestoneTextMaxLen = 200

// MaxMilestonesPerKid caps a kid's reached milestones, catalog and custom together.
const MaxMilestonesPerKid = 1000

// Medical visits (visits spec 5.1, 8, 9): lengths in minutes, text in characters, the Home look-ahead in kid-local
// days, the rows one outcome may add.
const (
	DefaultVisitDurationMin = 30
	MinVisitDurationMin     = 5
	MaxVisitDurationMin     = 720
	VisitProviderMaxLen     = 120
	VisitLocationMaxLen     = 200
	VisitOutcomeNotesMaxLen = 4000
	MaxVisitsPerKid         = 2000
	VisitHorizon            = 731 * 24 * time.Hour
	VisitDueLookAheadDays   = 7
	MaxOutcomeVaccinations  = 10
	MaxOutcomeMedications   = 5
	VisitAlarmBefore        = 24 * time.Hour
)

// Provider lookup (visits spec 10, plan 10): the registry call's bounds, the per-parent rate, the cache, the search
// fields' rules and the request log's fields.
const (
	NPISearchLimit       = 20
	NPITimeout           = 4 * time.Second
	NPIMaxResponseBytes  = 1 << 20
	NPIMaxInFlight       = 4
	NPISearchesPerMinute = 20
	NPICacheEntries      = 256
	NPICacheTTL          = 10 * time.Minute
	NPINameMinLen        = 2
	NPINameMaxLen        = 60
	// NPINamePattern and NPIOrgPattern spell NPINameMinLen and NPINameMaxLen; they apply after trimming.
	NPINamePattern   = `^\p{L}[\p{L} .'-]{1,59}$`
	NPIOrgPattern    = `^[\p{L}0-9][\p{L}0-9 &.'-]{1,59}$`
	NPIPostalCodeLen = 5
	ProviderNPILen   = 10

	LogFieldNPIOutcome = "npi_outcome"
	LogFieldNPIResults = "npi_results"
)

// NPIStates lists the state codes a provider search takes: the 50 states, DC, AS, GU, MP, PR and VI.
var NPIStates = []string{"AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY",
	"LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR",
	"PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC", "AS", "GU", "MP", "PR", "VI"}

// ReminderRetryDelays lists the wait after each failed send attempt, in order.
var ReminderRetryDelays = []time.Duration{30 * time.Second, 2 * time.Minute, 10 * time.Minute}

// ExportFallbackRune replaces, in an export, each rune the embedded fonts cannot print and each invalid byte.
const ExportFallbackRune = '?'

// Export page geometry: A4, with everything inside the top ExportPageHeightUsableMM so it prints on US Letter.
const (
	ExportPageWidthMM        = 210
	ExportPageHeightMM       = 297
	ExportPageHeightUsableMM = 279.4
	ExportMarginMM           = 12
	ExportFontSizeBody       = 9
	ExportFontSizeHeading    = 12
	ExportFontSizeSmall      = 7
	// Target tick counts of a growth chart's axes, as ui/src/lib/growth-chart.ts X_TICKS and Y_TICKS.
	ExportChartXTicks = 6
	ExportChartYTicks = 5
)

// Export limits: inclusive kid-local days per export, printed rows per section and in all, renders at once.
const (
	ExportMaxDays           = 93
	ExportMaxRowsPerSection = 3000
	ExportMaxRows           = 6000
	MaxConcurrentExports    = 1
)

// MaxConcurrentExportWrites caps finished exports being downloaded; each holds up to ExportMaxBytes.
const MaxConcurrentExportWrites = 2

// ExportMaxBytes caps one rendered export; a larger document is refused, not truncated.
const ExportMaxBytes = 4 << 20

// The export PDF's fixed metadata, with the product's name as people read it (the UI's PRODUCT); no author is written.
const (
	ExportProducer = "Happy baby"
	ExportTitle    = "Happy baby export"
)
