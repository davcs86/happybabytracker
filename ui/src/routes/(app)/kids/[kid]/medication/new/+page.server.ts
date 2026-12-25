import { medicationPath } from '#lib/paths.js';
import { setKidCookie } from '#lib/server/cookie.js';
import {
	courseApiFailure,
	courseCreateValues,
	readMedicationForm
} from '#lib/server/medication-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies }) => {
	const kid = await locals.api.getKid(params.kid);
	if (!kid.ok) failPage(kid);
	setKidCookie(cookies, kid.data.id);
	return { kid: kid.data, key: newRequestKey(), values: courseCreateValues() };
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const posted = await request.formData();
		const { values, input, fields } = readMedicationForm(posted, {
			kind: 'create',
			zone: kid.data.timeZone
		});
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.medications.create(kid.data.id, input, key);
		if (!r.ok) return courseApiFailure(values, r, extra);
		redirectSaved(request, medicationPath(kid.data.id), 'Course added');
	}
};
