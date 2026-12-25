import { fail } from '@sveltejs/kit';
import {
	ALREADY_ENDED,
	ALREADY_STARTED,
	HOME_LATEST_MAX,
	NURSING_SIDES,
	SAVE_FAILED,
	TRACKER_LABEL
} from '#lib/constants.js';
import { endedMessage } from '#lib/logged.js';
import { checklistTitle, openChecklist } from '#lib/milestones.js';
import { dueOrder } from '#lib/due.js';
import { quickLog } from '#lib/quick-log.js';
import { todayRows } from '#lib/today.js';
import { KID_COOKIE, PARENT_HOME } from '#lib/server/constants.js';
import { clearKidCookie, setKidCookie } from '#lib/server/cookie.js';
import { failAction, failPage, type ApiFailure } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { TimerKind } from '#lib/types.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies, parent }) => {
	const [kid, home, latest, milestones, { session }] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.home(params.kid),
		locals.api.timeline(params.kid, { limit: HOME_LATEST_MAX }),
		locals.api.milestones.list(params.kid),
		parent()
	]);
	if (!kid.ok) failPage(kid);
	if (!home.ok) failPage(home);
	setKidCookie(cookies, kid.data.id);
	const enabled = new Set(home.data.modules.filter((m) => m.enabled).map((m) => m.module));
	// A failed call leaves the tile its plain line rather than failing the page.
	const list = milestones.ok ? openChecklist(milestones.data.checklists) : null;
	return {
		kid: kid.data,
		now: Date.now(),
		key: newRequestKey(),
		running: home.data.running,
		quickLog: quickLog(home.data.band, home.data.modules, home.data.running, home.data.last),
		milestoneList: list && checklistTitle(list.ageMonths),
		due: dueOrder(home.data.due, new Date()),
		today: todayRows(
			home.data.today,
			enabled,
			session?.parent?.units.volume ?? 'ml',
			home.data.last,
			kid.data.tummyGoalMinutes
		),
		// A failed Latest call leaves the list empty rather than failing the page.
		latest: latest.ok ? latest.data.items : [],
		units: {
			weight: session?.parent?.units.weight ?? 'kg',
			volume: session?.parent?.units.volume ?? 'ml',
			temp: session?.parent?.units.temp ?? 'c'
		}
	};
};

// A timer another device already ended or started is the state the reloaded page shows.
const settled = (r: ApiFailure, code: string) => r.reason === 'conflict' && r.code === code;

const formId = async (request: Request) => String((await request.formData()).get('id') ?? '');

function startTimer(kind: 'sleep' | 'tummy', form: 'startSleep' | 'startTummy') {
	return async ({
		request,
		locals,
		params
	}: {
		request: Request;
		locals: App.Locals;
		params: { kid: string };
	}) => {
		const key = requestKey(await request.formData());
		const r = await locals.api.tracker(kind).create(params.kid, {}, key);
		if (r.ok) return { form, said: `${TRACKER_LABEL[kind]} started` };
		if (settled(r, 'already_running')) return { form, said: ALREADY_STARTED };
		return failAction(r, { form });
	};
}

function endTimer(kind: TimerKind, form: 'endSleep' | 'endNursing' | 'endTummy') {
	return async ({
		request,
		locals,
		params
	}: {
		request: Request;
		locals: App.Locals;
		params: { kid: string };
	}) => {
		const r = await locals.api.endTimer(kind, params.kid, await formId(request));
		if (r.ok) return { form, said: endedMessage(kind, r.data) };
		if (settled(r, 'not_running')) return { form, said: ALREADY_ENDED };
		// 422 on at: the timer ran over 24 hours, so the end time needs a person.
		if (r.reason === 'invalid' && r.field === 'at') return fail(422, { form, overrun: true });
		return failAction(r, { form });
	};
}

export const actions: Actions = {
	startSleep: startTimer('sleep', 'startSleep'),
	startTummy: startTimer('tummy', 'startTummy'),
	endSleep: endTimer('sleep', 'endSleep'),
	endTummy: endTimer('tummy', 'endTummy'),
	endNursing: endTimer('nursing', 'endNursing'),
	switchSide: async ({ request, locals, params }) => {
		const data = await request.formData();
		const side = String(data.get('side') ?? '');
		const form = 'switchSide' as const;
		if (!(NURSING_SIDES as readonly string[]).includes(side)) {
			return fail(400, { form, message: SAVE_FAILED['server-error'].sentence });
		}
		const r = await locals.api.switchNursingSide(
			params.kid,
			String(data.get('id') ?? ''),
			side as (typeof NURSING_SIDES)[number]
		);
		if (r.ok || settled(r, 'not_running')) return { form };
		return failAction(r, { form });
	},
	// The parent is always the signed-in principal; posted fields are never read.
	leave: async ({ request, locals, params, cookies }) => {
		const me = locals.session?.parent?.id;
		if (!me) failPage({ ok: false, status: 401, reason: 'unauthorized', code: 'no_session' });
		// A caregiver ends their own grant through LeaveKid; a guardian's sharing right covers their own.
		const kid = await locals.api.getKid(params.kid);
		const r =
			kid.ok && kid.data.role === 'guardian'
				? await locals.api.removeAccess(params.kid, me)
				: await locals.api.leaveKid(params.kid);
		// not_found: already left, or the grant was revoked meanwhile.
		if (r.ok || r.reason === 'not_found') {
			if (cookies.get(KID_COOKIE) === params.kid) clearKidCookie(cookies);
			redirectSaved(request, PARENT_HOME, 'You left');
		}
		return failAction(r, { form: 'leave' as const });
	}
};
