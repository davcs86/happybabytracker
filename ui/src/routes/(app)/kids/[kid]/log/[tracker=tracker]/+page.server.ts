import {
	createValues,
	entryInstant,
	formUnits,
	isAdvanced,
	localDate,
	trackerOf
} from '#lib/entry-edit.js';
import { timelineDayPath } from '#lib/paths.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { entryApiFailure } from '#lib/server/entry-failure.js';
import { readEntryForm } from '#lib/server/entry-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies, parent, url }) => {
	const [kid, { session }] = await Promise.all([locals.api.getKid(params.kid), parent()]);
	if (!kid.ok) failPage(kid);
	setKidCookie(cookies, kid.data.id);
	const kind = trackerOf(params.tracker);
	return {
		kid: kid.data,
		kind,
		key: newRequestKey(),
		values: {
			...createValues(kind, new Date().toISOString(), kid.data.timeZone, formUnits(session)),
			...(isAdvanced(kind, url.searchParams.get('advanced')) ? { advanced: '1' } : {})
		}
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const kind = trackerOf(params.tracker);
		const posted = await request.formData();
		const { values, input, fields } = readEntryForm(kind, posted, kid.data.timeZone, {
			kind: 'create'
		});
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.tracker(kind).create(params.kid, input, key);
		if (!r.ok) return entryApiFailure(kind, values, r, extra);
		const date = localDate(entryInstant(kind, r.data), kid.data.timeZone);
		redirectSaved(request, timelineDayPath(kid.data.id, date), 'Entry added');
	}
};
