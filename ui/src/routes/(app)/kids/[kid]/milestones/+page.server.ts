import { redirect } from '@sveltejs/kit';
import { milestonesPath } from '#lib/paths.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	milestoneApiFailure,
	milestoneReachedPath,
	readMilestoneForm,
	readOpenItem
} from '#lib/server/milestone-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies, url }) => {
	const [kid, milestones, modules] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.milestones.list(params.kid),
		locals.api.modules(params.kid)
	]);
	if (!kid.ok) failPage(kid);
	if (!milestones.ok) failPage(milestones);
	setKidCookie(cookies, kid.data.id);
	return {
		kid: kid.data,
		now: Date.now(),
		key: newRequestKey(),
		milestones: milestones.data,
		open: readOpenItem(url),
		// A failed modules call shows the page as it is when the module is on.
		milestonesOff: modules.ok && modules.data.some((m) => m.module === 'milestones' && !m.enabled)
	};
};

export const actions: Actions = {
	reach: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const form = await request.formData();
		const { values, input, fields } = readMilestoneForm(
			form,
			{ kind: 'create' },
			kid.data.timeZone
		);
		const extra = { form: 'reach' as const };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.milestones.create(kid.data.id, input, requestKey(form));
		if (!r.ok) return milestoneApiFailure(values, r, extra);
		const item = input.item;
		redirect(
			303,
			typeof item === 'string'
				? milestoneReachedPath(kid.data.id, item)
				: milestonesPath(kid.data.id)
		);
	}
};
