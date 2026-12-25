import type { ApiResult } from './hbt-api';
import { failAction } from './outcome';
import { fieldsFailure, readResult, type Refusal } from './refused';
import {
	DEFAULT_GROWTH_SOURCE,
	DEFAULT_TIME_ZONE,
	GESTATION_DAYS,
	GESTATION_WEEKS,
	GROWTH_SOURCE_LABEL,
	KID_MIN_BIRTH_DATE,
	KID_NAME_MAX_LEN,
	MAX_REMINDER_OVERDUE_MINUTES,
	MIN_REMINDER_OVERDUE_MINUTES,
	TUMMY_GOAL,
	VACCINE_SCHEMA_LABEL
} from '../constants';
import { coverageHint } from '../growth';
import { todayInOrUtc } from '../time-zone';
import type { GrowthSourceInfo, Kid, KidInput, VaccineSchemaInfo } from '../types';

export type KidField =
	| 'name'
	| 'birth_date'
	| 'sex'
	| 'gestation_weeks'
	| 'gestation_days'
	| 'time_zone'
	| 'growth_source'
	| 'vaccine_schema'
	| 'reminder_overdue_minutes'
	| 'tummy_goal_minutes';

export type KidFormValues = {
	name: string;
	birthDate: string;
	sex: string;
	bornEarly: boolean;
	weeks: string;
	days: string;
	timeZone: string;
	growthSource: string;
	vaccineSchema: string;
	reminderOverdue: string;
	reminderOverdueOriginal: string;
	tummyGoal: string;
	tummyGoalOriginal: string;
};

export const KID_FIELD_MESSAGES: Record<KidField, string> = {
	name: `Enter a name of 1 to ${KID_NAME_MAX_LEN} characters`,
	birth_date: `Enter a birth date from ${KID_MIN_BIRTH_DATE} to today`,
	sex: 'Choose female or male',
	gestation_weeks: `Enter weeks from ${GESTATION_WEEKS.min} to ${GESTATION_WEEKS.max}`,
	gestation_days: `Enter days from ${GESTATION_DAYS.min} to ${GESTATION_DAYS.max}`,
	time_zone: 'Choose a time zone from the list',
	growth_source: 'Choose a growth reference from the list',
	vaccine_schema: 'Choose a vaccination schedule from the list',
	reminder_overdue_minutes: `Enter minutes from ${MIN_REMINDER_OVERDUE_MINUTES} to ${MAX_REMINDER_OVERDUE_MINUTES}`,
	tummy_goal_minutes: `Enter minutes from ${TUMMY_GOAL.min} to ${TUMMY_GOAL.max}, in steps of ${TUMMY_GOAL.step}`
};

const isKidField = (f: string | undefined): f is KidField =>
	f !== undefined && Object.hasOwn(KID_FIELD_MESSAGES, f);

export function kidValues(kid?: Kid): KidFormValues {
	return {
		name: kid?.name ?? '',
		birthDate: kid?.birthDate ?? '',
		sex: kid?.sex ?? '',
		bornEarly: kid ? kid.gestationWeeks !== null : false,
		weeks: kid?.gestationWeeks?.toString() ?? '',
		days: kid?.gestationDays?.toString() ?? '',
		timeZone: kid?.timeZone ?? DEFAULT_TIME_ZONE,
		growthSource: kid?.growthSource ?? DEFAULT_GROWTH_SOURCE,
		vaccineSchema: kid?.vaccineSchema ?? '',
		reminderOverdue: kid?.reminderOverdueMinutes.toString() ?? '',
		reminderOverdueOriginal: kid?.reminderOverdueMinutes.toString() ?? '',
		tummyGoal: kid?.tummyGoalMinutes.toString() ?? '',
		tummyGoalOriginal: kid?.tummyGoalMinutes.toString() ?? ''
	};
}

function validBirthDate(s: string, zone: string): boolean {
	const real =
		/^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(`${s}T00:00:00Z`).toJSON()?.slice(0, 10) === s;
	return real && s >= KID_MIN_BIRTH_DATE && s <= todayInOrUtc(zone);
}

const wholeNumber = (s: string) => (/^\d{1,3}$/.test(s) ? Number(s) : null);

const overdueMinutes = (s: string) => {
	const n = /^\d{1,4}$/.test(s) ? Number(s) : null;
	return n !== null && n >= MIN_REMINDER_OVERDUE_MINUTES && n <= MAX_REMINDER_OVERDUE_MINUTES
		? n
		: null;
};

const tummyGoalMinutes = (s: string) => {
	const n = /^\d{1,3}$/.test(s) ? Number(s) : null;
	return n !== null && n >= TUMMY_GOAL.min && n <= TUMMY_GOAL.max && n % TUMMY_GOAL.step === 0
		? n
		: null;
};

// Name, birth date and sex are checked here too, so that a form names them beside its other faults.
// With "Born early?" off the gestation is sent as null, which clears it on PATCH; a form without a growth
// source or schedule field keeps the stored one, and a blank schedule sends null (no schedule).
export function readKidForm(form: FormData) {
	const text = (k: string) => String(form.get(k) ?? '');
	const values: KidFormValues = {
		name: text('name'),
		birthDate: text('birth_date'),
		sex: text('sex'),
		bornEarly: form.get('born_early') !== null,
		weeks: text('gestation_weeks').trim(),
		days: text('gestation_days').trim(),
		timeZone: text('time_zone'),
		growthSource: text('growth_source'),
		vaccineSchema: text('vaccine_schema'),
		reminderOverdue: text('reminder_overdue_minutes').trim(),
		reminderOverdueOriginal: text('reminder_overdue_minutes_original'),
		tummyGoal: text('tummy_goal_minutes').trim(),
		tummyGoalOriginal: text('tummy_goal_minutes_original')
	};
	const refusals: Refusal[] = [];
	const bad = (field: KidField) => void refusals.push({ field });
	const name = [...values.name.trim()].length;
	if (name < 1 || name > KID_NAME_MAX_LEN) bad('name');
	if (!validBirthDate(values.birthDate, values.timeZone)) bad('birth_date');
	if (values.sex !== 'female' && values.sex !== 'male') bad('sex');
	const weeks = values.bornEarly ? wholeNumber(values.weeks) : null;
	const days = values.bornEarly ? wholeNumber(values.days) : null;
	if (values.bornEarly && weeks === null) bad('gestation_weeks');
	if (values.bornEarly && days === null) bad('gestation_days');
	// Unchanged against the hidden original is checked before the range: a stored value outside it must not block.
	const overdueChanged =
		form.get('reminder_overdue_minutes') !== null &&
		(form.get('reminder_overdue_minutes_original') === null ||
			values.reminderOverdue !== values.reminderOverdueOriginal);
	const overdue = overdueChanged ? overdueMinutes(values.reminderOverdue) : null;
	if (overdueChanged && overdue === null) bad('reminder_overdue_minutes');
	const goalChanged =
		form.get('tummy_goal_minutes') !== null &&
		(form.get('tummy_goal_minutes_original') === null ||
			values.tummyGoal !== values.tummyGoalOriginal);
	const goal = goalChanged ? tummyGoalMinutes(values.tummyGoal) : null;
	if (goalChanged && goal === null) bad('tummy_goal_minutes');
	const input: KidInput = {
		name: values.name,
		birthDate: values.birthDate,
		sex: values.sex,
		gestationWeeks: weeks,
		gestationDays: days,
		timeZone: values.timeZone
	};
	if (values.growthSource !== '') input.growthSource = values.growthSource;
	if (overdue !== null) input.reminderOverdueMinutes = overdue;
	if (goal !== null) input.tummyGoalMinutes = goal;
	if (form.get('vaccine_schema') !== null) input.vaccineSchema = values.vaccineSchema || null;
	return readResult(values, input, refusals, KID_FIELD_MESSAGES);
}

export function kidFieldFailure<T extends object>(
	values: KidFormValues,
	field: KidField,
	extra: T
) {
	return fieldsFailure(values, { [field]: KID_FIELD_MESSAGES[field] }, extra, 400);
}

export function kidApiFailure<T extends object>(
	values: KidFormValues,
	r: Extract<ApiResult<unknown>, { ok: false }>,
	extra: T
) {
	if (r.reason === 'invalid' && isKidField(r.field)) return kidFieldFailure(values, r.field, extra);
	return failAction(r, { ...extra, values, field: null as KidField | null });
}

// The source select offers exactly the API's list, each with its coverage on one line.
export const sourceOptions = (sources: GrowthSourceInfo[]) =>
	sources.map((s) => ({
		id: s.id,
		label: GROWTH_SOURCE_LABEL[s.id] ?? s.name,
		name: s.name,
		hint: coverageHint(s.coverage)
	}));

// The schedule select offers exactly the API's list after "None yet".
export const scheduleOptions = (schemas: VaccineSchemaInfo[]) =>
	schemas.map((s) => {
		const name = `${s.name} — ${s.authority}`;
		return { id: s.id, label: VACCINE_SCHEMA_LABEL[s.id] ?? name, name };
	});
