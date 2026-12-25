import { error, redirect } from '@sveltejs/kit';
import { doseLoggedPath, loggedDose } from '#lib/paths.js';
import { ID_PATTERN, NOT_FOUND_MESSAGE } from '#lib/server/constants.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { doseApiFailure, readDoseForm } from '#lib/server/medication-form.js';
import { fieldsFailure } from '#lib/server/refused.js';
import { failPage } from '#lib/server/outcome.js';
import { newRequestKey, requestKey } from '#lib/server/request-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, cookies, url }) => {
	const medication = url.searchParams.get('medication');
	const loggedId = loggedDose(url);
	const [kid, courses, doses, modules, logged] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.medications.list(params.kid),
		locals.api.doses.list(params.kid, medication === null ? {} : { medication }),
		locals.api.modules(params.kid),
		loggedId === null ? null : locals.api.doses.get(params.kid, loggedId)
	]);
	if (!kid.ok) failPage(kid);
	if (!courses.ok) failPage(courses);
	// A malformed course id answers not found without a request.
	if (!doses.ok) failPage(doses);
	const filter = courses.data.find((c) => c.id === medication) ?? null;
	// A well-formed id that is no course of this kid is the same 404 page.
	if (medication !== null && !filter) error(404, NOT_FOUND_MESSAGE);
	setKidCookie(cookies, kid.data.id);
	return {
		kid: kid.data,
		now: Date.now(),
		key: newRequestKey(),
		courses: courses.data,
		filter,
		doses: doses.data.items,
		// Without JavaScript the redirect names the new dose; an id that is no dose of this kid says nothing.
		logged: logged?.ok ? logged.data.id : null,
		// The paused note is advisory: a failed modules call shows no note.
		medicationOff: modules.ok && modules.data.some((m) => m.module === 'medication' && !m.enabled)
	};
};

export const actions: Actions = {
	log: async ({ request, locals, params }) => {
		const form = await request.formData();
		const { values, input, fields } = readDoseForm(form, { kind: 'log' });
		const extra = { form: 'log' as const };
		if (!input) return fieldsFailure(values, fields, extra);
		const r = await locals.api.doses.create(params.kid, input, requestKey(form));
		if (!r.ok) return doseApiFailure(values, r, extra);
		const filter = form.get('filter');
		const kept = typeof filter === 'string' && ID_PATTERN.test(filter) ? filter : null;
		redirect(303, doseLoggedPath(params.kid, r.data.id, kept));
	}
};
