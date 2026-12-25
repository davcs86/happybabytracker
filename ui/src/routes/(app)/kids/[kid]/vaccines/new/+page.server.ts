import { vaccinesPath } from '#lib/paths.js';
import { todayInOrUtc } from '#lib/time-zone.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import {
	readVaccineForm,
	recordForm,
	vaccineApiFailure,
	vaccineCreateValues
} from '#lib/server/vaccine-form.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url, cookies }) => {
	const [kid, vaccines, catalogue] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.vaccines(params.kid),
		locals.api.vaccineCatalogue()
	]);
	if (!kid.ok) failPage(kid);
	if (!vaccines.ok) failPage(vaccines);
	if (!catalogue.ok) failPage(catalogue);
	setKidCookie(cookies, kid.data.id);
	const today = todayInOrUtc(kid.data.timeZone);
	const { ticked, openLines, ...record } = recordForm(
		vaccines.data,
		catalogue.data,
		url.searchParams.get('visit')
	);
	return {
		kid: kid.data,
		today,
		key: newRequestKey(),
		catalogue: catalogue.data,
		...record,
		values: { ...vaccineCreateValues(today), shots: ticked, open_lines: openLines }
	};
};

export const actions: Actions = {
	save: async ({ request, locals, params }) => {
		const kid = await locals.api.getKid(params.kid);
		if (!kid.ok) failPage(kid);
		const posted = await request.formData();
		const { values, input, fields } = readVaccineForm(posted, {
			kind: 'create'
		});
		const key = requestKey(posted);
		const extra = { form: 'save' as const, key };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.createVaccination(kid.data.id, input, key);
		if (!r.ok) return vaccineApiFailure(values, r, extra);
		redirectSaved(request, vaccinesPath(kid.data.id), 'Vaccination recorded');
	}
};
