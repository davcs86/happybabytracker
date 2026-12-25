import { growthMeasurePath } from '#lib/paths.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	firstMeasure,
	growthApiFailure,
	growthCreateValues,
	METRIC_UNITS,
	readGrowthForm
} from '#lib/server/growth-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies, parent }) => {
	const [kid, { session }] = await Promise.all([locals.api.getKid(params.kid), parent()]);
	if (!kid.ok) failPage(kid);
	setKidCookie(cookies, kid.data.id);
	const today = todayInOrUtc(kid.data.timeZone);
	return {
		kid: kid.data,
		today,
		key: newRequestKey(),
		values: growthCreateValues(today, session?.parent?.units ?? METRIC_UNITS)
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const posted = await request.formData();
		const { values, input, fields } = readGrowthForm(
			posted,
			{ kind: 'create' },
			{ today: todayInOrUtc(kid.data.timeZone) }
		);
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.createGrowth(kid.data.id, input, key);
		if (!r.ok) return growthApiFailure(values, r, extra);
		redirectSaved(
			request,
			growthMeasurePath(kid.data.id, firstMeasure(r.data)),
			'Measurement added'
		);
	}
};
