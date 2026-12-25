import { medicationPath } from '#lib/paths.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	courseApiFailure,
	courseCreateValues,
	readMedicationForm
} from '#lib/server/medication-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies }) => {
	const kid = await locals.api.getKid(params.kid);
	if (!kid.ok) failPage(kid);
	setKidCookie(cookies, kid.data.id);
	return { kid: kid.data, values: courseCreateValues() };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const { values, input, fields } = readMedicationForm(await request.formData(), {
			kind: 'create',
			zone: kid.data.timeZone
		});
		const extra = { form: 'save' as const };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.medications.create(kid.data.id, input);
		if (!r.ok) return courseApiFailure(values, r, extra);
		redirectSaved(request, medicationPath(kid.data.id), 'Course added');
	}
};
