import {
	BOTTLE_CONTENTS,
	GRAMS_PER_KG,
	HUNDREDTHS_PER_DEGREE,
	HUNDREDTHS_PER_FLOZ,
	HUNDREDTHS_PER_OZ,
	MAX_SESSION_HOURS,
	MILK_ESTIMATE_BASIS,
	NURSING_SIDES,
	OZ_PER_LB,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE
} from './constants';
import { formatMilk, formatVolume } from './format';
import { decimal } from './growth';
import { instantToLocalInput } from './time-zone';
import type {
	GrowthWeight,
	Session,
	Temperature,
	TrackerEntries,
	TrackerKind,
	Units,
	Volume,
	VolumeUnit
} from './types';

// What the entry form shows: the API's own field names, each a text (the contents a list).
export type EntryValues = Record<string, string | string[]>;

type Entry = TrackerEntries[TrackerKind];

// A form for a new entry, for a timer still running, or for one that is done.
export type EntryStage = 'new' | 'running' | 'done';

const MS_PER_SECOND = 1000;

// The minutes a finished session's seconds pre-fill; never rounded up, so an unchanged edit fits its span.
export const floorMinutes = (seconds: number) => Math.floor(seconds / SECONDS_PER_MINUTE);

// Whole millilitres, or fluid ounces with up to two decimals (point or comma) as hundredths of an ounce.
export function volumeAmount(unit: VolumeUnit, text: string): number | null {
	const m = (unit === 'ml' ? /^(\d+)$/ : /^(\d+)(?:[.,](\d{1,2}))?$/).exec(text.trim());
	if (!m) return null;
	const n =
		unit === 'ml'
			? Number(m[1])
			: Number(m[1]) * HUNDREDTHS_PER_FLOZ + Number((m[2] ?? '').padEnd(2, '0'));
	return Number.isSafeInteger(n) ? n : null;
}

// The route matcher admits only the eight tracker names, so a path parameter that got here is one.
export const trackerOf = (param: string) => param as TrackerKind;

const POINT_KINDS: readonly TrackerKind[] = ['bottles', 'diapers', 'meals', 'symptoms'];

// The time the timeline files an entry under.
export function entryInstant(kind: TrackerKind, entry: Entry): string {
	return POINT_KINDS.includes(kind)
		? (entry as TrackerEntries['bottles']).at
		: (entry as TrackerEntries['sleep']).startedAt;
}

// A timer runs while it has no end.
export function isRunning(kind: TrackerKind, entry: Entry): boolean {
	return (
		(kind === 'sleep' || kind === 'nursing' || kind === 'tummy') &&
		(entry as TrackerEntries['sleep']).endedAt === null
	);
}

// The kid-local date of an instant, YYYY-MM-DD.
export const localDate = (instant: string, zone: string) =>
	instantToLocalInput(instant, zone).slice(0, 10);

// The API refuses to end a timer once it has run longer than the session limit.
export const ranOver = (startedAt: string, now: number) =>
	now - Date.parse(startedAt) > MAX_SESSION_HOURS * SECONDS_PER_HOUR * MS_PER_SECOND;

// Whole millilitres, or ounces without trailing zeros: the form reads both back.
export function volumeText(v: Pick<Volume, 'ml' | 'floz_hundredths'>, unit: VolumeUnit): string {
	return unit === 'ml'
		? String(v.ml)
		: String(Number((v.floz_hundredths / HUNDREDTHS_PER_FLOZ).toFixed(2)));
}

type FormUnits = Pick<Units, 'weight' | 'volume' | 'temp'>;

// What a form shows its amounts in; a page without a signed-in parent's preference is metric.
export const formUnits = (session: Session | null | undefined): FormUnits => ({
	weight: session?.parent?.units.weight ?? 'kg',
	volume: session?.parent?.units.volume ?? 'ml',
	temp: session?.parent?.units.temp ?? 'c'
});

// A temperature as the API's column for the unit, whichever unit it was typed in; the form reads it back.
export const temperatureText = (t: Temperature, unit: Units['temp']): string =>
	decimal(unit === 'c' ? t.cHundredths : t.fHundredths, HUNDREDTHS_PER_DEGREE);

// The two weigh-ins of a nursing form, each a unit and the texts that unit makes active (see growth-form).
export const WEIGHT_NAMES = ['weight_before', 'weight_after'] as const;

const blankSources = () => Object.fromEntries(BOTTLE_CONTENTS.map((c) => [`sources_${c}`, '']));
const blankSides = () => Object.fromEntries(NURSING_SIDES.map((s) => [`sides_${s}`, '']));
const blankWeights = (unit: Units['weight']): EntryValues =>
	Object.fromEntries(
		WEIGHT_NAMES.flatMap((n) => [
			[`${n}_unit`, unit],
			[`${n}_kg`, ''],
			[`${n}_lb`, ''],
			[`${n}_oz`, '']
		])
	);

type CreateContext = { at: string; unit: VolumeUnit; units: FormUnits };
const timerCreate = ({ at }: CreateContext): EntryValues => ({
	started_at: at,
	ended_at: '',
	note: ''
});

// A missing tracker is a type error here.
const CREATE_VALUES = {
	bottles: ({ at, unit }) => ({
		at,
		contents: [],
		volume: '',
		volume_unit: unit,
		...blankSources(),
		note: ''
	}),
	diapers: ({ at }) => ({ at, kind: '', note: '' }),
	meals: ({ at }) => ({ at, what: '', reaction: '', note: '' }),
	symptoms: ({ at, units }) => ({
		at,
		symptom: '',
		severity: '',
		other_text: '',
		temperature: '',
		temperature_unit: units.temp,
		method: '',
		note: ''
	}),
	pumping: ({ at, unit }) => ({
		started_at: at,
		duration_minutes: '',
		volume: '',
		volume_unit: unit,
		...blankSides(),
		side: '',
		note: ''
	}),
	sleep: timerCreate,
	tummy: timerCreate,
	nursing: ({ at, units }) => ({
		started_at: at,
		ended_at: '',
		left_minutes: '',
		right_minutes: '',
		side: '',
		...blankWeights(units.weight),
		note: ''
	})
} satisfies Record<TrackerKind, (c: CreateContext) => EntryValues>;

export function createValues(
	kind: TrackerKind,
	now: string,
	zone: string,
	units: FormUnits
): EntryValues {
	return CREATE_VALUES[kind]({ at: instantToLocalInput(now, zone), unit: units.volume, units });
}

// A field the form can leave alone keeps its shown text beside it as <name>_original.
const withOriginal = (name: string, text: string): EntryValues => ({
	[name]: text,
	[`${name}_original`]: text
});

const volumeValues = (v: Volume, unit: VolumeUnit): EntryValues => ({
	...withOriginal('volume', volumeText(v, unit)),
	...withOriginal('volume_unit', unit)
});

// A source shown in the parent's unit; a name the bottle has no source for is blank.
function sourceValues(e: TrackerEntries['bottles'], unit: VolumeUnit): EntryValues {
	const shown = BOTTLE_CONTENTS.flatMap((c) => {
		const source = e.sources.find((s) => s.source === c);
		return Object.entries(
			withOriginal(`sources_${c}`, source ? volumeText(source.volume, unit) : '')
		);
	});
	return {
		...Object.fromEntries(shown),
		sources_original: e.sources.map((s) => s.source).join(',')
	};
}

// A side shown in the parent's unit; a side the session has no volume for is blank.
function sideValues(e: TrackerEntries['pumping'], unit: VolumeUnit): EntryValues {
	const shown = NURSING_SIDES.flatMap((name) => {
		const side = e.sides.find((s) => s.side === name);
		return Object.entries(withOriginal(`sides_${name}`, side ? volumeText(side.volume, unit) : ''));
	});
	return {
		...Object.fromEntries(shown),
		sides_original: e.sides.map((s) => s.side).join(',')
	};
}

// Each weight in its typed unit; the other unit is pre-filled from its own column, so flipping resends the same weight.
function weightValues(name: string, w: GrowthWeight | null, unit: Units['weight']): EntryValues {
	const ozPerLb = OZ_PER_LB * HUNDREDTHS_PER_OZ;
	return {
		...withOriginal(`${name}_unit`, w?.typedUnit ?? unit),
		...withOriginal(`${name}_kg`, w ? decimal(w.grams, GRAMS_PER_KG) : ''),
		...withOriginal(`${name}_lb`, w ? String(Math.floor(w.ozHundredths / ozPerLb)) : ''),
		...withOriginal(`${name}_oz`, w ? decimal(w.ozHundredths % ozPerLb, HUNDREDTHS_PER_OZ) : '')
	};
}

type ToggleLabels = { advanced: string; simple: string };

// The trackers that have an advanced form, opened by ?advanced=1, with the links that switch it; every form
// starts simple.
const TOGGLE_LABELS: Partial<Record<TrackerKind, ToggleLabels>> = {
	bottles: { advanced: 'Advanced: volume per source', simple: 'Use one total' },
	nursing: {
		advanced: 'Advanced: weigh before and after',
		// Hiding the weigh-ins never deletes one: a form without them sends no weight key.
		simple: 'Hide weigh-ins'
	},
	pumping: { advanced: 'Advanced: volume per side', simple: 'Use one total' }
};

// Whether an entry already carries advanced data; a kind without a predicate never opens advanced by itself.
const HAS_ADVANCED_DATA: Partial<Record<TrackerKind, (entry: Entry) => boolean>> = {
	bottles: (entry) => (entry as TrackerEntries['bottles']).sources.length > 0,
	nursing: (entry) => {
		const e = entry as TrackerEntries['nursing'];
		return e.weightBefore !== null || e.weightAfter !== null;
	},
	pumping: (entry) => (entry as TrackerEntries['pumping']).sides.length > 0
};

// A new form is advanced on ?advanced=1; an edit also when the entry already carries advanced data,
// unless ?advanced=0 asks for the simple form.
export function isAdvanced(kind: TrackerKind, param: string | null, entry?: Entry): boolean {
	if (!TOGGLE_LABELS[kind]) return false;
	if (param === '1') return true;
	if (entry === undefined || param === '0') return false;
	return HAS_ADVANCED_DATA[kind]?.(entry) ?? false;
}

// The plain link at the top of the form that switches it; typed values are not carried across.
export function advancedToggle(
	kind: TrackerKind,
	advanced: boolean
): { href: string; label: string } | null {
	const label = TOGGLE_LABELS[kind];
	if (!label) return null;
	return advanced
		? { href: '?advanced=0', label: label.simple }
		: { href: '?advanced=1', label: label.advanced };
}

// The edit page's paragraph under the weigh-ins: the API's estimate in the parent's units, "No estimate" when
// both weights are set without one, nothing while a weight is missing.
export function milkStatus(kind: TrackerKind, entry: Entry, units: FormUnits): string | null {
	if (kind !== 'nursing') return null;
	const e = entry as TrackerEntries['nursing'];
	if (e.milk) {
		const gain = formatMilk(e.milk, units);
		return `${gain.charAt(0).toUpperCase()}${gain.slice(1)}. ${MILK_ESTIMATE_BASIS}`;
	}
	return e.weightBefore !== null && e.weightAfter !== null ? 'No estimate' : null;
}

const instantValues = (name: string, instant: string | null, zone: string): EntryValues =>
	withOriginal(name, instant === null ? '' : instantToLocalInput(instant, zone));

type EditContext = { zone: string; units: FormUnits; unit: VolumeUnit; note: { note: string } };
const timerEdit = (entry: Entry, { zone, note }: EditContext): EntryValues => {
	const e = entry as TrackerEntries['sleep'];
	return {
		...instantValues('started_at', e.startedAt, zone),
		...instantValues('ended_at', e.endedAt, zone),
		...note
	};
};

// A missing tracker is a type error here.
const EDIT_VALUES = {
	bottles: (entry, { zone, unit, note }) => {
		const e = entry as TrackerEntries['bottles'];
		return {
			...instantValues('at', e.at, zone),
			contents: [...e.contents],
			...volumeValues(e.volume, unit),
			...sourceValues(e, unit),
			// The stored total, which the typed sources may differ from by rounding.
			...(e.sources.length > 0 ? { sources_total: formatVolume(e.volume, unit) } : {}),
			...note
		};
	},
	diapers: (entry, { zone, note }) => {
		const e = entry as TrackerEntries['diapers'];
		return { ...instantValues('at', e.at, zone), kind: e.kind, ...note };
	},
	meals: (entry, { zone, note }) => {
		const e = entry as TrackerEntries['meals'];
		return {
			...instantValues('at', e.at, zone),
			what: e.what,
			reaction: e.reaction ?? '',
			...note
		};
	},
	symptoms: (entry, { zone, units, note }) => {
		const e = entry as TrackerEntries['symptoms'];
		return {
			...instantValues('at', e.at, zone),
			...withOriginal('symptom', e.symptom),
			...withOriginal('severity', e.severity ?? ''),
			...withOriginal('other_text', e.otherText ?? ''),
			...withOriginal(
				'temperature',
				e.temperature ? temperatureText(e.temperature, units.temp) : ''
			),
			...withOriginal('temperature_unit', units.temp),
			...withOriginal('method', e.method ?? ''),
			...note
		};
	},
	pumping: (entry, { zone, unit, note }) => {
		const e = entry as TrackerEntries['pumping'];
		return {
			...instantValues('started_at', e.startedAt, zone),
			duration_minutes: String(floorMinutes(e.durationSeconds)),
			duration_seconds_original: String(e.durationSeconds),
			...volumeValues(e.volume, unit),
			...sideValues(e, unit),
			// The stored total, which the typed sides may differ from by rounding.
			...(e.sides.length > 0 ? { sides_total: formatVolume(e.volume, unit) } : {}),
			side: e.side,
			...note
		};
	},
	sleep: timerEdit,
	tummy: timerEdit,
	nursing: (entry, { zone, units, note }) => {
		const e = entry as TrackerEntries['nursing'];
		const times = {
			...instantValues('started_at', e.startedAt, zone),
			...instantValues('ended_at', e.endedAt, zone)
		};
		const weights = {
			...weightValues('weight_before', e.weightBefore, units.weight),
			...weightValues('weight_after', e.weightAfter, units.weight)
		};
		// A running session has no minutes to show or keep.
		if (e.endedAt === null) return { ...times, ...weights, ...note };
		return {
			...times,
			left_minutes: String(floorMinutes(e.leftSeconds)),
			right_minutes: String(floorMinutes(e.rightSeconds)),
			left_seconds_original: String(e.leftSeconds),
			right_seconds_original: String(e.rightSeconds),
			...weights,
			...note
		};
	}
} satisfies Record<TrackerKind, (entry: Entry, c: EditContext) => EntryValues>;

// The volume is shown in the parent's unit, whichever unit it was typed in.
export function editValues(
	kind: TrackerKind,
	entry: Entry,
	zone: string,
	units: FormUnits
): EntryValues {
	return EDIT_VALUES[kind](entry, {
		zone,
		units,
		unit: units.volume,
		note: { note: entry.note ?? '' }
	});
}

// What the create action makes the same entry from: each amount in the unit it was typed in, where alone it is exact.
export function restoreValues(
	kind: TrackerKind,
	entry: Entry,
	zone: string,
	units: FormUnits
): Record<string, string> {
	const typed = entry as Partial<Pick<TrackerEntries['bottles'], 'volume'>> &
		Partial<Pick<TrackerEntries['symptoms'], 'temperature'>>;
	const values = editValues(kind, entry, zone, {
		...units,
		volume: typed.volume?.typed_unit ?? units.volume,
		temp: typed.temperature?.typedUnit ?? units.temp
	});
	return {
		...Object.fromEntries(Object.entries(values).map(([name, value]) => [name, String(value)])),
		advanced: isAdvanced(kind, null, entry) ? '1' : ''
	};
}
