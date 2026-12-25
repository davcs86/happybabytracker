import { create } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import { Code, ConnectError, type CallOptions } from '@connectrpc/connect';
import type { Clients, Refusal } from '@hom3lab/tenant-kit-server';
import { describe, expect, it } from '../vitest';
import { createApi, failureOf, fromLegacy, toLegacy } from '../../../src/lib/server/hbt-api';
import { CreateBottleRequestSchema } from '../../../src/lib/gen/happybabytracker/v1/trackers_pb';
import {
	GetHomeResponseSchema,
	TimelineItemSchema
} from '../../../src/lib/gen/happybabytracker/v1/timeline_pb';
import { AdminParentSchema } from '../../../src/lib/gen/happybabytracker/v1/admin_pb';
import { UpdateKidRequestSchema } from '../../../src/lib/gen/happybabytracker/v1/kids_pb';
import { HappybabytrackerService } from '../../../src/lib/gen/happybabytracker/v1/happybabytracker_pb';

// The adapter over a fake service: each method answers what the test gives it, and every call is recorded.
type Answer = (req: Record<string, unknown>) => unknown;

// What the kit's refusalOf reads from a ConnectError, for errors the tests make.
const refusal = (e: unknown): Refusal | undefined =>
	e instanceof ConnectError
		? {
				code: e.code,
				name: e.rawMessage,
				...((e as { field?: string }).field ? { field: (e as { field?: string }).field } : {}),
				...((e as { retry?: number }).retry
					? { retryAfterSeconds: (e as { retry?: number }).retry }
					: {})
			}
		: undefined;

function fake(answers: Record<string, Answer>) {
	const calls: { method: string; req: Record<string, unknown>; headers?: HeadersInit }[] = [];
	const service = new Proxy(
		{},
		{
			get:
				(_, method: string) =>
				async (req: Record<string, unknown>, { headers }: CallOptions) => {
					calls.push({ method, req, headers });
					const answer = answers[method];
					if (!answer) throw new Error(`unexpected call ${method}`);
					// The API's answer is a whole message: every implicit field set.
					const output = (
						HappybabytrackerService.method as unknown as Record<string, { output: never }>
					)[method].output;
					return create(output, answer(req) as never);
				}
		}
	);
	const clients = { service: () => service } as unknown as Clients;
	const api = createApi({ person: () => clients, service: () => clients, refusal });
	return { api, calls };
}

const refuse = (code: Code, name: string, extra: { field?: string; retry?: number } = {}) => {
	const e = new ConnectError(name, code);
	Object.assign(e, extra);
	return e;
};

const KID = {
	id: 'k1',
	name: 'Kid',
	birthDate: '2026-01-02',
	sex: 'female',
	timeZone: 'Europe/Madrid',
	growthSource: 'who',
	reminderOverdueMinutes: 30,
	tummyGoalMinutes: 20,
	role: 'guardian'
};

describe('toLegacy', () => {
	it('names fields as declared, an unset optional field null, an instant as RFC 3339 text', () => {
		const p = create(AdminParentSchema, {
			id: 'p1',
			username: 'u',
			displayName: 'U',
			createdAt: timestampFromDate(new Date('2026-01-02T03:04:05.678Z'))
		});
		expect(toLegacy(AdminParentSchema, p)).toEqual({
			id: 'p1',
			username: 'u',
			display_name: 'U',
			disabled: false,
			has_password: false,
			sso_linked: false,
			created_at: '2026-01-02T03:04:05Z',
			last_active_at: null,
			link: null
		});
	});

	it('flattens a timeline item: its entry beside its type and at', () => {
		const item = create(TimelineItemSchema, {
			type: 'sleep',
			at: '2026-01-02T03:00:00Z',
			entry: { case: 'sleep', value: { id: 's1', startedAt: '2026-01-02T03:00:00Z' } }
		});
		expect(toLegacy(TimelineItemSchema, item)).toEqual({
			type: 'sleep',
			at: '2026-01-02T03:00:00Z',
			id: 's1',
			started_at: '2026-01-02T03:00:00Z',
			ended_at: null,
			note: null
		});
	});

	it('reads a home answer: running timers null when absent, a last entry null when empty', () => {
		const home = create(GetHomeResponseSchema, {
			ageMonths: 3,
			band: '0-5',
			last: {
				diaper: {},
				sleep: {
					item: {
						type: 'sleep',
						at: '2026-01-02T03:00:00Z',
						entry: { case: 'sleep', value: { id: 's1', startedAt: '2026-01-02T03:00:00Z' } }
					}
				}
			}
		});
		const legacy = toLegacy(GetHomeResponseSchema, home);
		expect(legacy.corrected_birth_date).toBeNull();
		expect(legacy.running).toBeNull();
		expect(legacy.last).toEqual({
			diaper: null,
			sleep: {
				type: 'sleep',
				at: '2026-01-02T03:00:00Z',
				id: 's1',
				started_at: '2026-01-02T03:00:00Z',
				ended_at: null,
				note: null
			}
		});
	});
});

describe('fromLegacy', () => {
	it('puts a null in the clear list, a string list in a StringList and an int64 as a bigint', () => {
		const init = fromLegacy(CreateBottleRequestSchema, {
			kid_id: 'k1',
			contents: ['formula'],
			volume: { unit: 'ml', amount: 120 },
			sources: { unit: 'ml', amounts: { formula: 120 } },
			note: null
		});
		expect(init).toEqual({
			kidId: 'k1',
			contents: { values: ['formula'] },
			volume: { unit: 'ml', amount: 120n },
			sources: { unit: 'ml', amounts: { formula: 120n } },
			clear: ['note']
		});
	});

	it('sends an update in full: a null gestation clears it', () => {
		expect(
			fromLegacy(UpdateKidRequestSchema, { kid_id: 'k1', name: 'Kid', gestation_weeks: null })
		).toEqual({ kidId: 'k1', name: 'Kid', clear: ['gestation_weeks'] });
	});
});

describe('calls', () => {
	it('reads a kid under its field wrap', async () => {
		const { api, calls } = fake({ getKid: () => ({ kid: { ...KID, gestationWeeks: 36 } }) });
		const r = await api.getKid('k1');
		expect(r).toEqual({
			ok: true,
			data: {
				id: 'k1',
				name: 'Kid',
				birthDate: '2026-01-02',
				sex: 'female',
				gestationWeeks: 36,
				gestationDays: null,
				timeZone: 'Europe/Madrid',
				growthSource: 'who',
				vaccineSchema: null,
				reminderOverdueMinutes: 30,
				tummyGoalMinutes: 20,
				role: 'guardian'
			}
		});
		expect(calls).toMatchObject([{ method: 'getKid', req: { kidId: 'k1' } }]);
	});

	it('sends the key of a form that adds an entry, and none without one', async () => {
		const answer = () => {
			throw refuse(Code.Unavailable, 'away');
		};
		const { api, calls } = fake({
			createBottle: answer,
			createDose: answer,
			recordVisitOutcome: answer,
			createGrowth: answer
		});
		await api.tracker('bottles').create('k1', {}, 'a-key');
		await api.doses.create('k1', {}, 'a-key');
		await api.visits.outcome('k1', 'v1', {}, 'a-key');
		await api.createGrowth('k1', {});
		expect(calls.map((c) => c.headers)).toEqual([
			{ 'Idempotency-Key': 'a-key' },
			{ 'Idempotency-Key': 'a-key' },
			{ 'Idempotency-Key': 'a-key' },
			undefined
		]);
	});

	it.each(['', '../k1', 'a/b', 'x'.repeat(65)])(
		'answers 404 for the id %j without a call',
		async (id) => {
			const { api, calls } = fake({});
			expect(await api.getKid(id)).toEqual({ ok: false, status: 404, reason: 'not_found' });
			expect(await api.tracker('bottles').get('k1', id)).toEqual({
				ok: false,
				status: 404,
				reason: 'not_found'
			});
			expect(calls).toEqual([]);
		}
	);

	it('answers an unknown and an ungranted kid alike: the kit not found is the legacy not_found', async () => {
		const { api } = fake({
			getKid: () => {
				throw refuse(Code.NotFound, 'not found');
			}
		});
		expect(await api.getKid('k1')).toEqual({
			ok: false,
			status: 404,
			reason: 'not_found',
			code: 'not_found'
		});
	});

	it('refuses a body key the message lacks without a call', async () => {
		const { api, calls } = fake({});
		const r = await api.tracker('bottles').create('k1', { not_a_field: 1 });
		expect(r).toEqual({ ok: false, status: 400, reason: 'error' });
		expect(calls).toEqual([]);
	});

	it('gives an invite link for a parent who never set a password, else a reset link', async () => {
		const expiresAt = timestampFromDate(new Date('2026-01-05T00:00:00Z'));
		const { api } = fake({
			issueResetLink: (req) =>
				req.parentId === 'p1'
					? { inviteUrl: 'https://x/invite/t', resetUrl: '', expiresAt }
					: { inviteUrl: '', resetUrl: 'https://x/reset/t', expiresAt }
		});
		expect(await api.parentLink('p1')).toEqual({
			ok: true,
			data: { kind: 'invite', url: 'https://x/invite/t', expiresAt: '2026-01-05T00:00:00Z' }
		});
		expect(await api.parentLink('p2')).toEqual({
			ok: true,
			data: { kind: 'reset', url: 'https://x/reset/t', expiresAt: '2026-01-05T00:00:00Z' }
		});
	});

	it('reads a curve point without a gap as no gap', async () => {
		const { api } = fake({
			getGrowthCurves: () => ({
				source: 'who',
				measure: 'weight',
				sex: 'female',
				covered: true,
				fromMonths: 0,
				toMonths: 24,
				lines: [{ percentile: 50, points: [{ ageMonths: 0, metric: 3.2 }] }]
			})
		});
		const r = await api.curves('k1', { measure: 'weight' });
		expect(r).toMatchObject({
			ok: true,
			data: { lines: [{ points: [{ ageMonths: 0, metric: 3.2, imperial: null, gap: false }] }] }
		});
	});

	it('gives the invite link a new parent comes with', async () => {
		const { api } = fake({
			createParent: (req) => ({
				parent: {
					id: 'p9',
					username: req.username,
					displayName: req.displayName,
					createdAt: timestampFromDate(new Date('2026-01-02T00:00:00Z'))
				},
				inviteUrl: 'https://x/invite/t',
				expiresAt: timestampFromDate(new Date('2026-01-05T00:00:00Z'))
			})
		});
		const r = await api.createParent('eve', 'Eve');
		expect(r).toMatchObject({
			ok: true,
			data: {
				parent: { id: 'p9', username: 'eve', displayName: 'Eve', link: null },
				link: { kind: 'invite', url: 'https://x/invite/t', expiresAt: '2026-01-05T00:00:00Z' }
			}
		});
	});

	it('serves the PDF as the legacy attachment and refuses another type', async () => {
		const pdf = new TextEncoder().encode('%PDF-1.4');
		const { api } = fake({
			exportPdf: (req) => ({
				file: {
					content: pdf,
					contentType: req.from === '2026-01-01' ? 'application/pdf' : 'text/html',
					filename: 'happybabytracker-2026-01-01-2026-01-31.pdf'
				}
			})
		});
		const r = await api.exportPdf('k1', { from: '2026-01-01', to: '2026-01-31', modules: [] });
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.contentType).toBe('application/pdf');
		expect(r.disposition).toBe('attachment; filename="happybabytracker-2026-01-01-2026-01-31.pdf"');
		expect(new Uint8Array(await new Response(r.body).arrayBuffer())).toEqual(pdf);
		const wrong = await api.exportPdf('k1', { from: '2026-01-02', to: '2026-01-31', modules: [] });
		expect(wrong).toEqual({ ok: false, status: 200, reason: 'error' });
	});

	it('serves a visit calendar only under the legacy file name', async () => {
		const { api } = fake({
			getVisitCalendar: (req) => ({
				file: {
					content: new TextEncoder().encode('BEGIN:VCALENDAR'),
					contentType: 'text/calendar; charset=utf-8',
					filename: req.detail === 'full' ? 'visit-2026-01-02.ics' : 'other.ics'
				}
			})
		});
		const full = await api.visits.calendar('k1', 'v1', 'full');
		expect(full).toMatchObject({
			ok: true,
			disposition: 'attachment; filename="visit-2026-01-02.ics"'
		});
		expect(await api.visits.calendar('k1', 'v1', 'generic')).toEqual({
			ok: false,
			status: 200,
			reason: 'error'
		});
	});
});

describe('failureOf', () => {
	it.each([
		[
			{ code: Code.NotFound, name: 'not found' },
			{ status: 404, reason: 'not_found', code: 'not_found' }
		],
		[
			{ code: Code.NotFound, name: 'parent_not_found' },
			{ status: 404, reason: 'not_found', code: 'parent_not_found' }
		],
		[
			{ code: Code.InvalidArgument, name: 'invalid', field: 'at' },
			{ status: 422, reason: 'invalid', code: 'invalid', field: 'at' }
		],
		[
			{ code: Code.AlreadyExists, name: 'username_taken' },
			{ status: 409, reason: 'conflict', code: 'username_taken' }
		],
		[
			{ code: Code.FailedPrecondition, name: 'last_guardian' },
			{ status: 409, reason: 'conflict', code: 'last_guardian' }
		],
		[
			{ code: Code.ResourceExhausted, name: 'limit' },
			{ status: 409, reason: 'conflict', code: 'limit' }
		],
		[
			{ code: Code.ResourceExhausted, name: 'rate_limited', retryAfterSeconds: 60 },
			{ status: 429, reason: 'rate_limited', code: 'rate_limited' }
		],
		[
			{ code: Code.PermissionDenied, name: 'permission denied' },
			{ status: 403, reason: 'forbidden' }
		],
		[
			{ code: Code.Unauthenticated, name: 'authentication required' },
			{ status: 401, reason: 'unauthorized', code: 'no_session' }
		],
		[
			{ code: Code.Unavailable, name: 'push_unavailable' },
			{ status: 503, reason: 'unavailable', code: 'push_unavailable' }
		],
		[
			{ code: Code.Unimplemented, name: 'unimplemented' },
			{ status: 404, reason: 'not_found' }
		],
		[
			{ code: Code.DeadlineExceeded, name: 'deadline' },
			{ status: 0, reason: 'unavailable', code: 'no_answer' }
		],
		[
			{ code: Code.Internal, name: 'internal error' },
			{ status: 500, reason: 'error' }
		]
	])('reads %j as today did', (r, want) => {
		expect(failureOf(r as Refusal)).toEqual({ ok: false, ...want });
	});

	it('reads a call that never got an answer as unavailable', () => {
		expect(failureOf(undefined)).toEqual({ ok: false, status: 0, reason: 'unavailable' });
	});
});
