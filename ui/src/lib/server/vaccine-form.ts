import {
	NOTE_MAX_LEN,
	VACCINE_DISMISS_REASONS,
	VACCINE_LOT_MAX_LEN,
	VACCINE_PRODUCT_MAX_LEN
} from '../constants';
import { fail } from '@sveltejs/kit';
import type {
	Administration,
	AdministrationInput,
	VaccineCatalogue,
	VaccineDismissReason,
	Vaccines
} from '../types';
import { openShots, recordTitle, visitKey } from '../vaccines';
import { ANTIGEN_PATTERN } from './constants';
import { failAction, type ApiFailure } from './outcome';
import { fieldsFailure, readResult, type Refusal } from './refused';

const TEXTS = ['lot', 'product', 'note'] as const;
type Text = (typeof TEXTS)[number];
const MAX_LEN: Record<Text, number> = {
	lot: VACCINE_LOT_MAX_LEN,
	product: VACCINE_PRODUCT_MAX_LEN,
	note: NOTE_MAX_LEN
};
const KEPT = ['given_on', 'antigens', ...TEXTS] as const;
type Original = `${(typeof KEPT)[number]}_original`;

// antigens_original is the stored set joined by commas; each of shots is a ticked shot's antigens, joined so too, and
// open_lines are the lines of all the listed ones.
export type VaccineFormValues = {
	given_on: string;
	antigens: string[];
	shots?: string[];
	open_lines?: string;
} & Record<Text, string> &
	Partial<Record<Original, string>>;
export type VaccineMode = { kind: 'create' } | { kind: 'edit' };

// Keyed by the API's field names; never a typed value in a message.
export const VACCINE_FIELD_MESSAGES: Record<string, string> = {
	given_on: 'Enter a date that is not in the future and not before the birth date',
	antigens: 'Choose at least one vaccine from the list',
	lot: `Enter a lot number of up to ${VACCINE_LOT_MAX_LEN} characters`,
	product: `Enter a product name of up to ${VACCINE_PRODUCT_MAX_LEN} characters; Other needs one`,
	note: 'The note is too long'
};

export const DISMISS_FIELD_MESSAGES: Record<string, string> = {
	before: VACCINE_FIELD_MESSAGES.given_on,
	reason: 'Choose a reason from the list'
};

export const vaccineCreateValues = (today: string): VaccineFormValues => ({
	given_on: today,
	antigens: [],
	lot: '',
	product: '',
	note: ''
});

export function vaccineEditValues(a: Administration): VaccineFormValues {
	const shown = {
		given_on: a.givenOn,
		antigens: [...a.antigens],
		lot: a.lot ?? '',
		product: a.product ?? '',
		note: a.note ?? ''
	};
	return {
		...shown,
		given_on_original: shown.given_on,
		antigens_original: shown.antigens.join(','),
		lot_original: shown.lot,
		product_original: shown.product,
		note_original: shown.note
	};
}

function validDate(s: string): boolean {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
	if (!m) return false;
	const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
	return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

const sameSet = (a: string[], b: string[]) =>
	a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

// Fields are checked in the API's order: given_on, antigens, lot, product, note. An edit sends only what
// differs from its hidden _original, and fails closed when one is missing.
function build(v: VaccineFormValues, mode: VaccineMode) {
	const edit = mode.kind === 'edit';
	const input: AdministrationInput = {};
	const refusals: Refusal[] = [];

	const date = v.given_on.trim();
	if (!edit || date !== v.given_on_original?.trim()) {
		if (!validDate(date) || (edit && v.given_on_original === undefined))
			refusals.push({ field: 'given_on' });
		input.given_on = date;
	}

	const stored = (v.antigens_original ?? '').split(',').filter((a) => a !== '');
	// Two shots may share an antigen, which one administration holds once.
	const inShots = new Set((v.shots ?? []).flatMap((s) => s.split(',')));
	const given = [...v.antigens, ...[...inShots].filter((a) => !v.antigens.includes(a))];
	if (edit && v.antigens_original === undefined) refusals.push({ field: 'antigens' });
	else if (!edit || !sameSet(given, stored)) {
		const ok = given.every((a, i) => ANTIGEN_PATTERN.test(a) && !given.includes(a, i + 1));
		if (given.length === 0 || !ok) refusals.push({ field: 'antigens' });
		input.antigens = given.sort();
	}
	if (v.open_lines) input.open_lines = v.open_lines.split(',');

	for (const t of TEXTS) {
		const original = v[`${t}_original`];
		const text = v[t].trim();
		if (edit && text === original?.trim()) continue;
		if ([...text].length > MAX_LEN[t] || (edit && original === undefined))
			refusals.push({ field: t });
		if (text !== '') input[t] = text;
		else if (edit) input[t] = null;
	}
	return { input, refusals };
}

export function readVaccineForm(
	form: FormData,
	mode: VaccineMode,
	{ prefix = '' }: { prefix?: string } = {}
) {
	const text = (k: string) => String(form.get(`${prefix}${k}`) ?? '');
	const values: VaccineFormValues = {
		given_on: text('given_on'),
		antigens: form.getAll(`${prefix}antigens`).map(String),
		...(mode.kind === 'create'
			? { shots: form.getAll(`${prefix}shots`).map(String), open_lines: text('open_lines') }
			: {}),
		lot: text('lot'),
		product: text('product'),
		note: text('note')
	};
	if (mode.kind === 'edit') {
		for (const k of KEPT) {
			const o = form.get(`${prefix}${k}_original`);
			if (o !== null) values[`${k}_original`] = String(o);
		}
	}
	const { input, refusals } = build(values, mode);
	return readResult(values, input, refusals, VACCINE_FIELD_MESSAGES);
}

const isReason = (v: string): v is VaccineDismissReason =>
	(VACCINE_DISMISS_REASONS as readonly string[]).includes(v);

/** The card's schedule lines, from a form's or an address's line field. */
export const cardLines = (value: unknown) => String(value ?? '').split(',');

export function readDismissForm(form: FormData): {
	input: { reason: VaccineDismissReason } | null;
	field: 'reason' | null;
} {
	const reason = String(form.get('reason') ?? '');
	return isReason(reason) ? { input: { reason }, field: null } : { input: null, field: 'reason' };
}

// before is checked first, as the API does; today is the child's.
export function readDismissBeforeForm(
	form: FormData,
	today: string
): {
	values: { before: string; reason: string };
	input: { before: string; reason: VaccineDismissReason } | null;
	field: 'before' | 'reason' | null;
} {
	const values = {
		before: String(form.get('before') ?? '').trim(),
		reason: String(form.get('reason') ?? '')
	};
	if (!validDate(values.before) || values.before > today)
		return { values, input: null, field: 'before' };
	if (!isReason(values.reason)) return { values, input: null, field: 'reason' };
	return { values, input: { before: values.before, reason: values.reason }, field: null };
}

export const VACCINE_LIMIT_MESSAGE = 'This child has the maximum number of recorded vaccinations';
export const VACCINE_STALE_MESSAGE =
	'Some of these vaccines were recorded or dismissed after you opened this form, so this wasn’t saved. Open it again to see what’s still open.';
export const recordedMessage = ({ shots = [], antigens }: VaccineFormValues) =>
	`${shots.length + antigens.length === 1 ? 'This vaccine' : 'One of these vaccines'} is already recorded for this date, so this wasn’t saved.`;
export const DISMISS_REFUSED_MESSAGE = 'Only a guardian can dismiss vaccines';

export function vaccineFieldFailure<T extends object>(
	values: VaccineFormValues,
	field: string,
	extra: T,
	message: string | null = null
) {
	return fieldsFailure(values, { [field]: message ?? VACCINE_FIELD_MESSAGES[field] }, extra);
}

// A refused field lands on its input, the dose cap, a listed shot that is not open any more and one recorded for that
// date already on the form, anything else as failAction decides.
export function vaccineApiFailure<T extends object>(
	values: VaccineFormValues,
	r: ApiFailure,
	extra: T
) {
	if (r.reason === 'invalid' && r.field && Object.hasOwn(VACCINE_FIELD_MESSAGES, r.field)) {
		return vaccineFieldFailure(values, r.field, extra);
	}
	if (r.reason === 'conflict') {
		const message =
			r.code === 'limit'
				? VACCINE_LIMIT_MESSAGE
				: r.code === 'stale'
					? VACCINE_STALE_MESSAGE
					: r.code === 'recorded'
						? recordedMessage(values)
						: null;
		if (message) return fail(409, { ...extra, values, field: null as string | null, message });
	}
	return failAction(r, { ...extra, values, field: null as string | null });
}

// A caregiver posting a guardian form gets a message, not the 404 page the kid does not deserve.
export function dismissApiFailure<T extends object>(r: ApiFailure, extra: T) {
	if (r.reason === 'forbidden') {
		return fail(403, { ...extra, field: null as string | null, message: DISMISS_REFUSED_MESSAGE });
	}
	if (r.reason === 'invalid' && r.field && Object.hasOwn(DISMISS_FIELD_MESSAGES, r.field)) {
		return fail(422, { ...extra, field: r.field, message: DISMISS_FIELD_MESSAGES[r.field] });
	}
	return failAction(r, { ...extra, field: null as string | null });
}

/** The record form for the visit an address names, or for none: its title, its shots (null without a schedule), their
 * lines and the ones ticked at first. The child's schedule as it is now decides, never the address. */
export function recordForm(vaccines: Vaccines, catalogue: VaccineCatalogue, asked: string | null) {
	const visit = vaccines.groups.find((g) => visitKey(g) === asked);
	const shots = vaccines.schema ? openShots(vaccines.groups, catalogue, visit) : null;
	return {
		title: visit ? recordTitle(visit) : 'Record a vaccination',
		visit: visit ? visitKey(visit) : null,
		shots,
		openLines: (shots ?? []).map((s) => s.lines).join(','),
		ticked: (shots ?? []).filter((s) => s.ticked).map((s) => s.antigens)
	};
}
