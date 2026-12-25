import { milestonesPath } from '#lib/paths.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	milestoneApiFailure,
	milestoneCreateValues,
	readMilestoneForm
} from '#lib/server/milestone-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

// An item the kid's lists do not show (unknown, retired, lists hidden) gives the custom form.
async function chosen(locals: App.Locals, kidId: string, url: URL) {
	const [kid, milestones] = await Promise.all([
		locals.api.getKid(kidId),
		locals.api.milestones.list(kidId)
	]);
	if (!kid.ok) failPage(kid);
	if (!milestones.ok) failPage(milestones);
	const id = url.searchParams.get('item');
	const item = milestones.data.checklists.flatMap((c) => c.items).find((i) => i.id === id) ?? null;
	return { kid: kid.data, item: item && { id: item.id, text: item.text } };
}

export const load: PageServerLoad = async ({ locals, params, url, cookies }) => {
	const { kid, item } = await chosen(locals, params.kid, url);
	setKidCookie(cookies, kid.id);
	const today = todayInOrUtc(kid.timeZone);
	return { kid, item, today, key: newRequestKey(), values: milestoneCreateValues(today, item?.id) };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const posted = await request.formData();
		const { values, input, fields } = readMilestoneForm(
			posted,
			{ kind: 'create' },
			kid.data.timeZone
		);
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.milestones.create(kid.data.id, input, key);
		if (!r.ok) return milestoneApiFailure(values, r, extra);
		// The Undo in the toast reads the new entry's id from the address.
		redirectSaved(request, `${milestonesPath(kid.data.id)}#${r.data.id}`, 'Milestone saved');
	}
};
