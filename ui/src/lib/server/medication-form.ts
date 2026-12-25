import { fail } from '@sveltejs/kit';
import {
	MAX_EVERY_HOURS,
	MAX_SCHEDULE_TIMES,
	MEDICATION_TEXT_MAX_LEN,
	MIN_EVERY_HOURS,
	MIN_TIMES_APART,
	NOTE_MAX_LEN
} from '../constants';
import { instantToLocalInput, isAhead, zonedLocalToInstant } from '../time-zone';
import type { EntryBody, Medication, MedicationDose, Schedule } from '../types';
import { ID_PATTERN } from './constants';
import { ENTRY_FIELD_MESSAGES } from './entry-failure';
import { failAction, type ApiFailure } from './outcome';
import { fieldsFailure, readResult, type Refusal } from './refused';

const KEPT = ['given_at', 'amount', 'note'] as const;
type Original = `${(typeof KEPT)[number]}_original`;

export type DoseFormValues = {
	amount: string;
	medication?: string;
	given_at?: string;
	note?: string;
} & Partial<Record<Original, string>>;
// The one-tap form names its course; an edit reads the dose's time on the kid's clock.
export type DoseMode = { kind: 'log' } | { kind: 'edit'; zone: string };

// Keyed by the API's field names; never a typed value in a message.
export const DOSE_FIELD_MESSAGES: Record<string, string> = {
	medication: 'This course is no longer in the list',
	given_at: ENTRY_FIELD_MESSAGES.at,
	amount: `Enter an amount of up to ${MEDICATION_TEXT_MAX_LEN} characters`,
	note: ENTRY_FIELD_MESSAGES.note
};
export const DOSE_LIMIT_MESSAGE = 'This child has the maximum number of logged doses';

export function doseEditValues(d: MedicationDose, zone: string): DoseFormValues {
	const shown = {
		given_at: instantToLocalInput(d.givenAt, zone),
		amount: d.amount ?? '',
		note: d.note ?? ''
	};
	return {
		...shown,
		given_at_original: shown.given_at,
		amount_original: shown.amount,
		note_original: shown.note
	};
}

const tooLong = (text: string, max: number) => [...text].length > max;

type Outcome = { input: EntryBody; refusals: Refusal[] };

// The time, the amount and the note are checked in the API's order. An edit sends only what differs from its
// hidden original and fails closed when one is missing; a blank time keeps the stored one.
function buildEdit(v: DoseFormValues & { given_at: string; note: string }, zone: string): Outcome {
	const input: EntryBody = {};
	const refusals: Refusal[] = [];

	const at = v.given_at.trim();
	if (v.given_at_original === undefined) refusals.push({ field: 'given_at' });
	else if (at !== '' && at !== v.given_at_original.trim()) {
		const instant = zonedLocalToInstant(at, zone);
		if (instant === null || isAhead(instant)) refusals.push({ field: 'given_at' });
		input.given_at = instant;
	}

	const amount = v.amount.trim();
	if (v.amount_original === undefined) refusals.push({ field: 'amount' });
	else if (amount !== v.amount_original.trim()) {
		if (tooLong(amount, MEDICATION_TEXT_MAX_LEN)) refusals.push({ field: 'amount' });
		input.amount = amount === '' ? null : amount;
	}

	const note = v.note.trim();
	if (v.note_original === undefined) refusals.push({ field: 'note' });
	else if (note !== v.note_original.trim()) {
		if (tooLong(note, NOTE_MAX_LEN)) refusals.push({ field: 'note' });
		input.note = note === '' ? null : note;
	}
	return { input, refusals };
}

function buildLog(v: DoseFormValues & { medication: string }): Outcome {
	const refusals: Refusal[] = [];
	if (!ID_PATTERN.test(v.medication)) refusals.push({ field: 'medication' });
	const amount = v.amount.trim();
	if (tooLong(amount, MEDICATION_TEXT_MAX_LEN)) refusals.push({ field: 'amount' });
	return { input: { medication: v.medication, ...(amount === '' ? {} : { amount }) }, refusals };
}

export function readDoseForm(form: FormData, mode: DoseMode) {
	const read = (values: DoseFormValues, { input, refusals }: Outcome) =>
		readResult(values, input, refusals, DOSE_FIELD_MESSAGES);
	const text = (k: string) => String(form.get(k) ?? '');
	if (mode.kind === 'log') {
		const values = { medication: text('medication'), amount: text('amount') };
		return read(values, buildLog(values));
	}
	const values: DoseFormValues & { given_at: string; note: string } = {
		given_at: text('given_at'),
		amount: text('amount'),
		note: text('note')
	};
	for (const k of KEPT) {
		const o = form.get(`${k}_original`);
		if (o !== null) values[`${k}_original`] = String(o);
	}
	return read(values, buildEdit(values, mode.zone));
}

const refusedField = <V, T extends object>(
	messages: Record<string, string>,
	values: V,
	field: string,
	extra: T
) => fieldsFailure(values, { [field]: messages[field] }, extra);

// A refused field lands on its input, a cap on the form, anything else as failAction decides.
function apiRefusal<V, T extends object>(
	messages: Record<string, string>,
	limit: string,
	values: V,
	r: ApiFailure,
	extra: T
) {
	if (r.reason === 'invalid' && r.field && Object.hasOwn(messages, r.field)) {
		return refusedField(messages, values, r.field, extra);
	}
	if (r.reason === 'conflict' && r.code === 'limit') {
		return fail(409, { ...extra, values, field: null as string | null, message: limit });
	}
	return failAction(r, { ...extra, values, field: null as string | null });
}

export const doseFieldFailure = <T extends object>(
	values: DoseFormValues,
	field: string,
	extra: T
) => refusedField(DOSE_FIELD_MESSAGES, values, field, extra);

export const doseApiFailure = <T extends object>(values: DoseFormValues, r: ApiFailure, extra: T) =>
	apiRefusal(DOSE_FIELD_MESSAGES, DOSE_LIMIT_MESSAGE, values, r, extra);

const TEXT_ORIGINALS = [
	'name',
	'dose',
	'schedule',
	'start_at',
	'end_on',
	'active',
	'note'
] as const;
type CourseOriginal = `${(typeof TEXT_ORIGINALS)[number]}_original`;

// kind and hours are what the radios and the hours input post; times repeats, one per slot.
export type CourseFormValues = {
	name: string;
	dose: string;
	kind: string;
	times: string[];
	hours: string;
	start_at: string;
	end_on: string;
	active: boolean;
	note: string;
} & Partial<Record<CourseOriginal, string>>;
export type CourseMode = { kind: 'create' | 'edit'; zone: string };

// Keyed by the API's field names; never a typed value in a message.
export const COURSE_FIELD_MESSAGES: Record<string, string> = {
	name: `Enter a name of up to ${MEDICATION_TEXT_MAX_LEN} characters`,
	dose: `Enter a dose of up to ${MEDICATION_TEXT_MAX_LEN} characters`,
	schedule: `Choose as needed, up to ${MAX_SCHEDULE_TIMES} different times of day, or a whole number of hours from ${MIN_EVERY_HOURS} to ${MAX_EVERY_HOURS}`,
	start_at: 'Enter a start that is not before the birth date',
	end_on: 'Enter a last day that is a real date and not before the start',
	active: 'Choose whether the course is active',
	note: ENTRY_FIELD_MESSAGES.note
};
export const TIMES_APART_MESSAGE = `Leave at least ${MIN_TIMES_APART} minutes between two times.`;
export const COURSE_LIMIT_MESSAGE = 'This child has the maximum number of medication courses';

export const courseCreateValues = (): CourseFormValues => ({
	name: '',
	dose: '',
	kind: 'none',
	times: [],
	hours: '',
	start_at: '',
	end_on: '',
	active: true,
	note: ''
});

// The stored schedule as one string: none, times:HH:MM,HH:MM or every:N.
const scheduleKey = (s: Schedule): string =>
	s.kind === 'times'
		? `times:${[...s.times].sort().join(',')}`
		: s.kind === 'every'
			? `every:${s.hours}`
			: 'none';

export function courseEditValues(c: Medication, zone: string) {
	const shown = {
		name: c.name,
		dose: c.dose,
		kind: c.schedule.kind as string,
		times: c.schedule.kind === 'times' ? [...c.schedule.times] : [],
		hours: c.schedule.kind === 'every' ? String(c.schedule.hours) : '',
		start_at: instantToLocalInput(c.startAt, zone),
		end_on: c.endOn ?? '',
		active: c.active,
		note: c.note ?? ''
	};
	return {
		...shown,
		name_original: shown.name,
		dose_original: shown.dose,
		schedule_original: scheduleKey(c.schedule),
		start_at_original: shown.start_at,
		end_on_original: shown.end_on,
		active_original: String(shown.active),
		note_original: shown.note
	};
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const HOURS = /^\d{1,3}$/;
const validDate = (s: string) => {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (!m) return false;
	const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
	return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const textOK = (s: string) => [...s].length >= 1 && [...s].length <= MEDICATION_TEXT_MAX_LEN;
const normHours = (h: string) => (HOURS.test(h) ? String(Number(h)) : h);

type Typed = { kind: string; times: string[]; hours: string };

function sameSchedule(t: Typed, original: string): boolean {
	const colon = original.indexOf(':');
	const kind = colon < 0 ? original : original.slice(0, colon);
	const rest = original.slice(colon + 1);
	if (kind !== t.kind) return false;
	if (kind === 'none') return colon < 0;
	if (kind === 'times') {
		const stored = rest.split(',');
		return stored.length === t.times.length && stored.every((v, i) => v === t.times[i]);
	}
	return kind === 'every' && rest === t.hours;
}

// The API's MinTimesApart, over midnight too: times are HH:MM in order.
function tooClose({ kind, times }: Typed): boolean {
	if (kind !== 'times' || times.length < 2) return false;
	const at = times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
	return at.some((m, i) => (at[i + 1] ?? at[0] + 24 * 60) - m < MIN_TIMES_APART);
}

// The API's schedule body for what was typed, or null; only the chosen kind's fields count.
function scheduleBody(t: Typed): EntryBody | null {
	if (t.kind === 'none') return { kind: 'none' };
	if (t.kind === 'times') {
		const ok =
			t.times.length >= 1 &&
			t.times.length <= MAX_SCHEDULE_TIMES &&
			t.times.every((v, i) => CLOCK.test(v) && t.times.indexOf(v) === i);
		return ok ? { kind: 'times', times: t.times } : null;
	}
	const hours = HOURS.test(t.hours) ? Number(t.hours) : NaN;
	return t.kind === 'every' && hours >= MIN_EVERY_HOURS && hours <= MAX_EVERY_HOURS
		? { kind: 'every', hours }
		: null;
}

// Checked in the API's order: name, dose, schedule, start_at, end_on, active, note. An edit sends only what differs
// from its hidden original (compared before any range check) and fails closed when one is missing.
function buildCourse(v: CourseFormValues, mode: CourseMode, activeOK: boolean): Outcome {
	const edit = mode.kind === 'edit';
	const input: EntryBody = {};
	const refusals: Refusal[] = [];
	const bad = (field: string) => void refusals.push({ field });

	for (const f of ['name', 'dose'] as const) {
		const text = v[f].trim();
		if (edit && text === v[`${f}_original`]?.trim()) continue;
		if (!textOK(text) || (edit && v[`${f}_original`] === undefined)) bad(f);
		input[f] = text;
	}

	const typed: Typed = {
		kind: v.kind,
		times: v.times
			.map((t) => t.trim())
			.filter((t) => t !== '')
			.sort(),
		hours: normHours(v.hours.trim())
	};
	if (edit && v.schedule_original === undefined) bad('schedule');
	else {
		const changed = !edit || !sameSchedule(typed, v.schedule_original as string);
		const schedule = changed ? scheduleBody(typed) : undefined;
		if (schedule === null) bad('schedule');
		// The API asks this of every save, of a course that already had such times too.
		else if (tooClose(typed)) refusals.push({ field: 'schedule', message: TIMES_APART_MESSAGE });
		if (changed) input.schedule = schedule;
	}

	const start = v.start_at.trim();
	if (edit && v.start_at_original === undefined) bad('start_at');
	else if (start !== '' && (!edit || start !== v.start_at_original?.trim())) {
		const instant = zonedLocalToInstant(start, mode.zone);
		if (instant === null) bad('start_at');
		input.start_at = instant;
	}

	const end = v.end_on.trim();
	if (edit && v.end_on_original === undefined) bad('end_on');
	else if (edit ? end !== v.end_on_original?.trim() : end !== '') {
		if (end !== '' && !validDate(end)) bad('end_on');
		input.end_on = end === '' ? null : end;
	}

	const o = v.active_original;
	if (!activeOK || (edit && o !== 'true' && o !== 'false')) bad('active');
	else if (edit) {
		if (String(v.active) !== o) input.active = v.active;
	} else if (!v.active) {
		input.active = false;
	}

	const note = v.note.trim();
	if (edit && v.note_original === undefined) bad('note');
	else if (!edit || note !== v.note_original?.trim()) {
		if ([...note].length > NOTE_MAX_LEN) bad('note');
		if (note !== '') input.note = note;
		else if (edit) input.note = null;
	}
	return { input, refusals };
}

export function readMedicationForm(
	form: FormData,
	mode: CourseMode,
	{ prefix = '' }: { prefix?: string } = {}
) {
	const text = (k: string) => String(form.get(`${prefix}${k}`) ?? '');
	// An unticked box is absent; anything but on is not what the form posts.
	const box = form.get(`${prefix}active`);
	const values: CourseFormValues = {
		name: text('name'),
		dose: text('dose'),
		kind: text('kind'),
		times: form.getAll(`${prefix}times`).map(String),
		hours: text('hours'),
		start_at: text('start_at'),
		end_on: text('end_on'),
		active: box === 'on',
		note: text('note')
	};
	if (mode.kind === 'edit') {
		for (const k of TEXT_ORIGINALS) {
			const o = form.get(`${prefix}${k}_original`);
			if (o !== null) values[`${k}_original`] = String(o);
		}
	}
	const { input, refusals } = buildCourse(values, mode, box === null || box === 'on');
	return readResult(values, input, refusals, COURSE_FIELD_MESSAGES);
}

export const courseFieldFailure = <T extends object>(
	values: CourseFormValues,
	field: string,
	extra: T
) => refusedField(COURSE_FIELD_MESSAGES, values, field, extra);

export const courseApiFailure = <T extends object>(
	values: CourseFormValues,
	r: ApiFailure,
	extra: T
) => apiRefusal(COURSE_FIELD_MESSAGES, COURSE_LIMIT_MESSAGE, values, r, extra);
