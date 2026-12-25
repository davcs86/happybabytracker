import type { SaveFailure } from '@hom3lab/tenant-kit-ui';
import type {
	AgeBand,
	BottleContent,
	DiaperKind,
	GrowthScoreReason,
	GrowthSourceId,
	LengthUnit,
	Measure,
	MilestoneDomain,
	MilestonePosition,
	ModuleId,
	NursingSide,
	PumpingSide,
	Severity,
	SymptomName,
	TempMethod,
	TimelineKind,
	TimelineType,
	TimerKind,
	TrackerKind,
	Units,
	VaccineAgeUnit,
	VaccineDismissReason,
	VaccineKind,
	VaccineStatus,
	VisitKind,
	VisitStatus,
	VolumeUnit,
	WeightUnit
} from './types';
// With its extension: src/params loads this file natively at build time.
import { MODULE_REGISTRY, TRACKER_ORDER } from './registry.ts';

// Client-safe: the browser checks these too, so they cannot live under lib/server.
export const THEMES = ['light', 'dark', 'auto'] as const;
export type Theme = (typeof THEMES)[number];
// The API's AUTH_MODE values.
export const AUTH_MODES = ['local', 'oidc', 'both'] as const;
// The child switcher shows its search field above this many children.
export const FIND_CHILD_MIN = 6;
export const UNDO_FAILED = 'Could not undo that';
export const NOT_SAVED = 'Couldn’t save.';
export const GONE =
	'Someone deleted this entry, so it can’t be saved. It’s been removed from your list.';
/** What leaving a child costs: said on Home and on Access before the button. */
export const leaveText = (kid: string) =>
	`You will stop seeing ${kid}. Entries stay for everyone else, and a guardian can invite you again.`;
/** A second tap this soon after the first one is the same tap: the button stays busy and its list where it is. */
export const SECOND_TAP_MS = 1000;
/** After a lost answer, a press within this long is the same one again (SameDoseWithin of constants.go). */
export const SAME_PRESS_MS = 30 * 60_000;
/** A page about a child that was out of sight for longer than this loads again once it is seen. */
export const SEEN_AGAIN_MS = 5 * 60_000;
/** How long after such a load no button in the page answers: it may have come under the finger on its way. */
export const HELD_PRESSES_MS = 500;
/** How long a button waits for the list that shows its change, before it can be pressed again without it. */
export const SHOWN_WITHIN_MS = 5000;
/** How many days back a time of an earlier year still has its clock (DESIGN 9). */
export const EARLIER_YEAR_CLOCK_DAYS = 30;
/** From this time on, what is due before it tomorrow is due tonight (DESIGN 9). */
export const NIGHT_ENDS = '05:00';
export const UNREACHABLE = 'The app can’t reach its server right now';
/** What an alert or a toast says of a save that did not happen, and the step it offers, if there is one. */
export type Told = Pick<SaveFailure, 'title' | 'sentence' | 'offer'>;
/** A save that did not happen, by the kit's outcome, in the words of DESIGN 8.2. The other outcomes have the kit's own. */
export const SAVE_FAILED = {
	offline: {
		title: NOT_SAVED,
		sentence: 'No connection, so this wasn’t saved. Try again when you’re back online.'
	},
	'server-error': {
		title: NOT_SAVED,
		sentence: 'Something went wrong on our side and this wasn’t saved. Try again in a moment.'
	},
	'too-many-attempts': { title: NOT_SAVED, sentence: 'Too many attempts, try again in a minute' }
} satisfies Partial<Record<SaveFailure['outcome'], Told>>;
/** What a save that goes to another page says there: without JavaScript its address names one of these (HB-27). */
export const SAVED = [
	'Child added',
	'Child deleted',
	'Course added',
	'Course deleted',
	'Course saved',
	'Dismissal undone',
	'Dismissed',
	'Dose deleted',
	'Dose saved',
	'Entry added',
	'Entry deleted',
	'Entry saved',
	'Measurement added',
	'Measurement deleted',
	'Measurement saved',
	'Milestone removed',
	'Milestone saved',
	'Saved',
	'Vaccination deleted',
	'Vaccination recorded',
	'Vaccination saved',
	'Visit added',
	'Visit cancelled',
	'Visit deleted',
	'Visit recorded',
	'Visit restored',
	'Visit saved',
	'You left'
] as const;
export type Saved = (typeof SAVED)[number];
// DESIGN 8.2 names no one: the API does not tell who was first, and it may be the same person's second tap.
export const ALREADY_STARTED = 'This was already started. It’s shown now.';
export const ALREADY_ENDED = 'This was already ended. It’s updated now.';
// The kit's local identity floor (MinPasswordLen), a parent's too since B8 (owner, 2026-12-16): a password set
// from an invite or a reset link.
export const MIN_PASSWORD_LEN = 16;
// The API's limits (api/internal/constants), for the forms' hints and attributes.
export const USERNAME_MIN_LEN = 3;
export const USERNAME_MAX_LEN = 32;
export const DISPLAY_NAME_MAX_LEN = 64;
export const KID_NAME_MAX_LEN = 64;
export const KID_MIN_BIRTH_DATE = '1900-01-01';
/** How far ahead of the server's clock an entry's time may be. */
export const MAX_FUTURE_SKEW_MINUTES = 5;
export const GESTATION_WEEKS = { min: 22, max: 44 } as const;
export const GESTATION_DAYS = { min: 0, max: 6 } as const;
// Longest sleep, nursing or pumping session the API accepts (MaxSessionDuration).
export const MAX_SESSION_HOURS = 24;
// The API's volume range per tracker (Min/MaxBottleVolumeML, Min/MaxPumpingVolumeML) and MaxMealTextLen.
export const VOLUME_ML_RANGE = {
	bottles: { min: 1, max: 1000 },
	pumping: { min: 1, max: 2000 }
} as const;
export const MEAL_TEXT_MAX_LEN = 200;
// Sickness, medication and reminders (constants.go): the names are the Go constants'.
// MedicationTextMaxLen: a course's name and dose, a dose's amount.
export const MEDICATION_TEXT_MAX_LEN = 80;
// SymptomOtherMaxLen.
export const SYMPTOM_OTHER_MAX_LEN = 80;
// MinTempCHundredths and MaxTempCHundredths: what the API accepts, whichever unit was typed.
export const MIN_TEMP_C_HUNDREDTHS = 3000;
export const MAX_TEMP_C_HUNDREDTHS = 4500;
// PushLabelMaxLen.
export const PUSH_LABEL_MAX_LEN = 40;
// The page's sentence and the subscribe route's answer while the server has no VAPID key.
export const PUSH_OFF_MESSAGE = 'Web Push is not configured on this server.';
// MaxScheduleTimes.
export const MAX_SCHEDULE_TIMES = 12;
// MinTimesApart, in minutes.
export const MIN_TIMES_APART = 30;
// MinEveryHours and MaxEveryHours.
export const MIN_EVERY_HOURS = 1;
export const MAX_EVERY_HOURS = 168;
// MinReminderOverdueMinutes and MaxReminderOverdueMinutes.
export const MIN_REMINDER_OVERDUE_MINUTES = 5;
export const MAX_REMINDER_OVERDUE_MINUTES = 1440;
// Growth (constants.go and growth.Sources): grams for weight, millimetres for length and head.
export const MEASURES = ['weight', 'length', 'head', 'bmi'] as const satisfies readonly Measure[];
export const GROWTH_SOURCES = ['who', 'cdc'] as const satisfies readonly GrowthSourceId[];
export const GROWTH_RANGES = {
	weight: { min: 200, max: 250000 },
	length: { min: 150, max: 2500 },
	head: { min: 150, max: 800 }
} as const;
export const OZ_PER_LB = 16;
// The two sentences the weigh-in form and the estimate carry; the density mirrors MilkDensityHundredths.
export const SCALE_CAVEAT = 'A single-feed reading from a home scale can be off by several grams.';
export const MILK_ESTIMATE_BASIS = `The volume assumes about 1.03 g per ml, an approximation in the range commonly used (1.0\u20131.03 g/ml); not measured. ${SCALE_CAVEAT}`;
export const GRAMS_PER_KG = 1000;
export const MM_PER_CM = 10;
export const HUNDREDTHS_PER_OZ = 100;
export const HUNDREDTHS_PER_INCH = 100;
// The API's DaysPerMonth, for ages in days shown in months.
export const DAYS_PER_MONTH = 30.4375;
// Percentiles beyond these are shown as "<0.1" and ">99.9".
export const PERCENTILE_SHOWN = { min: 0.1, max: 99.9 } as const;
export const PERCENTILE_DECIMALS = 1;
export const Z_SCORE_DECIMALS = 2;
// Decimals of a chart value (curve or kid's point) in the chart's data table.
export const CHART_VALUE_DECIMALS = 1;
export const WEIGHT_UNITS = ['kg', 'lb'] as const satisfies readonly WeightUnit[];
export const LENGTH_UNITS = ['cm', 'in'] as const satisfies readonly LengthUnit[];
export const TEMP_UNITS = ['c', 'f'] as const satisfies readonly Units['temp'][];
export const TEMP_UNIT_LABEL: Record<Units['temp'], string> = { c: '°C', f: '°F' };
export const GROWTH_SCORE_REASONS = [
	'not_covered',
	'before_term'
] as const satisfies readonly GrowthScoreReason[];
export const DEFAULT_TIME_ZONE = 'UTC';
// The API's default source for a new kid.
export const DEFAULT_GROWTH_SOURCE: GrowthSourceId = 'who';
// The selects' short names, which fit a phone; the hint under each has the full ones.
export const GROWTH_SOURCE_LABEL: Record<GrowthSourceId, string> = {
	who: 'WHO (2006, 2007)',
	cdc: 'CDC (2000)'
};
export const VACCINE_SCHEMA_LABEL: Partial<Record<string, string>> = {
	us: 'United States (CDC)',
	uk: 'United Kingdom (UKHSA)',
	mx: 'Mexico (CeNSIA)'
};
// Vaccination (constants.go): lot, product name and note lengths in characters.
export const VACCINE_LOT_MAX_LEN = 40;
export const VACCINE_PRODUCT_MAX_LEN = 80;
export const NOTE_MAX_LEN = 500;
export const VACCINE_STATUSES = [
	'given',
	'due',
	'upcoming',
	'overdue',
	'dismissed',
	'available'
] as const satisfies readonly VaccineStatus[];
export const VACCINE_KINDS = [
	'routine',
	'may_not_be_needed',
	'supplementary',
	'recurring'
] as const satisfies readonly VaccineKind[];
export const VACCINE_AGE_UNITS = ['d', 'w', 'm', 'y'] as const satisfies readonly VaccineAgeUnit[];
export const VACCINE_DISMISS_REASONS = [
	'not_needed',
	'given_unknown'
] as const satisfies readonly VaccineDismissReason[];
export const VACCINE_STATUS_LABEL: Record<VaccineStatus, string> = {
	given: 'Given',
	due: 'Due',
	upcoming: 'Upcoming',
	overdue: 'Overdue',
	dismissed: 'Dismissed',
	available: 'Available'
};
export const VACCINE_UNIT_LABEL: Record<VaccineAgeUnit, { one: string }> = {
	d: { one: 'day' },
	w: { one: 'week' },
	m: { one: 'month' },
	y: { one: 'year' }
};
// RSV depends on what the mother was given: a visit's form offers it and leaves the tick to the person.
export const VACCINES_NOT_TICKED: readonly string[] = ['rsv'];
// Milestones (constants.go): MilestoneTextMaxLen, a custom milestone's text in characters after trimming.
export const MILESTONE_TEXT_MAX = 200;
// MilestoneCatalogAges: the checklist ages, in months.
export const MILESTONE_AGES = [2, 4, 6, 9, 12, 15, 18, 24, 30, 36, 48, 60] as const;
export const MILESTONE_DOMAINS = [
	'social_emotional',
	'language_communication',
	'cognitive',
	'movement_physical'
] as const satisfies readonly MilestoneDomain[];
export const MILESTONE_POSITIONS = [
	'earlier',
	'current',
	'next',
	'later'
] as const satisfies readonly MilestonePosition[];
// Medical visits (constants.go): VisitKinds in the API's order; status is derived by the API.
export const VISIT_KINDS = [
	'well_child',
	'sick',
	'specialist',
	'dental',
	'emergency',
	'other'
] as const satisfies readonly VisitKind[];
export const VISIT_STATUSES = [
	'upcoming',
	'past',
	'cancelled'
] as const satisfies readonly VisitStatus[];
export const VISIT_KIND_LABEL: Record<VisitKind, string> = {
	well_child: 'Well-child visit',
	sick: 'Sick visit',
	specialist: 'Specialist visit',
	dental: 'Dental visit',
	emergency: 'Emergency visit',
	other: 'Other visit'
};
export const VISIT_STATUS_LABEL: Record<VisitStatus, string> = {
	upcoming: 'Upcoming',
	past: 'Past',
	cancelled: 'Cancelled'
};
// Mirrors DefaultVisitDurationMin, MinVisitDurationMin and MaxVisitDurationMin (constants.go), in minutes.
export const DEFAULT_VISIT_DURATION_MIN = 30;
export const VISIT_DURATION_MIN = { min: 5, max: 720 } as const;
// Mirrors VisitProviderMaxLen, VisitLocationMaxLen and VisitOutcomeNotesMaxLen (constants.go), in characters.
export const VISIT_PROVIDER_MAX_LEN = 120;
export const VISIT_LOCATION_MAX_LEN = 200;
export const VISIT_OUTCOME_NOTES_MAX_LEN = 4000;
// Mirrors MaxVisitsPerKid, VisitHorizon (in days) and VisitDueLookAheadDays (constants.go).
export const MAX_VISITS_PER_KID = 2000;
export const VISIT_HORIZON_DAYS = 731;
export const VISIT_DUE_LOOK_AHEAD_DAYS = 7;
// Mirrors MaxOutcomeVaccinations and MaxOutcomeMedications (constants.go): the rows one outcome may add.
export const MAX_OUTCOME_VACCINATIONS = 10;
export const MAX_OUTCOME_MEDICATIONS = 5;
// Mirrors NPINameMinLen, NPINameMaxLen, NPIPostalCodeLen and ProviderNPILen (constants.go).
export const NPI_NAME_MIN_LEN = 2;
export const NPI_NAME_MAX_LEN = 60;
export const NPI_POSTAL_CODE_LEN = 5;
export const PROVIDER_NPI_LEN = 10;
// Mirror NPINamePattern and NPIOrgPattern (constants.go); they apply after trimming.
export const NPI_NAME_PATTERN = new RegExp(
	`^\\p{L}[\\p{L} .'-]{${NPI_NAME_MIN_LEN - 1},${NPI_NAME_MAX_LEN - 1}}$`,
	'u'
);
export const NPI_ORG_PATTERN = new RegExp(
	`^[\\p{L}0-9][\\p{L}0-9 &.'-]{${NPI_NAME_MIN_LEN - 1},${NPI_NAME_MAX_LEN - 1}}$`,
	'u'
);
// Mirrors NPIStates (constants.go), in the page spec's order of names.
export const NPI_STATE_LABEL = {
	AL: 'Alabama',
	AK: 'Alaska',
	AZ: 'Arizona',
	AR: 'Arkansas',
	CA: 'California',
	CO: 'Colorado',
	CT: 'Connecticut',
	DE: 'Delaware',
	FL: 'Florida',
	GA: 'Georgia',
	HI: 'Hawaii',
	ID: 'Idaho',
	IL: 'Illinois',
	IN: 'Indiana',
	IA: 'Iowa',
	KS: 'Kansas',
	KY: 'Kentucky',
	LA: 'Louisiana',
	ME: 'Maine',
	MD: 'Maryland',
	MA: 'Massachusetts',
	MI: 'Michigan',
	MN: 'Minnesota',
	MS: 'Mississippi',
	MO: 'Missouri',
	MT: 'Montana',
	NE: 'Nebraska',
	NV: 'Nevada',
	NH: 'New Hampshire',
	NJ: 'New Jersey',
	NM: 'New Mexico',
	NY: 'New York',
	NC: 'North Carolina',
	ND: 'North Dakota',
	OH: 'Ohio',
	OK: 'Oklahoma',
	OR: 'Oregon',
	PA: 'Pennsylvania',
	RI: 'Rhode Island',
	SC: 'South Carolina',
	SD: 'South Dakota',
	TN: 'Tennessee',
	TX: 'Texas',
	UT: 'Utah',
	VT: 'Vermont',
	VA: 'Virginia',
	WA: 'Washington',
	WV: 'West Virginia',
	WI: 'Wisconsin',
	WY: 'Wyoming',
	DC: 'District of Columbia',
	AS: 'American Samoa',
	GU: 'Guam',
	MP: 'Northern Mariana Islands',
	PR: 'Puerto Rico',
	VI: 'U.S. Virgin Islands'
} as const;
export type NpiState = keyof typeof NPI_STATE_LABEL;
export const NPI_STATES = Object.keys(NPI_STATE_LABEL) as readonly NpiState[];
// The home shows at most this many due entries.
export const HOME_DUE_MAX = 3;
export const INVITE_VALIDITY = '72 hours';
export const RESET_VALIDITY = '1 hour';

// The registry's trackers, in the timeline's filter order.
export const TRACKER_KINDS: readonly TrackerKind[] = TRACKER_ORDER;
type TrackerInfo = Extract<(typeof MODULE_REGISTRY)[number], { tracker: unknown }>['tracker'];
const TRACKER_MODULES = MODULE_REGISTRY.filter((m) => 'tracker' in m);
export const TRACKER_INFO = Object.fromEntries(
	TRACKER_MODULES.map((m) => [m.tracker.kind, m.tracker])
) as Record<TrackerKind, TrackerInfo>;
export const TIMER_KINDS = TRACKER_MODULES.filter((m) => m.tracker.timer).map(
	(m) => m.tracker.kind
) as readonly TimerKind[];
// The timeline's filter boxes, in this order.
export const TIMELINE_KINDS: readonly TimelineKind[] = [...TRACKER_KINDS, 'visit'];
// The one place the timeline's singular type names meet the route names that paths and TrackerKind use.
export const TIMELINE_TYPE = Object.fromEntries([
	...TRACKER_MODULES.map((m) => [m.tracker.kind, m.timeline]),
	...MODULE_REGISTRY.flatMap((m) => ('feedOnly' in m ? [[m.timeline, m.timeline]] : []))
]) as Record<TimelineKind, TimelineType>;
export const TRACKER_TITLE = Object.fromEntries(
	TRACKER_MODULES.map((m) => [m.tracker.kind, m.tracker.title])
) as Record<TrackerKind, { log: string; edit: string }>;
export const TRACKER_LABEL = Object.fromEntries(
	TRACKER_MODULES.map((m) => [m.tracker.kind, m.tracker.label])
) as Record<TrackerKind, string>;
export const TIMELINE_LABEL: Record<TimelineKind, string> = {
	...TRACKER_LABEL,
	symptoms: 'Symptoms',
	visit: 'Visits'
};
// Longest range the summary endpoint answers (SummaryMaxDays), so a longer timeline range is refused here.
export const SUMMARY_MAX_DAYS = 93;
export const VOLUME_UNITS = ['ml', 'floz'] as const satisfies readonly VolumeUnit[];
export const BOTTLE_CONTENTS = [
	'breast_milk',
	'formula',
	'cow_milk',
	'other'
] as const satisfies readonly BottleContent[];
export const BOTTLE_CONTENT_LABEL: Record<BottleContent, string> = {
	breast_milk: 'Breast milk',
	formula: 'Formula',
	cow_milk: 'Cow’s milk',
	other: 'Other'
};
export const DIAPER_KINDS = [
	'wet',
	'dirty',
	'both',
	'dry'
] as const satisfies readonly DiaperKind[];
export const SYMPTOMS = [
	'congestion',
	'cough',
	'fever',
	'vomiting',
	'diarrhea',
	'constipation',
	'rash',
	'ear_pain',
	'sore_throat',
	'poor_appetite',
	'unusually_sleepy',
	'other'
] as const satisfies readonly SymptomName[];
export const SYMPTOM_LABEL: Record<SymptomName, string> = {
	congestion: 'Congestion',
	cough: 'Cough',
	fever: 'Fever',
	vomiting: 'Vomiting',
	diarrhea: 'Diarrhea',
	constipation: 'Constipation',
	rash: 'Rash',
	ear_pain: 'Ear pain',
	sore_throat: 'Sore throat',
	poor_appetite: 'Poor appetite',
	unusually_sleepy: 'Unusually sleepy',
	other: 'Other'
};
export const SEVERITIES = ['mild', 'moderate', 'severe'] as const satisfies readonly Severity[];
export const TEMP_METHODS = [
	'oral',
	'rectal',
	'axillary',
	'ear',
	'forehead',
	'other'
] as const satisfies readonly TempMethod[];
export const TEMP_METHOD_LABEL: Record<TempMethod, string> = {
	oral: 'Oral',
	rectal: 'Rectal',
	axillary: 'Armpit',
	ear: 'Ear',
	forehead: 'Forehead',
	other: 'Other'
};
export const NURSING_SIDES = ['left', 'right'] as const satisfies readonly NursingSide[];
export const PUMPING_SIDES = ['left', 'right', 'both'] as const satisfies readonly PumpingSide[];
export const MODULES: readonly ModuleId[] = MODULE_REGISTRY.map((m) => m.id);
// Mirrors ExportMaxDays and ExportModules (constants.go): every module id, in MODULES order.
export const EXPORT_MAX_DAYS = 93;
export const EXPORT_MODULES = MODULES;
export const MODULE_LABEL = Object.fromEntries(
	MODULE_REGISTRY.map((m) => [m.id, m.label])
) as Record<ModuleId, string>;
// Only modules whose tracker exists in this build have an entry point.
export const TRACKER_ROUTE: Partial<Record<ModuleId, TrackerKind>> = Object.fromEntries(
	TRACKER_MODULES.map((m) => [m.id, m.tracker.kind])
);
// Spec 7.3: the quick-log buttons lead with these per age band; the other modules follow in MODULES order.
export const QUICK_LOG_FIRST: Record<AgeBand, readonly ModuleId[]> = {
	'0-11': ['bottles', 'nursing', 'diapers', 'sleep', 'tummy'],
	'12-23': ['feeding', 'bottles', 'sleep', 'diapers'],
	'24+': ['sickness', 'medication', 'growth', 'vaccination']
};
export const AGE_BANDS = ['0-11', '12-23', '24+'] as const satisfies readonly AgeBand[];
// The Home page's Latest list.
export const HOME_LATEST_MAX = 3;
export const SECONDS_PER_MINUTE = 60;
// The growth chart zooms the age axis in up to this many times.
export const GROWTH_ZOOM_MAX = 8;
// Mirrors the tummy-time goal limits (constants.go).
export const TUMMY_GOAL = { min: 5, max: 120, step: 5, default: 30 } as const;
export const SECONDS_PER_HOUR = 3600;
export const HUNDREDTHS_PER_FLOZ = 100;
export const HUNDREDTHS_PER_DEGREE = 100;
