import { fail } from '@sveltejs/kit';
import { vaccinesPath } from '#lib/paths.js';
import { cardAntigens, isOpen, vaccineCards } from '#lib/vaccines.js';
import { setKidCookie } from '#lib/server/cookie.js';
import { failPage } from '#lib/server/outcome.js';
import {
	cardLines,
	DISMISS_FIELD_MESSAGES,
	dismissApiFailure,
	readDismissForm
} from '#lib/server/vaccine-form.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Actions, PageServerLoad } from './$types';

// The open card with one of the address's lines, as it is by now; none is the 404 page.
export const load: PageServerLoad = async ({ locals, params, url, cookies }) => {
	const [kid, vaccines, catalogue] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.vaccines(params.kid),
		locals.api.vaccineCatalogue()
	]);
	if (!kid.ok) failPage(kid);
	if (!vaccines.ok) failPage(vaccines);
	if (!catalogue.ok) failPage(catalogue);
	const asked = cardLines(url.searchParams.get('line'));
	const card = vaccines.data.groups
		.flatMap((g) => vaccineCards(g.lines))
		.find((c) => isOpen(c.status) && c.lines.some((l) => asked.includes(l.id)));
	if (!card) failPage({ ok: false, status: 404, reason: 'not_found' });
	setKidCookie(cookies, kid.data.id);
	return {
		kid: { id: kid.data.id, name: kid.data.name },
		title: card.title,
		antigens: cardAntigens(card, catalogue.data),
		line: card.lines.map((l) => l.id).join(',')
	};
};

export const actions: Actions = {
	dismiss: async ({ request, locals, params }) => {
		const form = await request.formData();
		const { input, field } = readDismissForm(form);
		if (!input) return fail(422, { field, message: DISMISS_FIELD_MESSAGES[field!] });
		const r = await locals.api.setDismissal(params.kid, cardLines(form.get('line')), input.reason);
		if (!r.ok) return dismissApiFailure(r, {});
		redirectSaved(request, vaccinesPath(params.kid), 'Dismissed');
	}
};
