import { visitPath } from '#lib/paths.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import type { ModuleId } from '#lib/types.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { METRIC_UNITS } from '#lib/server/growth-form.js';
import { failPage } from '#lib/server/outcome.js';
import {
	outcomeApiFailure,
	outcomeBlanks,
	outcomeCreateValues,
	outcomeCurrent,
	outcomeFieldsFailure,
	outcomeStale,
	readOutcomeForm,
	type OutcomeSections
} from '#lib/server/outcome-form.js';
import { VISIT_REFUSALS } from '#lib/server/visit-form.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

// The kid, the visit and the kid's modules, read together: a visit of another kid is the same 404 page.
async function stored(locals: App.Locals, params: { kid: string; visit: string }) {
	const [kid, visit, modules] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.visits.get(params.kid, params.visit),
		locals.api.modules(params.kid)
	]);
	if (!kid.ok) failPage(kid);
	if (!visit.ok) failPage(visit);
	if (!modules.ok) failPage(modules);
	const on = (m: ModuleId) => modules.data.some((s) => s.module === m && s.enabled);
	const sections: OutcomeSections = {
		growth: on('growth'),
		vaccinations: on('vaccination'),
		medications: on('medication')
	};
	return { kid: kid.data, visit: visit.data, sections };
}

export const load: PageServerLoad = async ({ locals, params, cookies, parent }) => {
	const [{ kid, visit, sections }, { session }] = await Promise.all([
		stored(locals, params),
		parent()
	]);
	setKidCookie(cookies, kid.id);
	const catalogue = sections.vaccinations ? await locals.api.vaccineCatalogue() : null;
	if (catalogue && !catalogue.ok) failPage(catalogue);
	const blanks = outcomeBlanks(visit, kid.timeZone, session?.parent?.units ?? METRIC_UNITS);
	return {
		kid,
		visit,
		sections,
		catalogue: catalogue?.data ?? null,
		now: Date.now(),
		today: todayInOrUtc(kid.timeZone),
		blanks,
		values: outcomeCreateValues(blanks, visit),
		current: outcomeCurrent(visit),
		notPast: visit.status === 'past' ? null : VISIT_REFUSALS.not_past,
		key: newRequestKey()
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const { kid, visit, sections } = await stored(locals, params);
		const posted = await request.formData();
		const { values, input, field, fields } = readOutcomeForm(posted, {
			zone: kid.timeZone,
			sections
		});
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		const current = outcomeCurrent(visit);
		if (!input) {
			if (field === 'revision') return outcomeStale(values, current, extra);
			return outcomeFieldsFailure(values, fields, extra);
		}
		const r = await locals.api.visits.outcome(kid.id, visit.id, input, key);
		if (!r.ok) return outcomeApiFailure(values, r, current, extra);
		redirectSaved(request, visitPath(kid.id, visit.id), 'Visit recorded');
	}
};
