import { fail, redirect } from '@sveltejs/kit';
import { vaccinesPath } from '#lib/paths.js';
import { schemaChosen, vaccineCards } from '#lib/vaccines.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { failPage } from '#lib/server/outcome.js';
import {
	cardLines,
	DISMISS_FIELD_MESSAGES,
	dismissApiFailure,
	readDismissBeforeForm
} from '#lib/server/vaccine-form.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies }) => {
	const [kid, vaccines, schemas, catalogue] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.vaccines(params.kid),
		locals.api.vaccineSchemas(),
		locals.api.vaccineCatalogue()
	]);
	if (!kid.ok) failPage(kid);
	if (!vaccines.ok) failPage(vaccines);
	if (!schemas.ok) failPage(schemas);
	if (!catalogue.ok) failPage(catalogue);
	setKidCookie(cookies, kid.data.id);
	return {
		kid: kid.data,
		chosen: schemaChosen(kid.data.vaccineSchema, schemas.data),
		vaccines: vaccines.data,
		catalogue: catalogue.data
	};
};

// The API counts a dismissal's lines, one for each antigen; the page counts what it shows, one card for each dose.
async function dismissedCards(locals: App.Locals, kidId: string): Promise<number> {
	const r = await locals.api.vaccines(kidId);
	if (!r.ok) failPage(r);
	return r.data.groups
		.flatMap((g) => vaccineCards(g.lines))
		.filter((c) => c.status === 'dismissed').length;
}

export const actions: Actions = {
	undoDismiss: async ({ request, locals, params }) => {
		const r = await locals.api.clearDismissal(
			params.kid,
			cardLines((await request.formData()).get('line'))
		);
		if (!r.ok) return dismissApiFailure(r, { form: 'undoDismiss' as const });
		redirect(303, vaccinesPath(params.kid));
	},
	dismissBefore: async ({ request, locals, params }) => {
		const { values, input, field } = readDismissBeforeForm(await request.formData());
		const extra = { form: 'dismissBefore' as const, values };
		if (!input) return fail(422, { ...extra, field, message: DISMISS_FIELD_MESSAGES[field!] });
		const was = await dismissedCards(locals, params.kid);
		const r = await locals.api.dismissBefore(params.kid, input.before, input.reason);
		if (!r.ok) return dismissApiFailure(r, extra);
		const now = await dismissedCards(locals, params.kid);
		return { form: 'dismissBefore' as const, dismissed: Math.max(0, now - was) };
	}
};
