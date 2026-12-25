import { growthMeasurePath } from '#lib/paths.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	firstMeasure,
	growthApiFailure,
	growthEditValues,
	METRIC_UNITS,
	readGrowthForm
} from '#lib/server/growth-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failAction, failPage } from '#lib/server/outcome.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

// The kid and the row, read together: no grant, an unknown row and another kid's row are the same 404 page.
async function stored(locals: App.Locals, params: { kid: string; entry: string }) {
	const [kid, entry] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.getGrowth(params.kid, params.entry)
	]);
	if (!kid.ok) failPage(kid);
	if (!entry.ok) failPage(entry);
	return { kid: kid.data, entry: entry.data };
}

export const load: PageServerLoad = async ({ locals, params, cookies, parent }) => {
	const [{ kid, entry }, { session }] = await Promise.all([stored(locals, params), parent()]);
	setKidCookie(cookies, kid.id);
	return {
		kid,
		today: todayInOrUtc(kid.timeZone),
		visitId: entry.visitId,
		values: growthEditValues(entry, session?.parent?.units ?? METRIC_UNITS)
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const { kid } = await stored(locals, params);
		const { values, input, fields } = readGrowthForm(
			await request.formData(),
			{ kind: 'edit' },
			{ today: todayInOrUtc(kid.timeZone) }
		);
		const extra = { form: 'save' as const };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.updateGrowth(kid.id, params.entry, input);
		if (!r.ok) return growthApiFailure(values, r, extra);
		redirectSaved(request, growthMeasurePath(kid.id, firstMeasure(r.data)), 'Measurement saved');
	},
	delete: async ({ request, locals, params }) => {
		const { kid, entry } = await stored(locals, params);
		const r = await locals.api.deleteGrowth(kid.id, entry.id);
		if (!r.ok) return failAction(r, { form: 'delete' as const });
		redirectSaved(request, growthMeasurePath(kid.id, firstMeasure(entry)), 'Measurement deleted');
	}
};
