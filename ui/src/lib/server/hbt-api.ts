// The UI's API: today's methods and result shapes (api.ts at eed1177), over the kit's Connect clients.
import {
	create,
	ScalarType,
	type DescField,
	type DescMessage,
	type DescMethod
} from '@bufbuild/protobuf';
import { timestampDate, timestampFromDate, type Timestamp } from '@bufbuild/protobuf/wkt';
import { Code } from '@connectrpc/connect';
import type { Clients, Refusal } from '@hom3lab/tenant-kit-server';
import { HappybabytrackerService } from '../gen/happybabytracker/v1/happybabytracker_pb.js';
import {
	API_TIMEOUT_MS,
	EXPORT_DISPOSITION_PATTERN,
	EXPORT_TIMEOUT_MS,
	ID_PATTERN,
	TOKEN_PATTERN,
	VACCINE_LINE_PATTERN,
	VISIT_DISPOSITION_PATTERN
} from './constants';
import {
	AGE_BANDS,
	AUTH_MODES,
	BOTTLE_CONTENTS,
	DIAPER_KINDS,
	GROWTH_SCORE_REASONS,
	GROWTH_SOURCES,
	LENGTH_UNITS,
	MEASURES,
	MILESTONE_AGES,
	MILESTONE_DOMAINS,
	MILESTONE_POSITIONS,
	MODULES,
	NURSING_SIDES,
	PUMPING_SIDES,
	SEVERITIES,
	SYMPTOMS,
	TEMP_METHODS,
	TEMP_UNITS,
	TIMELINE_TYPE,
	TIMER_KINDS,
	TRACKER_KINDS,
	VACCINE_AGE_UNITS,
	VACCINE_DISMISS_REASONS,
	VACCINE_KINDS,
	VACCINE_STATUSES,
	VISIT_KINDS,
	VISIT_STATUSES,
	VOLUME_UNITS,
	WEIGHT_UNITS
} from '../constants';
import type {
	Administration,
	AdministrationInput,
	AdminLink,
	AdminParent,
	AuthMode,
	Bottle,
	BottleSource,
	Curves,
	CurvesQuery,
	DaySummary,
	Diaper,
	EntryBody,
	ExportInput,
	Grant,
	GrowthLength,
	GrowthRow,
	GrowthScore,
	GrowthSourceInfo,
	GrowthWeight,
	DoseQuery,
	Home,
	HomeDue,
	Kid,
	KidInput,
	ListQuery,
	Meal,
	Medication,
	MedicationDose,
	MilestoneChecklist,
	MilestoneEntry,
	MilestoneItem,
	MilestoneReached,
	Milestones,
	Milk,
	ModuleId,
	ModuleState,
	NewSession,
	NtfyState,
	Nursing,
	NursingSide,
	Page,
	Parent,
	ParentLink,
	Pumping,
	PumpingSideVolume,
	PushDevice,
	PushState,
	ProviderPage,
	ProviderQuery,
	ProviderResult,
	PushSubscriptionInput,
	Role,
	Schedule,
	Session,
	SessionInfo,
	SessionKind,
	Sleep,
	Symptom,
	Temperature,
	TimelineItem,
	TimelineType,
	TimelineQuery,
	TimerKind,
	TokenInfo,
	TrackerEntries,
	TrackerKind,
	Units,
	VaccineAge,
	VaccineCatalogue,
	VaccineDismissReason,
	VaccineGroup,
	VaccineLine,
	Vaccines,
	VaccineSchemaInfo,
	Visit,
	VisitCalendarDetail,
	VisitDetail,
	VisitLinkedChoice,
	VisitQuery,
	VisitRow,
	Volume,
	VolumeTotal
} from '../types';

export type ApiReason =
	| 'unavailable'
	| 'unauthorized'
	| 'forbidden'
	| 'not_found'
	| 'invalid'
	| 'conflict'
	| 'rate_limited'
	| 'error';

export type ApiResult<T> =
	| { ok: true; data: T }
	| { ok: false; status: number; reason: ApiReason; code?: string; field?: string };

export type ExportResult =
	| { ok: true; body: ReadableStream<Uint8Array>; contentType: string; disposition: string }
	| Extract<ApiResult<never>, { ok: false }>;

type Endpoint =
	| 'health'
	| 'reminders_health'
	| 'login'
	| 'session'
	| 'logout'
	| 'peek_token'
	| 'redeem_token'
	| 'auth_mode'
	| 'oidc_session'
	| 'redeem_token_oidc'
	| 'reauth'
	| 'admin_reauth'
	| 'link_identity'
	| 'admin_link_identity'
	| 'unlink_parent_sso'
	| 'list_parents'
	| 'create_parent'
	| 'parent_link'
	| 'disable_parent'
	| 'enable_parent'
	| 'update_profile'
	| 'change_password'
	| 'list_sessions'
	| 'delete_session'
	| 'list_kids'
	| 'create_kid'
	| 'get_kid'
	| 'update_kid'
	| 'delete_kid'
	| 'list_access'
	| 'set_access'
	| 'remove_access'
	| `${'list' | 'get' | 'create' | 'update' | 'delete'}_${TrackerKind | 'growth' | 'vaccination' | 'medication' | 'dose' | 'milestone' | 'visit'}`
	| 'visit_outcome'
	| 'visit_calendar'
	| 'provider_state'
	| 'provider_search'
	| 'push_state'
	| 'list_push_devices'
	| 'upsert_push_device'
	| 'rename_push_device'
	| 'delete_push_device'
	| 'set_push_optin'
	| 'clear_push_optin'
	| 'ntfy_state'
	| 'enable_ntfy'
	| 'regenerate_ntfy'
	| 'disable_ntfy'
	| 'set_ntfy_optin'
	| 'clear_ntfy_optin'
	| 'growth_curves'
	| 'growth_sources'
	| 'end_timer'
	| 'switch_side'
	| 'timeline'
	| 'summary'
	| 'list_modules'
	| 'set_module'
	| 'home'
	| 'kid_counts'
	| 'vaccines'
	| 'vaccine_schemas'
	| 'vaccine_catalogue'
	| 'set_dismissal'
	| 'clear_dismissal'
	| 'dismiss_before'
	| 'export_pdf'
	| 'kids_without_guardian';

// Thrown by a wire-shape parser; the call becomes reason 'error'.
class ShapeError extends Error {}

type Wire = Record<string, unknown>;

function object(v: unknown): Wire {
	if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ShapeError();
	return v as Wire;
}

function string(v: unknown): string {
	if (typeof v !== 'string') throw new ShapeError();
	return v;
}

function boolean(v: unknown): boolean {
	if (typeof v !== 'boolean') throw new ShapeError();
	return v;
}

function intOrNull(v: unknown): number | null {
	if (v === null) return null;
	if (!Number.isInteger(v)) throw new ShapeError();
	return v as number;
}

function int(v: unknown): number {
	if (!Number.isInteger(v)) throw new ShapeError();
	return v as number;
}

function number(v: unknown): number {
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new ShapeError();
	return v;
}

function stringOrNull(v: unknown): string | null {
	return v === null ? null : string(v);
}

function array<T>(v: unknown, item: (row: unknown) => T): T[] {
	if (!Array.isArray(v)) throw new ShapeError();
	return v.map(item);
}

function list<T>(v: unknown, key: string, item: (row: unknown) => T): T[] {
	return array(object(v)[key], item);
}

function oneOf<T extends string>(v: unknown, values: readonly T[]): T {
	if (!values.includes(v as T)) throw new ShapeError();
	return v as T;
}

const KINDS = ['admin', 'parent'] as const satisfies readonly SessionKind[];

function toUnits(v: unknown): Units {
	const u = object(v);
	return {
		weight: oneOf(u.weight, ['kg', 'lb']),
		length: oneOf(u.length, ['cm', 'in']),
		volume: oneOf(u.volume, ['ml', 'floz']),
		temp: oneOf(u.temp, ['c', 'f'])
	};
}

function toParent(v: unknown): Parent {
	const p = object(v);
	return {
		id: string(p.id),
		username: string(p.username),
		displayName: string(p.display_name),
		units: toUnits(p.units),
		passwordChangedAt: stringOrNull(p.password_changed_at ?? null),
		ssoLinked: boolean(p.sso_linked)
	};
}

function toSession(v: unknown): Session {
	const s = object(v);
	const kind = oneOf(s.kind, KINDS);
	if (kind === 'parent') return { kind, parent: toParent(s.parent) };
	const a = object(s.admin);
	return { kind, admin: { username: string(a.username), ssoLinked: boolean(a.sso_linked) } };
}

function toNewSession(v: unknown): NewSession {
	const s = object(v);
	return { token: string(s.token), kind: oneOf(s.kind, KINDS), expiresAt: string(s.expires_at) };
}

function toTokenInfo(v: unknown): TokenInfo {
	const t = object(v);
	return { kind: oneOf(t.kind, ['invite', 'reset']), username: string(t.username) };
}

const ROLES = ['guardian', 'caregiver'] as const satisfies readonly Role[];

function toKid(v: unknown): Kid {
	const k = object(v);
	return {
		id: string(k.id),
		name: string(k.name),
		birthDate: string(k.birth_date),
		sex: oneOf(k.sex, ['female', 'male']),
		gestationWeeks: intOrNull(k.gestation_weeks),
		gestationDays: intOrNull(k.gestation_days),
		timeZone: string(k.time_zone),
		growthSource: oneOf(k.growth_source, GROWTH_SOURCES),
		vaccineSchema: stringOrNull(k.vaccine_schema),
		reminderOverdueMinutes: int(k.reminder_overdue_minutes),
		tummyGoalMinutes: int(k.tummy_goal_minutes),
		role: oneOf(k.role, ROLES)
	};
}

function toGrant(v: unknown): Grant {
	const g = object(v);
	return {
		parentId: string(g.parent_id),
		username: string(g.username),
		displayName: string(g.display_name),
		role: oneOf(g.role, ROLES),
		disabled: g.disabled === true
	};
}

function toAdminLink(v: unknown): AdminLink {
	const l = object(v);
	return {
		kind: oneOf(l.kind, ['invite', 'reset'] as const),
		issuedAt: string(l.issued_at),
		expiresAt: string(l.expires_at)
	};
}

function toAdminParent(v: unknown): AdminParent {
	const p = object(v);
	return {
		id: string(p.id),
		username: string(p.username),
		displayName: string(p.display_name),
		disabled: boolean(p.disabled),
		hasPassword: boolean(p.has_password),
		ssoLinked: boolean(p.sso_linked),
		createdAt: string(p.created_at),
		lastActiveAt: stringOrNull(p.last_active_at ?? null),
		link: p.link == null ? null : toAdminLink(p.link)
	};
}

// The response key says which link it is: a parent who never set a password gets an invite.
function toParentLink(v: unknown): ParentLink {
	const l = object(v);
	const expiresAt = string(l.expires_at);
	if (typeof l.reset_url === 'string') return { kind: 'reset', url: l.reset_url, expiresAt };
	return { kind: 'invite', url: string(l.invite_url), expiresAt };
}

function toSessionInfo(v: unknown): SessionInfo {
	const s = object(v);
	return {
		id: string(s.id),
		createdAt: string(s.created_at),
		lastSeenAt: string(s.last_seen_at),
		current: boolean(s.current),
		deviceLabel: stringOrNull(s.device_label ?? null)
	};
}

function toVolume(v: unknown): Volume {
	const o = object(v);
	return {
		ml: int(o.ml),
		floz_hundredths: int(o.floz_hundredths),
		typed_unit: oneOf(o.typed_unit, VOLUME_UNITS)
	};
}

function toBottleSource(v: unknown): BottleSource {
	const o = object(v);
	return { source: oneOf(o.source, BOTTLE_CONTENTS), volume: toVolume(o.volume) };
}

function toBottle(v: unknown): Bottle {
	const o = object(v);
	const contents = array(o.contents, (c) => oneOf(c, BOTTLE_CONTENTS));
	if (contents.length === 0) throw new ShapeError();
	return {
		id: string(o.id),
		at: string(o.at),
		contents,
		volume: toVolume(o.volume),
		sources: array(o.sources, toBottleSource),
		note: stringOrNull(o.note)
	};
}

function toDiaper(v: unknown): Diaper {
	const o = object(v);
	return {
		id: string(o.id),
		at: string(o.at),
		kind: oneOf(o.kind, DIAPER_KINDS),
		note: stringOrNull(o.note)
	};
}

function toMeal(v: unknown): Meal {
	const o = object(v);
	return {
		id: string(o.id),
		at: string(o.at),
		what: string(o.what),
		reaction: stringOrNull(o.reaction),
		note: stringOrNull(o.note)
	};
}

function toTemperature(v: unknown): Temperature {
	const o = object(v);
	return {
		cHundredths: int(o.c_hundredths),
		fHundredths: int(o.f_hundredths),
		typedUnit: oneOf(o.typed_unit, TEMP_UNITS)
	};
}

function toSymptom(v: unknown): Symptom {
	const o = object(v);
	return {
		id: string(o.id),
		at: string(o.at),
		symptom: oneOf(o.symptom, SYMPTOMS),
		severity: o.severity === null ? null : oneOf(o.severity, SEVERITIES),
		otherText: stringOrNull(o.other_text),
		temperature: nullOr(o.temperature, toTemperature),
		method: o.method === null ? null : oneOf(o.method, TEMP_METHODS),
		note: stringOrNull(o.note)
	};
}

function toPumpingSideVolume(v: unknown): PumpingSideVolume {
	const o = object(v);
	return { side: oneOf(o.side, NURSING_SIDES), volume: toVolume(o.volume) };
}

function toPumping(v: unknown): Pumping {
	const o = object(v);
	return {
		id: string(o.id),
		startedAt: string(o.started_at),
		durationSeconds: int(o.duration_seconds),
		volume: toVolume(o.volume),
		side: oneOf(o.side, PUMPING_SIDES),
		sides: array(o.sides, toPumpingSideVolume),
		note: stringOrNull(o.note)
	};
}

function toSleep(v: unknown): Sleep {
	const o = object(v);
	return {
		id: string(o.id),
		startedAt: string(o.started_at),
		endedAt: stringOrNull(o.ended_at),
		note: stringOrNull(o.note)
	};
}

function toMilk(v: unknown): Milk {
	const o = object(v);
	const gain = object(o.gain);
	const volume = object(o.volume);
	return {
		gain: { grams: int(gain.grams), ozHundredths: int(gain.oz_hundredths) },
		volume: { ml: int(volume.ml), flozHundredths: int(volume.floz_hundredths) }
	};
}

function toNursing(v: unknown): Nursing {
	const o = object(v);
	return {
		id: string(o.id),
		startedAt: string(o.started_at),
		endedAt: stringOrNull(o.ended_at),
		leftSeconds: int(o.left_seconds),
		rightSeconds: int(o.right_seconds),
		side: o.side === null ? null : oneOf(o.side, NURSING_SIDES),
		sideSince: stringOrNull(o.side_since),
		note: stringOrNull(o.note),
		weightBefore: nullOr(o.weight_before, toGrowthWeight),
		weightAfter: nullOr(o.weight_after, toGrowthWeight),
		milk: nullOr(o.milk, toMilk)
	};
}

const PARSERS: { [K in TrackerKind]: (v: unknown) => TrackerEntries[K] } = {
	bottles: toBottle,
	nursing: toNursing,
	pumping: toPumping,
	sleep: toSleep,
	tummy: toSleep,
	diapers: toDiaper,
	meals: toMeal,
	symptoms: toSymptom
};

function toPage<K extends TrackerKind>(kind: K, v: unknown): Page<TrackerEntries[K]> {
	return { items: list(v, kind, PARSERS[kind]), nextCursor: stringOrNull(object(v).next_cursor) };
}

// An item is its tracker's own view plus type and at; type is the singular name, kind the route name.
function toTimelineItem(v: unknown): TimelineItem {
	const o = object(v);
	if (o.type === 'visit') return { kind: 'visit', at: string(o.at), entry: toVisitRow(o) };
	const kind = TRACKER_KINDS.find((k) => TIMELINE_TYPE[k] === o.type);
	if (!kind) throw new ShapeError();
	return { kind, at: string(o.at), entry: PARSERS[kind](o) } as TimelineItem;
}

function toVolumeTotal(v: unknown): VolumeTotal {
	const o = object(v);
	return { count: int(o.count), ml: int(o.ml), floz_hundredths: int(o.floz_hundredths) };
}

function toDaySummary(v: unknown): DaySummary {
	const o = object(v);
	const nursing = object(o.nursing);
	const diapers = object(o.diapers);
	const sleep = object(o.sleep);
	return {
		date: string(o.date),
		bottles: toVolumeTotal(o.bottles),
		nursing: { count: int(nursing.count), seconds: int(nursing.seconds) },
		pumping: toVolumeTotal(o.pumping),
		diapers: {
			total: int(diapers.total),
			wet: int(diapers.wet),
			dirty: int(diapers.dirty),
			both: int(diapers.both),
			dry: int(diapers.dry)
		},
		sleep: { seconds: int(sleep.seconds), count: intOrNull(sleep.count ?? null) },
		tummy: { count: int(object(o.tummy).count), seconds: int(object(o.tummy).seconds) },
		meals: { count: int(object(o.meals).count) },
		symptoms: { count: o.symptoms ? int(object(o.symptoms).count) : 0 },
		visits: { count: o.visits ? int(object(o.visits).count) : null }
	};
}

function toModuleState(v: unknown): ModuleState {
	const o = object(v);
	return {
		module: oneOf(o.module, MODULES),
		enabled: boolean(o.enabled),
		default: boolean(o.default),
		overridden: boolean(o.overridden)
	};
}

// A missing last is an older API: every tracker then reads as unknown, not as empty.
function toLast(v: unknown): Home['last'] {
	if (v === undefined) return {};
	const out: Home['last'] = {};
	for (const [type, row] of Object.entries(object(v))) {
		if (TRACKER_KINDS.some((k) => TIMELINE_TYPE[k] === type)) {
			out[type as TimelineType] = row === null ? null : toTimelineItem(row);
		}
	}
	return out;
}

function toHome(v: unknown): Home {
	const o = object(v);
	const running = object(o.running);
	return {
		ageMonths: int(o.age_months),
		correctedBirthDate: stringOrNull(o.corrected_birth_date),
		band: oneOf(o.band, AGE_BANDS),
		modules: list(o, 'modules', toModuleState),
		running: {
			sleep: running.sleep === null ? null : toSleep(running.sleep),
			nursing: running.nursing === null ? null : toNursing(running.nursing),
			tummy: running.tummy === null ? null : toSleep(running.tummy)
		},
		today: toDaySummary(o.today),
		due: list(o, 'due', toHomeDue),
		last: toLast(o.last)
	};
}

const nullOr = <T>(v: unknown, parse: (v: unknown) => T): T | null =>
	v === null ? null : parse(v);

function toVaccineAge(v: unknown): VaccineAge {
	const o = object(v);
	return { n: int(o.n), unit: oneOf(o.unit, VACCINE_AGE_UNITS) };
}

function toHomeDue(v: unknown): HomeDue {
	const o = object(v);
	if (o.kind === 'visit') {
		return {
			kind: 'visit',
			id: string(o.id),
			startsAt: string(o.starts_at),
			visitKind: oneOf(o.visit_kind, VISIT_KINDS)
		};
	}
	if (o.kind === 'medication') {
		const m = object(o.medication);
		return {
			kind: 'medication',
			medication: { id: string(m.id), name: string(m.name) },
			dueAt: string(o.due_at),
			state: oneOf(o.state, ['due', 'overdue'])
		};
	}
	return {
		kind: oneOf(o.kind, ['vaccine']),
		from: toVaccineAge(o.from),
		status: oneOf(o.status, ['due', 'overdue']),
		count: int(o.count),
		doses: list(o, 'doses', (d) => {
			const dose = object(d);
			return {
				group: string(dose.group),
				series: int(dose.series),
				status: oneOf(dose.status, ['due', 'overdue'])
			};
		})
	};
}

function toVaccineSchemaInfo(v: unknown): VaccineSchemaInfo {
	const o = object(v);
	return {
		id: string(o.id),
		name: string(o.name),
		authority: string(o.authority),
		edition: string(o.edition),
		retrieved: string(o.retrieved),
		originUrl: string(o.origin_url),
		licence: string(o.licence),
		attribution: string(o.attribution)
	};
}

const toDismissReason = (v: unknown): VaccineDismissReason => oneOf(v, VACCINE_DISMISS_REASONS);

function toVaccineLine(v: unknown): VaccineLine {
	const o = object(v);
	return {
		id: string(o.id),
		group: string(o.group),
		antigen: string(o.antigen),
		series: int(o.series),
		kind: oneOf(o.kind, VACCINE_KINDS),
		status: oneOf(o.status, VACCINE_STATUSES),
		fromDate: string(o.from_date),
		untilDate: string(o.until_date),
		givenOn: stringOrNull(o.given_on),
		administration: stringOrNull(o.administration),
		dismissal: nullOr(o.dismissal, (d) => ({ reason: toDismissReason(object(d).reason) })),
		note: string(o.note)
	};
}

function toVaccineGroup(v: unknown): VaccineGroup {
	const o = object(v);
	return {
		from: toVaccineAge(o.from),
		fromDate: string(o.from_date),
		status: oneOf(o.status, VACCINE_STATUSES),
		lines: list(o, 'lines', toVaccineLine)
	};
}

function toVaccines(v: unknown): Vaccines {
	const o = object(v);
	return {
		schema: nullOr(o.schema, (s) => ({
			...toVaccineSchemaInfo(s),
			omitted: list(s, 'omitted', string)
		})),
		today: string(o.today),
		groups: list(o, 'groups', toVaccineGroup),
		also: list(o, 'also', toVaccineLine),
		recurring: list(o, 'recurring', (r) => {
			const rec = object(r);
			return {
				antigen: string(rec.antigen),
				lineId: string(rec.line_id),
				doses: list(rec, 'doses', (d) => {
					const dose = object(d);
					return { administration: string(dose.administration), givenOn: string(dose.given_on) };
				})
			};
		}),
		other: list(o, 'other', (d) => {
			const dose = object(d);
			return {
				administration: string(dose.administration),
				antigen: string(dose.antigen),
				givenOn: string(dose.given_on),
				product: stringOrNull(dose.product)
			};
		})
	};
}

function toVaccineCatalogue(v: unknown): VaccineCatalogue {
	return {
		antigens: list(v, 'antigens', (a) => {
			const o = object(a);
			return { id: string(o.id), name: string(o.name) };
		}),
		products: list(v, 'products', (p) => {
			const o = object(p);
			return { id: string(o.id), name: string(o.name), antigens: list(o, 'antigens', string) };
		})
	};
}

function toAdministration(v: unknown): Administration {
	const o = object(v);
	return {
		id: string(o.id),
		visitId: stringOrNull(o.visit_id),
		givenOn: string(o.given_on),
		antigens: list(o, 'antigens', string),
		lot: stringOrNull(o.lot),
		product: stringOrNull(o.product),
		note: stringOrNull(o.note)
	};
}

function toSchedule(v: unknown): Schedule {
	const o = object(v);
	switch (o.kind) {
		case 'none':
			return { kind: 'none' };
		case 'times':
			return { kind: 'times', times: array(o.times, string) };
		case 'every':
			return { kind: 'every', hours: int(o.hours) };
		default:
			throw new ShapeError();
	}
}

function toMedication(v: unknown): Medication {
	const o = object(v);
	return {
		id: string(o.id),
		visitId: stringOrNull(o.visit_id),
		name: string(o.name),
		dose: string(o.dose),
		schedule: toSchedule(o.schedule),
		startAt: string(o.start_at),
		endOn: stringOrNull(o.end_on),
		active: boolean(o.active),
		note: stringOrNull(o.note),
		lastDose: nullOr(o.last_dose, (d) => {
			const dose = object(d);
			return {
				id: string(dose.id),
				givenAt: string(dose.given_at),
				amount: stringOrNull(dose.amount)
			};
		}),
		nextDue: nullOr(o.next_due, (d) => ({ dueAt: string(object(d).due_at) })),
		overdue: nullOr(o.overdue, (d) => ({ dueAt: string(object(d).due_at) })),
		doseCount: int(o.dose_count)
	};
}

function toMedicationDose(v: unknown): MedicationDose {
	const o = object(v);
	return {
		id: string(o.id),
		medication: string(o.medication),
		givenAt: string(o.given_at),
		amount: stringOrNull(o.amount),
		note: stringOrNull(o.note)
	};
}

function toVisit(o: Wire): Visit {
	return {
		id: string(o.id),
		startsAt: string(o.starts_at),
		durationMin: int(o.duration_min),
		kind: oneOf(o.kind, VISIT_KINDS),
		status: oneOf(o.status, VISIT_STATUSES),
		cancelledAt: stringOrNull(o.cancelled_at),
		provider: stringOrNull(o.provider),
		location: stringOrNull(o.location),
		providerNpi: stringOrNull(o.provider_npi),
		note: stringOrNull(o.note),
		outcomeNotes: stringOrNull(o.outcome_notes),
		revision: int(o.revision)
	};
}

function toVisitDetail(v: unknown): VisitDetail {
	const o = object(v);
	const linked = object(o.linked);
	return {
		...toVisit(o),
		linked: {
			growth: list(linked, 'growth', (r) => {
				const g = object(r);
				return { id: string(g.id), measuredOn: string(g.measured_on) };
			}),
			vaccinations: list(linked, 'vaccinations', (r) => {
				const a = object(r);
				return {
					id: string(a.id),
					givenOn: string(a.given_on),
					antigens: list(a, 'antigens', string)
				};
			}),
			medications: list(linked, 'medications', (r) => {
				const m = object(r);
				return { id: string(m.id), name: string(m.name), doseCount: int(m.dose_count) };
			})
		}
	};
}

// A list or timeline row: linked holds counts, not rows.
function toVisitRow(v: unknown): VisitRow {
	const o = object(v);
	const linked = object(o.linked);
	return {
		...toVisit(o),
		linked: {
			growth: int(linked.growth),
			vaccinations: int(linked.vaccinations),
			medications: int(linked.medications)
		}
	};
}

function toProviderResult(v: unknown): ProviderResult {
	const o = object(v);
	return {
		npi: string(o.npi),
		name: string(o.name),
		credential: stringOrNull(o.credential),
		taxonomy: stringOrNull(o.taxonomy),
		address: string(o.address),
		phone: stringOrNull(o.phone)
	};
}

function toProviderPage(v: unknown): ProviderPage {
	const o = object(v);
	return { results: list(o, 'results', toProviderResult), more: boolean(o.more) };
}

// The API's body keys; a term left out is not sent.
function providerBody(q: ProviderQuery): Wire {
	const body: Wire = { kind: q.kind };
	const keys = [
		['last_name', q.lastName],
		['first_name', q.firstName],
		['organization', q.organization],
		['state', q.state],
		['city', q.city],
		['postal_code', q.postalCode]
	] as const;
	for (const [k, v] of keys) if (v !== undefined) body[k] = v;
	return body;
}

function toMilestoneReached(v: unknown): MilestoneReached {
	const o = object(v);
	return { id: string(o.id), reachedOn: string(o.reached_on), note: stringOrNull(o.note) };
}

const toMilestoneDomain = (v: unknown) => oneOf(v, MILESTONE_DOMAINS);

function toMilestoneAge(v: unknown): number {
	const age = int(v);
	if (!(MILESTONE_AGES as readonly number[]).includes(age)) throw new ShapeError();
	return age;
}

function toMilestoneItem(v: unknown): MilestoneItem {
	const o = object(v);
	return {
		id: string(o.id),
		domain: toMilestoneDomain(o.domain),
		text: string(o.text),
		reached: nullOr(o.reached, toMilestoneReached)
	};
}

function toMilestoneChecklist(v: unknown): MilestoneChecklist {
	const o = object(v);
	return {
		ageMonths: toMilestoneAge(o.age_months),
		position: oneOf(o.position, MILESTONE_POSITIONS),
		items: list(o, 'items', toMilestoneItem)
	};
}

function toMilestones(v: unknown): Milestones {
	const o = object(v);
	const c = object(o.catalog);
	const age = object(o.age);
	return {
		catalog: {
			id: string(c.id),
			name: string(c.name),
			authority: string(c.authority),
			edition: string(c.edition),
			retrieved: string(c.retrieved),
			originUrl: string(c.origin_url),
			licence: string(c.licence),
			attribution: string(c.attribution),
			screeningNote: string(c.screening_note)
		},
		age: {
			chronologicalMonths: int(age.chronological_months),
			correctedMonths: intOrNull(age.corrected_months),
			basisMonths: int(age.basis_months)
		},
		catalogShown: boolean(o.catalog_shown),
		checklists: list(o, 'checklists', toMilestoneChecklist),
		custom: list(o, 'custom', (r) => ({ ...toMilestoneReached(r), text: string(object(r).text) })),
		retired: list(o, 'retired', (r) => {
			const row = object(r);
			return { ...toMilestoneReached(r), item: string(row.item), text: string(row.text) };
		}),
		reached: list(o, 'reached', (r) => {
			const row = object(r);
			return {
				...toMilestoneReached(r),
				item: string(row.item),
				ageMonths: toMilestoneAge(row.age_months),
				domain: toMilestoneDomain(row.domain),
				text: string(row.text)
			};
		})
	};
}

function toMilestoneEntry(v: unknown): MilestoneEntry {
	const o = object(v);
	return { ...toMilestoneReached(o), item: stringOrNull(o.item), text: string(o.text) };
}

function toPushState(v: unknown): PushState {
	const o = object(v);
	if (!boolean(o.enabled)) return { enabled: false };
	const publicKey = string(o.public_key);
	if (publicKey === '') throw new ShapeError();
	return { enabled: true, publicKey };
}

// Only these four fields are read: an endpoint or key in a reply is never copied out.
function toPushDevice(v: unknown): PushDevice {
	const o = object(v);
	return {
		id: string(o.id),
		label: string(o.label),
		createdAt: string(o.created_at),
		kids: array(o.kids, string)
	};
}

function toNtfyState(v: unknown): NtfyState {
	const o = object(v);
	if (!boolean(o.enabled)) return { enabled: false, hasTopic: boolean(o.has_topic) };
	return {
		enabled: true,
		server: string(o.server),
		topic: stringOrNull(o.topic),
		kids: array(o.kids, string)
	};
}

function toGrowthWeight(v: unknown): GrowthWeight {
	const o = object(v);
	return {
		grams: int(o.grams),
		ozHundredths: int(o.oz_hundredths),
		typedUnit: oneOf(o.typed_unit, WEIGHT_UNITS)
	};
}

function toGrowthLength(v: unknown): GrowthLength {
	const o = object(v);
	return {
		mm: int(o.mm),
		inHundredths: int(o.in_hundredths),
		typedUnit: oneOf(o.typed_unit, LENGTH_UNITS)
	};
}

function toGrowthScore(v: unknown): GrowthScore {
	const o = object(v);
	return boolean(o.scored)
		? { scored: true, z: number(o.z), percentile: number(o.percentile) }
		: { scored: false, reason: oneOf(o.reason, GROWTH_SCORE_REASONS) };
}

function toGrowthRow(v: unknown): GrowthRow {
	const o = object(v);
	const age = object(o.age);
	const scores = object(o.scores);
	return {
		id: string(o.id),
		visitId: stringOrNull(o.visit_id),
		measuredOn: string(o.measured_on),
		weight: nullOr(o.weight, toGrowthWeight),
		length: nullOr(o.length, toGrowthLength),
		head: nullOr(o.head, toGrowthLength),
		note: stringOrNull(o.note),
		ageDays: int(age.days),
		correctedDays: intOrNull(age.corrected_days),
		scores: {
			weight: nullOr(scores.weight, toGrowthScore),
			length: nullOr(scores.length, toGrowthScore),
			head: nullOr(scores.head, toGrowthScore),
			bmi: nullOr(scores.bmi, (b) => ({
				...toGrowthScore(b),
				value: number(object(b).value)
			}))
		}
	};
}

function toCurves(v: unknown): Curves {
	const o = object(v);
	return {
		source: oneOf(o.source, GROWTH_SOURCES),
		measure: oneOf(o.measure, MEASURES),
		sex: oneOf(o.sex, ['female', 'male']),
		covered: boolean(o.covered),
		reason: stringOrNull(o.reason),
		fromMonths: number(o.from_months),
		toMonths: number(o.to_months),
		lines: array(o.lines, (l) => {
			const line = object(l);
			return {
				percentile: number(line.percentile),
				points: array(line.points, (p) => {
					const point = object(p);
					return {
						ageMonths: number(point.age_months),
						metric: number(point.metric),
						imperial: nullOr(point.imperial, number),
						gap: point.gap == null ? false : boolean(point.gap)
					};
				})
			};
		}),
		correctedAgeAxis: boolean(o.corrected_age_axis)
	};
}

function toGrowthSourceInfo(v: unknown): GrowthSourceInfo {
	const o = object(v);
	return {
		id: oneOf(o.id, GROWTH_SOURCES),
		name: string(o.name),
		attribution: string(o.attribution),
		licence: string(o.licence),
		version: string(o.version),
		originUrl: string(o.origin_url),
		retrieved: string(o.retrieved),
		coverage: array(o.coverage, (c) => {
			const cov = object(c);
			return {
				measure: oneOf(cov.measure, MEASURES),
				fromMonths: number(cov.from_months),
				toMonths: number(cov.to_months)
			};
		})
	};
}

const kidBody = (k: KidInput) => ({
	name: k.name,
	birth_date: k.birthDate,
	sex: k.sex,
	gestation_weeks: k.gestationWeeks,
	gestation_days: k.gestationDays,
	time_zone: k.timeZone,
	...(k.growthSource === undefined ? {} : { growth_source: k.growthSource }),
	...(k.vaccineSchema === undefined ? {} : { vaccine_schema: k.vaccineSchema }),
	...(k.reminderOverdueMinutes === undefined
		? {}
		: { reminder_overdue_minutes: k.reminderOverdueMinutes }),
	...(k.tummyGoalMinutes === undefined ? {} : { tummy_goal_minutes: k.tummyGoalMinutes })
});

const NOT_FOUND = { ok: false, status: 404, reason: 'not_found' } as const;
const PARENT_NOT_FOUND = { ...NOT_FOUND, code: 'parent_not_found' } as const;
// ---- The Connect transport: the legacy JSON the parsers above read, from and to the API's messages.

const M = HappybabytrackerService.method;
type Method = DescMethod;

const TIMESTAMP = 'google.protobuf.Timestamp';
const STRING_LIST = 'happybabytracker.v1.StringList';
const LATEST_ENTRY = 'happybabytracker.v1.LatestEntry';
// The API's flat legacy objects: the discriminator names the oneof member holding the rest (the bridge's unions).
const UNIONS: Record<string, string> = {
	'happybabytracker.v1.TimelineItem': 'type',
	'happybabytracker.v1.DueItem': 'kind'
};
const INT64: readonly ScalarType[] = [
	ScalarType.INT64,
	ScalarType.UINT64,
	ScalarType.SINT64,
	ScalarType.FIXED64,
	ScalarType.SFIXED64
];

// An instant as the legacy API wrote it: RFC 3339 UTC, whole seconds.
const rfc3339 = (t: Timestamp) =>
	timestampDate(t)
		.toISOString()
		.replace(/\.\d{3}Z$/, 'Z');

const legacyScalar = (v: unknown) => (typeof v === 'bigint' ? Number(v) : v);

function legacyMessage(desc: DescMessage, v: unknown): unknown {
	if (desc.typeName === TIMESTAMP) return rfc3339(v as Timestamp);
	if (desc.typeName === STRING_LIST) return [...(v as { values: string[] }).values];
	if (desc.typeName === LATEST_ENTRY) {
		const item = (v as { item?: unknown }).item;
		const field = desc.fields[0];
		return item === undefined || field.fieldKind !== 'message'
			? null
			: toLegacy(field.message, item);
	}
	return toLegacy(desc, v);
}

function legacyField(f: DescField, v: unknown): unknown {
	switch (f.fieldKind) {
		case 'message':
			return v === undefined ? null : legacyMessage(f.message, v);
		case 'list':
			return (v as unknown[]).map((x) =>
				f.listKind === 'message' ? legacyMessage(f.message, x) : legacyScalar(x)
			);
		case 'map':
			return Object.fromEntries(
				Object.entries(v as Record<string, unknown>).map(([k, x]) => [
					k,
					f.mapKind === 'message' ? legacyMessage(f.message, x) : legacyScalar(x)
				])
			);
		default:
			// An unset optional scalar is the legacy null; an implicit one is always set.
			return v === undefined ? null : legacyScalar(v);
	}
}

/** msg as the legacy API's JSON: field names as declared, an unset optional field null, instants as text. */
export function toLegacy(desc: DescMessage, msg: unknown): Wire {
	const m = msg as Record<string, unknown>;
	const out: Wire = {};
	for (const f of desc.fields) {
		if (f.oneof) {
			const sel = m[f.oneof.localName] as { case?: string; value?: unknown } | undefined;
			if (sel?.case === f.localName) out[f.name] = legacyField(f, sel.value);
			continue;
		}
		out[f.name] = legacyField(f, m[f.localName]);
	}
	const key = UNIONS[desc.typeName];
	if (key === undefined) return out;
	// A union is flat: its member's fields beside the discriminator, the union's own at winning.
	const flat: Wire = {};
	for (const f of desc.fields) {
		if (!f.oneof) continue;
		const inner = out[f.name];
		if (inner !== undefined) Object.assign(flat, inner as Wire);
	}
	for (const f of desc.fields) if (!f.oneof) flat[f.name] = out[f.name];
	return flat;
}

function initScalar(f: DescField, v: unknown): unknown {
	const scalar =
		f.fieldKind === 'scalar' || (f.fieldKind === 'list' && f.listKind === 'scalar')
			? f.scalar
			: f.fieldKind === 'map' && f.mapKind === 'scalar'
				? f.scalar
				: undefined;
	if (scalar !== undefined && INT64.includes(scalar) && typeof v === 'number') return BigInt(v);
	return v;
}

function initMessage(desc: DescMessage, v: unknown): unknown {
	if (desc.typeName === STRING_LIST) return { values: v };
	if (desc.typeName === TIMESTAMP) return timestampFromDate(new Date(string(v)));
	return fromLegacy(desc, object(v));
}

function initField(f: DescField, v: unknown): unknown {
	switch (f.fieldKind) {
		case 'message':
			return initMessage(f.message, v);
		case 'list':
			return array(v, (x) =>
				f.listKind === 'message' ? initMessage(f.message, x) : initScalar(f, x)
			);
		case 'map':
			return Object.fromEntries(
				Object.entries(object(v)).map(([k, x]) => [
					k,
					f.mapKind === 'message' ? initMessage(f.message, x) : initScalar(f, x)
				])
			);
		default:
			return initScalar(f, v);
	}
}

/**
 * The message's fields from a legacy JSON body: a null names the field in the message's clear list (an update's
 * "set to null"), a list of strings fills a StringList, and a key the message lacks is a shape error.
 */
export function fromLegacy(desc: DescMessage, body: Wire): Record<string, unknown> {
	const init: Record<string, unknown> = {};
	const cleared: string[] = [];
	for (const [k, v] of Object.entries(body)) {
		if (v === undefined) continue;
		const f = desc.fields.find((x) => x.name === k);
		if (!f) throw new ShapeError();
		if (v === null) {
			cleared.push(k);
			continue;
		}
		init[f.localName] = initField(f, v);
	}
	const clear = desc.fields.find((x) => x.name === 'clear');
	if (cleared.length > 0 && clear) init[clear.localName] = cleared;
	return init;
}

// The legacy status each refusal stood for: the bridge's mapping (kidapi/bridge.go), read backwards. undefined is a
// call that never got an answer.
export function failureOf(r: Refusal | undefined): Extract<ApiResult<never>, { ok: false }> {
	if (r === undefined) return { ok: false, status: 0, reason: 'unavailable' };
	const named = (status: number, reason: ApiReason) => {
		const f: Extract<ApiResult<never>, { ok: false }> = { ok: false, status, reason };
		if (r.name !== '') f.code = r.name;
		if (r.field) f.field = r.field;
		return f;
	};
	switch (r.code) {
		case Code.NotFound:
			// The kit's own not found reads as the legacy API's: an unknown and an ungranted kid alike.
			return r.name === 'not found' ? { ...NOT_FOUND, code: 'not_found' } : named(404, 'not_found');
		case Code.Unimplemented:
			return { ...NOT_FOUND };
		case Code.InvalidArgument:
			return named(422, 'invalid');
		case Code.AlreadyExists:
		case Code.FailedPrecondition:
			return named(409, 'conflict');
		case Code.ResourceExhausted:
			if (r.retryAfterSeconds !== undefined) return named(429, 'rate_limited');
			return r.name === 'limit' ? named(409, 'conflict') : named(413, 'error');
		case Code.PermissionDenied:
			// The kit's own denial names nothing; a refusal's name (mode_refused, no_access) is kept.
			return r.name === 'permission denied'
				? { ok: false, status: 403, reason: 'forbidden' }
				: named(403, 'forbidden');
		case Code.Unauthenticated:
			return { ok: false, status: 401, reason: 'unauthorized', code: 'no_session' };
		case Code.Unavailable:
			return named(503, 'unavailable');
		case Code.DeadlineExceeded:
		case Code.Canceled:
			return { ok: false, status: 0, reason: 'unavailable' };
		default:
			return { ok: false, status: 500, reason: 'error' };
	}
}

// One fixed-shape line per failure: never a message, a field value or a token.
function logFailure(endpoint: Endpoint, status: number): void {
	console.error(
		JSON.stringify({
			level: 'error',
			msg: 'api call failed',
			endpoint,
			status: status === 0 ? 'network' : status
		})
	);
}

/** A redeemed link's session: its token, set as the kit's session cookie until it expires. */
export type Redeemed = { token: string; expiresAt: Date };

const toRedeemed = (b: Wire): Redeemed => ({
	token: string(b.session_token),
	expiresAt: new Date(string(b.expires_at))
});

/** What the kit's tenant SSO purpose proved (oidc.claims), as the API's RedeemInviteSSO takes it. */
export type SsoClaims = {
	iss: string;
	sub: string;
	preferredUsername: string;
	groups: string[];
	/** RFC 3339. */
	authTime: string;
};

/**
 * The API's clients for one request, the person's (forRequest) and the service's own (forService), and the kit's
 * reading of a failed call (refusalOf).
 */
export type ApiClients = {
	person: () => Clients;
	service: () => Clients;
	refusal: (err: unknown) => Refusal | undefined;
};

// The RPCs of each tracker, and the response field each single entry comes in.
const TRACKER_RPCS = {
	bottles: {
		list: M.listBottles,
		get: M.getBottle,
		create: M.createBottle,
		update: M.updateBottle,
		remove: M.deleteBottle,
		wrap: 'bottle'
	},
	diapers: {
		list: M.listDiapers,
		get: M.getDiaper,
		create: M.createDiaper,
		update: M.updateDiaper,
		remove: M.deleteDiaper,
		wrap: 'diaper'
	},
	meals: {
		list: M.listMeals,
		get: M.getMeal,
		create: M.createMeal,
		update: M.updateMeal,
		remove: M.deleteMeal,
		wrap: 'meal'
	},
	pumping: {
		list: M.listPumping,
		get: M.getPumping,
		create: M.createPumping,
		update: M.updatePumping,
		remove: M.deletePumping,
		wrap: 'pumping'
	},
	sleep: {
		list: M.listSleep,
		get: M.getSleep,
		create: M.createSleep,
		update: M.updateSleep,
		remove: M.deleteSleep,
		wrap: 'sleep'
	},
	tummy: {
		list: M.listTummy,
		get: M.getTummy,
		create: M.createTummy,
		update: M.updateTummy,
		remove: M.deleteTummy,
		wrap: 'tummy'
	},
	nursing: {
		list: M.listNursing,
		get: M.getNursing,
		create: M.createNursing,
		update: M.updateNursing,
		remove: M.deleteNursing,
		wrap: 'nursing'
	},
	symptoms: {
		list: M.listSymptoms,
		get: M.getSymptom,
		create: M.createSymptom,
		update: M.updateSymptom,
		remove: M.deleteSymptom,
		wrap: 'symptom'
	}
} satisfies {
	[K in TrackerKind]: Record<'list' | 'get' | 'create' | 'update' | 'remove', Method> & {
		wrap: string;
	};
};

const END_TIMER_RPCS = { sleep: M.endSleep, tummy: M.endTummy, nursing: M.endNursing } satisfies {
	[K in TimerKind]: Method;
};

// A list's window and page, as the legacy query named them.
const listBody = (q: ListQuery & TimelineQuery) => ({
	from: q.from,
	to: q.to,
	limit: q.limit,
	cursor: q.cursor
});

const NONE = () => null;

export type Api = ReturnType<typeof createApi>;

export function createApi(clients: ApiClients) {
	let person: Clients | undefined;
	let service: Clients | undefined;
	const hbt = () => (person ??= clients.person()).service(HappybabytrackerService);
	const hbtService = () => (service ??= clients.service()).service(HappybabytrackerService);

	async function invoke(
		svc: () => ReturnType<typeof hbt>,
		method: Method,
		init: Record<string, unknown>,
		timeoutMs: number
	): Promise<unknown> {
		const call = (
			svc() as unknown as Record<string, (req: unknown, o: object) => Promise<unknown>>
		)[method.localName];
		return call(create(method.input, init as never), { timeoutMs });
	}

	// A call whose answer is read as the legacy JSON: the field wrap of the response when named.
	async function call<T>(
		endpoint: Endpoint,
		method: Method,
		body: Wire,
		parse: ((body: Wire) => T) | null,
		opts: { wrap?: string; svc?: () => ReturnType<typeof hbt> } = {}
	): Promise<ApiResult<T>> {
		let res: unknown;
		try {
			res = await invoke(opts.svc ?? hbt, method, fromLegacy(method.input, body), API_TIMEOUT_MS);
		} catch (e) {
			if (e instanceof ShapeError) {
				logFailure(endpoint, 400);
				return { ok: false, status: 400, reason: 'error' };
			}
			const f = failureOf(clients.refusal(e));
			logFailure(endpoint, f.status);
			return f;
		}
		if (parse === null) return { ok: true, data: null as T };
		try {
			const legacy = toLegacy(method.output, res);
			return { ok: true, data: parse(opts.wrap ? object(legacy[opts.wrap]) : legacy) };
		} catch {
			logFailure(endpoint, 200);
			return { ok: false, status: 200, reason: 'error' };
		}
	}

	// A file the API built: served only as the attachment expected, with the legacy disposition.
	async function download(
		endpoint: Endpoint,
		method: Method,
		body: Wire,
		d: { timeoutMs: number; contentType: string; disposition: RegExp }
	): Promise<ExportResult> {
		let res: { file?: { content: Uint8Array; contentType: string; filename: string } };
		try {
			res = (await invoke(hbt, method, fromLegacy(method.input, body), d.timeoutMs)) as typeof res;
		} catch (e) {
			const f = failureOf(clients.refusal(e));
			logFailure(endpoint, f.status);
			return f;
		}
		const file = res.file;
		const disposition = file ? `attachment; filename="${file.filename}"` : '';
		if (!file || file.contentType !== d.contentType || !d.disposition.test(disposition)) {
			logFailure(endpoint, 200);
			return { ok: false, status: 200, reason: 'error' };
		}
		return {
			ok: true,
			body: new Blob([file.content as Uint8Array<ArrayBuffer>]).stream(),
			contentType: file.contentType,
			disposition
		};
	}

	// An id outside ID_PATTERN answers 404 without a call, like an unknown id.
	function withId<T>(id: string, run: (id: string) => Promise<ApiResult<T>>) {
		return ID_PATTERN.test(id) ? run(id) : Promise.resolve<ApiResult<T>>(NOT_FOUND);
	}

	// A kind or module outside its list never reaches a call, whatever the caller cast.
	const known = <T>(ok: boolean, run: () => Promise<ApiResult<T>>) =>
		ok ? run() : Promise.resolve<ApiResult<T>>(NOT_FOUND);

	const withKidEntry = <T>(
		kidId: string,
		id: string,
		run: (kidId: string, id: string) => Promise<ApiResult<T>>
	) => withId(kidId, (k) => withId(id, (i) => run(k, i)));

	// The lines of one card, all of them or none; a line id outside VACCINE_LINE_PATTERN answers 404 without a call.
	const withKidLines = (
		kidId: string,
		lines: string[],
		run: (kidId: string, line: string, more: string[]) => Promise<ApiResult<string[]>>
	): Promise<ApiResult<string[]>> =>
		withId(kidId, async (k) => {
			if (lines.length === 0 || !lines.every((l) => VACCINE_LINE_PATTERN.test(l))) return NOT_FOUND;
			const [first, ...more] = lines;
			const r = await run(k, first, more);
			if (!r.ok || r.data.length === more.length) return r;
			// An API that predates the repeated field took only the first line: the others follow one by one.
			for (const line of more) {
				const next = await run(k, line, []);
				if (!next.ok) return next;
			}
			return { ...r, data: more };
		});

	// An invite or reset link's token: anything outside TOKEN_PATTERN never reaches the API.
	const withToken = <T>(token: string, run: (token: string) => Promise<ApiResult<T>>) =>
		TOKEN_PATTERN.test(token) ? run(token) : Promise.resolve<ApiResult<T>>(NOT_FOUND);

	const page =
		<T>(key: string, item: (row: unknown) => T) =>
		(b: Wire) => ({ items: list(b, key, item), nextCursor: stringOrNull(b.next_cursor) });

	// A link's URL is the one set: the response leaves the other empty.
	const link = (b: Wire) => {
		const l: Wire = { expires_at: b.expires_at };
		if (typeof b.reset_url === 'string' && b.reset_url !== '') l.reset_url = b.reset_url;
		else l.invite_url = b.invite_url;
		return toParentLink(l);
	};

	return {
		listParents: () =>
			call('list_parents', M.listParents, {}, (b) => list(b, 'parents', toAdminParent)),
		createParent: (username: string, displayName: string) =>
			call('create_parent', M.createParent, { username, display_name: displayName }, (b) => ({
				parent: toAdminParent(b.parent),
				link: link(b)
			})),
		parentLink: (id: string) =>
			withId(id, (i) => call('parent_link', M.issueResetLink, { parent_id: i }, link)),
		setParentDisabled: (id: string, disabled: boolean) =>
			withId(id, (i) =>
				call(
					disabled ? 'disable_parent' : 'enable_parent',
					M.setParentDisabled,
					{ parent_id: i, disabled },
					NONE
				)
			),
		// GetRemindersHealth (public): unavailable means a delivery is stuck or failed lately.
		remindersHealth: () =>
			call('reminders_health', M.getRemindersHealth, {}, NONE, { svc: hbtService }),
		// The link RPCs are service-only: the person has no session yet.
		peekToken: (token: string): Promise<ApiResult<TokenInfo>> =>
			withToken(token, (t) =>
				call(
					'peek_token',
					M.peekLink,
					{ token: t },
					(b) => toTokenInfo({ kind: b.kind, username: b.username }),
					{ svc: hbtService }
				)
			),
		redeemToken: (token: string, password: string, clientAddress: string, deviceLabel: string) =>
			withToken(token, (t) =>
				call(
					'redeem_token',
					M.redeemLink,
					{ token: t, password, client_address: clientAddress, device_label: deviceLabel },
					toRedeemed,
					{ svc: hbtService }
				)
			),
		redeemTokenOidc: (token: string, claims: SsoClaims, deviceLabel: string) =>
			withToken(token, (t) =>
				call(
					'redeem_token_oidc',
					M.redeemInviteSSO,
					{
						token: t,
						claims: {
							iss: claims.iss,
							sub: claims.sub,
							preferred_username: claims.preferredUsername,
							groups: claims.groups,
							auth_time: claims.authTime
						},
						device_label: deviceLabel
					},
					toRedeemed,
					{ svc: hbtService }
				)
			),
		// A count only, never a kid (spec §8.3).
		kidsWithoutActiveGuardian: () =>
			call('kids_without_guardian', M.countKidsWithoutActiveGuardian, {}, (b) => int(b.count)),
		unlinkParentSso: (id: string) =>
			withId(id, (i) => call('unlink_parent_sso', M.unlinkParent, { parent_id: i }, NONE)),

		profile: () => call('session', M.getProfile, {}, toParent, { wrap: 'profile' }),
		updateProfile: (displayName: string, units: Units) =>
			call('update_profile', M.updateProfile, { display_name: displayName, units }, toParent, {
				wrap: 'profile'
			}),
		// The kit's own sessions: the signed-in person's, ended one by one.
		listSessions: async (): Promise<ApiResult<SessionInfo[]>> => {
			try {
				const res = await (person ??= clients.person()).session.listSessions({});
				return {
					ok: true,
					data: res.sessions.map((s) => ({
						id: s.id,
						createdAt: s.createdAt ? rfc3339(s.createdAt) : '',
						lastSeenAt: s.lastSeenAt ? rfc3339(s.lastSeenAt) : '',
						current: s.current,
						deviceLabel: s.deviceLabel === '' ? null : s.deviceLabel
					}))
				};
			} catch (e) {
				const f = failureOf(clients.refusal(e));
				logFailure('list_sessions', f.status);
				return f;
			}
		},
		deleteSession: (id: string) =>
			withId(id, async (i): Promise<ApiResult<null>> => {
				try {
					await (person ??= clients.person()).session.revokeSession({ sessionId: i });
					return { ok: true, data: null };
				} catch (e) {
					const f = failureOf(clients.refusal(e));
					logFailure('delete_session', f.status);
					return f;
				}
			}),

		listKids: () => call('list_kids', M.listKids, {}, (b) => list(b, 'kids', toKid)),
		createKid: (kid: KidInput) =>
			call('create_kid', M.createKid, kidBody(kid), toKid, { wrap: 'kid' }),
		getKid: (id: string) =>
			withId(id, (i) => call('get_kid', M.getKid, { kid_id: i }, toKid, { wrap: 'kid' })),
		// Sends every field: gestation null clears it, as the legacy PATCH read an explicit null.
		updateKid: (id: string, kid: KidInput) =>
			withId(id, (i) =>
				call('update_kid', M.updateKid, { kid_id: i, ...kidBody(kid) }, toKid, { wrap: 'kid' })
			),
		deleteKid: (id: string, confirmName: string) =>
			withId(id, (i) =>
				call('delete_kid', M.deleteKid, { kid_id: i, confirm_name: confirmName }, NONE)
			),
		kidCounts: (kidId: string) =>
			withId(kidId, (i) =>
				call('kid_counts', M.getKidCounts, { kid_id: i }, (b) => ({ entries: int(b.entries) }))
			),
		listAccess: (kidId: string) =>
			withId(kidId, (i) =>
				call('list_access', M.listAccess, { kid_id: i }, (b) => list(b, 'grants', toGrant))
			),
		// The API normalises the username; a dot segment was refused before it reached a path.
		setAccess(kidId: string, username: string, role: Role): Promise<ApiResult<null>> {
			const name = username.trim();
			if (name === '' || name === '.' || name === '..') return Promise.resolve(PARENT_NOT_FOUND);
			return withId(kidId, (i) =>
				call('set_access', M.setAccess, { kid_id: i, username: name, role }, NONE)
			);
		},
		removeAccess: (kidId: string, parentId: string) =>
			withId(kidId, (k) =>
				withId(parentId, (p) =>
					call('remove_access', M.removeAccess, { kid_id: k, parent_id: p }, NONE)
				)
			),
		// A caregiver ends their own grant; a guardian removes their own through removeAccess.
		leaveKid: (kidId: string) =>
			withId(kidId, (k) => call('remove_access', M.leaveKid, { kid_id: k }, NONE)),

		// input is the API's own JSON body, as readEntryForm builds it.
		tracker<K extends TrackerKind>(kind: K) {
			const ok = (TRACKER_KINDS as readonly string[]).includes(kind);
			const rpc = TRACKER_RPCS[kind];
			const parse = (b: Wire) => PARSERS[kind](b);
			return {
				list: (kidId: string, query: ListQuery = {}) =>
					known(ok, () =>
						withId(kidId, (k) =>
							call(`list_${kind}`, rpc.list, { kid_id: k, ...listBody(query) }, (b) =>
								toPage(kind, b)
							)
						)
					),
				get: (kidId: string, id: string) =>
					known(ok, () =>
						withKidEntry(kidId, id, (k, i) =>
							call(`get_${kind}`, rpc.get, { kid_id: k, entry_id: i }, parse, { wrap: rpc.wrap })
						)
					),
				create: (kidId: string, input: EntryBody) =>
					known(ok, () =>
						withId(kidId, (k) =>
							call(`create_${kind}`, rpc.create, { ...object(input), kid_id: k }, parse, {
								wrap: rpc.wrap
							})
						)
					),
				update: (kidId: string, id: string, input: EntryBody) =>
					known(ok, () =>
						withKidEntry(kidId, id, (k, i) =>
							call(
								`update_${kind}`,
								rpc.update,
								{ ...object(input), kid_id: k, entry_id: i },
								parse,
								{ wrap: rpc.wrap }
							)
						)
					),
				remove: (kidId: string, id: string) =>
					known(ok, () =>
						withKidEntry(kidId, id, (k, i) =>
							call(`delete_${kind}`, rpc.remove, { kid_id: k, entry_id: i }, NONE)
						)
					)
			};
		},
		// input is the API's own JSON body, as the medication form builds it.
		medications: {
			list: (kidId: string) =>
				withId(kidId, (k) =>
					call('list_medication', M.listMedications, { kid_id: k }, (b) =>
						list(b, 'medications', toMedication)
					)
				),
			get: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('get_medication', M.getMedication, { kid_id: k, entry_id: i }, toMedication, {
						wrap: 'medication'
					})
				),
			create: (kidId: string, input: EntryBody) =>
				withId(kidId, (k) =>
					call(
						'create_medication',
						M.createMedication,
						{ ...object(input), kid_id: k },
						toMedication,
						{
							wrap: 'medication'
						}
					)
				),
			update: (kidId: string, id: string, input: EntryBody) =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'update_medication',
						M.updateMedication,
						{ ...object(input), kid_id: k, entry_id: i },
						toMedication,
						{ wrap: 'medication' }
					)
				),
			remove: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('delete_medication', M.deleteMedication, { kid_id: k, entry_id: i }, NONE)
				)
		},
		// input is the API's own JSON body; outcome's carries the revision it was read at.
		visits: {
			list: (kidId: string, query: VisitQuery = {}) =>
				withId(kidId, (k) =>
					call(
						'list_visit',
						M.listVisits,
						{ kid_id: k, ...listBody(query), order: query.order },
						page('visits', toVisitRow)
					)
				),
			get: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('get_visit', M.getVisit, { kid_id: k, entry_id: i }, toVisitDetail, {
						wrap: 'visit'
					})
				),
			create: (kidId: string, input: EntryBody) =>
				withId(kidId, (k) =>
					call('create_visit', M.createVisit, { ...object(input), kid_id: k }, toVisitDetail, {
						wrap: 'visit'
					})
				),
			update: (kidId: string, id: string, input: EntryBody) =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'update_visit',
						M.updateVisit,
						{ ...object(input), kid_id: k, entry_id: i },
						toVisitDetail,
						{ wrap: 'visit' }
					)
				),
			remove: (kidId: string, id: string, linked: VisitLinkedChoice) =>
				known(linked === 'delete' || linked === 'keep', () =>
					withKidEntry(kidId, id, (k, i) =>
						call('delete_visit', M.deleteVisit, { kid_id: k, entry_id: i, linked }, NONE)
					)
				),
			outcome: (kidId: string, id: string, input: EntryBody) =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'visit_outcome',
						M.recordVisitOutcome,
						{ ...object(input), kid_id: k, entry_id: i },
						toVisitDetail,
						{ wrap: 'visit' }
					)
				),
			calendar: (kidId: string, id: string, detail: VisitCalendarDetail): Promise<ExportResult> =>
				ID_PATTERN.test(kidId) && ID_PATTERN.test(id) && (detail === 'generic' || detail === 'full')
					? download(
							'visit_calendar',
							M.getVisitCalendar,
							{ kid_id: kidId, entry_id: id, detail },
							{
								timeoutMs: API_TIMEOUT_MS,
								contentType: 'text/calendar; charset=utf-8',
								disposition: VISIT_DISPOSITION_PATTERN
							}
						)
					: Promise.resolve(NOT_FOUND)
		},
		// Search answers 404 while the server's lookup is off; the terms never reach a log.
		providers: {
			state: () =>
				call('provider_state', M.getProviderState, {}, (b) => ({
					enabled: boolean(b.search_enabled)
				})),
			search: (q: ProviderQuery) =>
				call('provider_search', M.searchProviders, providerBody(q), toProviderPage)
		},
		// input is the API's own JSON body; query.medication filters to one course.
		doses: {
			list: (kidId: string, query: DoseQuery = {}) =>
				known(query.medication === undefined || ID_PATTERN.test(query.medication), () =>
					withId(kidId, (k) =>
						call(
							'list_dose',
							M.listDoses,
							{ kid_id: k, ...listBody(query), medication: query.medication },
							page('doses', toMedicationDose)
						)
					)
				),
			get: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('get_dose', M.getDose, { kid_id: k, entry_id: i }, toMedicationDose, {
						wrap: 'dose'
					})
				),
			create: (kidId: string, input: EntryBody) =>
				withId(kidId, (k) =>
					call('create_dose', M.createDose, { ...object(input), kid_id: k }, toMedicationDose, {
						wrap: 'dose'
					})
				),
			update: (kidId: string, id: string, input: EntryBody) =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'update_dose',
						M.updateDose,
						{ ...object(input), kid_id: k, entry_id: i },
						toMedicationDose,
						{ wrap: 'dose' }
					)
				),
			remove: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('delete_dose', M.deleteDose, { kid_id: k, entry_id: i }, NONE)
				)
		},
		// input is the API's own JSON body, as readMilestoneForm builds it.
		milestones: {
			list: (kidId: string) =>
				withId(kidId, (k) => call('list_milestone', M.getMilestones, { kid_id: k }, toMilestones)),
			get: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('get_milestone', M.getMilestone, { kid_id: k, entry_id: i }, toMilestoneEntry, {
						wrap: 'milestone'
					})
				),
			create: (kidId: string, input: EntryBody) =>
				withId(kidId, (k) =>
					call(
						'create_milestone',
						M.createMilestone,
						{ ...object(input), kid_id: k },
						toMilestoneEntry,
						{ wrap: 'milestone' }
					)
				),
			update: (kidId: string, id: string, input: EntryBody) =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'update_milestone',
						M.updateMilestone,
						{ ...object(input), kid_id: k, entry_id: i },
						toMilestoneEntry,
						{ wrap: 'milestone' }
					)
				),
			remove: (kidId: string, id: string) =>
				withKidEntry(kidId, id, (k, i) =>
					call('delete_milestone', M.deleteMilestone, { kid_id: k, entry_id: i }, NONE)
				)
		},
		// A write answers 409 with code push_unavailable while Web Push is off; list and removal still work.
		push: {
			state: () => call('push_state', M.getPushState, {}, toPushState),
			devices: () =>
				call('list_push_devices', M.listPushDevices, {}, (b) => list(b, 'devices', toPushDevice)),
			// The only call that carries the endpoint and keys, and only in its body.
			upsertDevice: (input: PushSubscriptionInput) =>
				call(
					'upsert_push_device',
					M.upsertPushDevice,
					{
						endpoint: input.endpoint,
						keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
						...(input.label === undefined ? {} : { label: input.label })
					},
					toPushDevice,
					{ wrap: 'device' }
				),
			renameDevice: (id: string, label: string) =>
				withId(id, (i) =>
					call('rename_push_device', M.renamePushDevice, { device_id: i, label }, toPushDevice, {
						wrap: 'device'
					})
				),
			removeDevice: (id: string) =>
				withId(id, (i) => call('delete_push_device', M.deletePushDevice, { device_id: i }, NONE)),
			optIn: (kidId: string, deviceId: string) =>
				withKidEntry(kidId, deviceId, (k, d) =>
					call('set_push_optin', M.setPushOptin, { kid_id: k, device_id: d }, NONE)
				),
			optOut: (kidId: string, deviceId: string) =>
				withKidEntry(kidId, deviceId, (k, d) =>
					call('clear_push_optin', M.clearPushOptin, { kid_id: k, device_id: d }, NONE)
				)
		},
		// A write answers 409 with code ntfy_unavailable while ntfy is off; the topic never reaches a log.
		ntfy: {
			state: () => call('ntfy_state', M.getNtfyState, {}, toNtfyState, { wrap: 'ntfy' }),
			enable: () => call('enable_ntfy', M.enableNtfy, {}, toNtfyState, { wrap: 'ntfy' }),
			regenerate: () =>
				call('regenerate_ntfy', M.regenerateNtfyTopic, {}, toNtfyState, { wrap: 'ntfy' }),
			disable: () => call('disable_ntfy', M.deleteNtfyTopic, {}, NONE),
			optIn: (kidId: string) =>
				withId(kidId, (k) => call('set_ntfy_optin', M.setNtfyOptin, { kid_id: k }, NONE)),
			optOut: (kidId: string) =>
				withId(kidId, (k) => call('clear_ntfy_optin', M.clearNtfyOptin, { kid_id: k }, NONE))
		},
		// at is an RFC 3339 instant; left out it is now.
		endTimer: <K extends TimerKind>(kind: K, kidId: string, id: string, at?: string) =>
			known((TIMER_KINDS as readonly string[]).includes(kind), () =>
				withKidEntry(kidId, id, (k, i) =>
					call(
						'end_timer',
						END_TIMER_RPCS[kind],
						{ kid_id: k, entry_id: i, ...(at === undefined ? {} : { at }) },
						(b) => PARSERS[kind](b),
						{ wrap: TRACKER_RPCS[kind].wrap }
					)
				)
			),
		switchNursingSide: (kidId: string, id: string, side: NursingSide, at?: string) =>
			withKidEntry(kidId, id, (k, i) =>
				call(
					'switch_side',
					M.switchNursingSide,
					{ kid_id: k, entry_id: i, side, ...(at === undefined ? {} : { at }) },
					toNursing,
					{ wrap: 'nursing' }
				)
			),
		timeline: (kidId: string, query: TimelineQuery = {}) =>
			withId(kidId, (k) =>
				call(
					'timeline',
					M.listTimeline,
					{
						kid_id: k,
						...listBody(query),
						types: query.types?.length ? query.types.join(',') : undefined
					},
					page('items', toTimelineItem)
				)
			),
		// from and to are YYYY-MM-DD in the kid's zone.
		summary: (kidId: string, from: string, to: string) =>
			withId(kidId, (k) =>
				call('summary', M.getSummary, { kid_id: k, from, to }, (b) => list(b, 'days', toDaySummary))
			),
		modules: (kidId: string) =>
			withId(kidId, (k) =>
				call('list_modules', M.listModules, { kid_id: k }, (b) => list(b, 'modules', toModuleState))
			),
		setModule: (kidId: string, module: ModuleId, enabled: boolean) =>
			known((MODULES as readonly string[]).includes(module), () =>
				withId(kidId, (k) => call('set_module', M.setModule, { kid_id: k, module, enabled }, NONE))
			),
		home: (kidId: string) => withId(kidId, (k) => call('home', M.getHome, { kid_id: k }, toHome)),

		// input is the API's own JSON body, as readGrowthForm builds it.
		listGrowth: (kidId: string) =>
			withId(kidId, (k) =>
				call('list_growth', M.listGrowth, { kid_id: k }, (b) => list(b, 'growth', toGrowthRow))
			),
		getGrowth: (kidId: string, id: string) =>
			withKidEntry(kidId, id, (k, i) =>
				call('get_growth', M.getGrowth, { kid_id: k, entry_id: i }, toGrowthRow, { wrap: 'growth' })
			),
		createGrowth: (kidId: string, input: EntryBody) =>
			withId(kidId, (k) =>
				call('create_growth', M.createGrowth, { ...object(input), kid_id: k }, toGrowthRow, {
					wrap: 'growth'
				})
			),
		updateGrowth: (kidId: string, id: string, input: EntryBody) =>
			withKidEntry(kidId, id, (k, i) =>
				call(
					'update_growth',
					M.updateGrowth,
					{ ...object(input), kid_id: k, entry_id: i },
					toGrowthRow,
					{ wrap: 'growth' }
				)
			),
		deleteGrowth: (kidId: string, id: string) =>
			withKidEntry(kidId, id, (k, i) =>
				call('delete_growth', M.deleteGrowth, { kid_id: k, entry_id: i }, NONE)
			),
		curves: (kidId: string, query: CurvesQuery) =>
			known((MEASURES as readonly string[]).includes(query.measure), () =>
				withId(kidId, (k) =>
					call(
						'growth_curves',
						M.getGrowthCurves,
						{
							kid_id: k,
							measure: query.measure,
							from_months: query.fromMonths,
							to_months: query.toMonths
						},
						toCurves
					)
				)
			),
		growthSources: () =>
			call('growth_sources', M.listGrowthSources, {}, (b) =>
				list(b, 'sources', toGrowthSourceInfo)
			),

		vaccineSchemas: () =>
			call('vaccine_schemas', M.listVaccineSchemas, {}, (b) =>
				list(b, 'schemas', toVaccineSchemaInfo)
			),
		vaccineCatalogue: () =>
			call('vaccine_catalogue', M.getVaccineCatalogue, {}, toVaccineCatalogue),
		vaccines: (kidId: string) =>
			withId(kidId, (k) => call('vaccines', M.getKidVaccines, { kid_id: k }, toVaccines)),
		listVaccinations: (kidId: string) =>
			withId(kidId, (k) =>
				call('list_vaccination', M.listVaccinations, { kid_id: k }, (b) =>
					list(b, 'vaccinations', toAdministration)
				)
			),
		getVaccination: (kidId: string, id: string) =>
			withKidEntry(kidId, id, (k, i) =>
				call(
					'get_vaccination',
					M.getVaccination,
					{ kid_id: k, administration_id: i },
					toAdministration,
					{ wrap: 'vaccination' }
				)
			),
		// input is the API's own JSON body, as readVaccineForm builds it.
		createVaccination: (kidId: string, input: AdministrationInput) =>
			withId(kidId, (k) =>
				call(
					'create_vaccination',
					M.createVaccination,
					{ ...object(input), kid_id: k },
					toAdministration,
					{ wrap: 'vaccination' }
				)
			),
		updateVaccination: (kidId: string, id: string, input: AdministrationInput) =>
			withKidEntry(kidId, id, (k, i) =>
				call(
					'update_vaccination',
					M.updateVaccination,
					{ ...object(input), kid_id: k, administration_id: i },
					toAdministration,
					{ wrap: 'vaccination' }
				)
			),
		deleteVaccination: (kidId: string, id: string) =>
			withKidEntry(kidId, id, (k, i) =>
				call('delete_vaccination', M.deleteVaccination, { kid_id: k, administration_id: i }, NONE)
			),
		setDismissal: (kidId: string, lines: string[], reason: string) =>
			withKidLines(kidId, lines, (k, line, more) =>
				call(
					'set_dismissal',
					M.setVaccineDismissal,
					{ kid_id: k, line, reason, lines: more },
					(b) => list(b, 'lines', string)
				)
			),
		clearDismissal: (kidId: string, lines: string[]) =>
			withKidLines(kidId, lines, (k, line, more) =>
				call('clear_dismissal', M.clearVaccineDismissal, { kid_id: k, line, lines: more }, (b) =>
					list(b, 'lines', string)
				)
			),
		// before is YYYY-MM-DD in the kid's zone; the answer is how many lines were dismissed.
		dismissBefore: (kidId: string, before: string, reason: string) =>
			withId(kidId, (k) =>
				call('dismiss_before', M.dismissVaccinesBefore, { kid_id: k, before, reason }, (b) =>
					int(b.dismissed)
				)
			),
		exportPdf: (kidId: string, input: ExportInput): Promise<ExportResult> =>
			ID_PATTERN.test(kidId)
				? download(
						'export_pdf',
						M.exportPdf,
						{ ...object(input), kid_id: kidId },
						{
							timeoutMs: EXPORT_TIMEOUT_MS,
							contentType: 'application/pdf',
							disposition: EXPORT_DISPOSITION_PATTERN
						}
					)
				: Promise.resolve(NOT_FOUND)
	};
}
