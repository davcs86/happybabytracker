import { fail } from '@sveltejs/kit';
import { vaccinesPath } from '#lib/paths.js';
import { cardsDismissed, schemaChosen } from '#lib/vaccines.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { failPage } from '#lib/server/outcome.js';
import {
	cardLines,
	DISMISS_FIELD_MESSAGES,
	dismissApiFailure,
	readDismissBeforeForm
} from '#lib/server/vaccine-form.js';
import { redirectSaved } from '#lib/server/saved.js';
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
		now: Date.now(),
		chosen: schemaChosen(kid.data.vaccineSchema, schemas.data),
		vaccines: vaccines.data,
		catalogue: catalogue.data
	};
};

async function readVaccines(locals: App.Locals, kidId: string) {
	const r = await locals.api.vaccines(kidId);
	if (!r.ok) failPage(r);
	return r.data;
}

export const actions: Actions = {
	undoDismiss: async ({ request, locals, params }) => {
		const r = await locals.api.clearDismissal(
			params.kid,
			cardLines((await request.formData()).get('line'))
		);
		if (!r.ok) return dismissApiFailure(r, { form: 'undoDismiss' as const });
		redirectSaved(request, vaccinesPath(params.kid), 'Dismissal undone');
	},
	dismissBefore: async ({ request, locals, params }) => {
		const was = await readVaccines(locals, params.kid);
		const { values, input, field } = readDismissBeforeForm(await request.formData(), was.today);
		const extra = { form: 'dismissBefore' as const, values };
		if (!input) return fail(422, { ...extra, field, message: DISMISS_FIELD_MESSAGES[field!] });
		const r = await locals.api.dismissBefore(params.kid, input.before, input.reason);
		if (!r.ok) return dismissApiFailure(r, extra);
		const now = await readVaccines(locals, params.kid);
		const n = cardsDismissed(was.groups, now.groups);
		const said = `Dismissed ${n} ${n === 1 ? 'vaccine' : 'vaccines'}`;
		return { form: 'dismissBefore' as const, said };
	}
};
