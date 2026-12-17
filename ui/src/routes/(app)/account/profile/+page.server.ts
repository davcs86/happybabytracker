import { fail } from '@sveltejs/kit';
import { DISPLAY_NAME_MAX_LEN } from '#lib/constants.js';
import { failAction } from '#lib/server/outcome.js';
import type { Units } from '#lib/types.js';
import type { Actions, PageServerLoad } from './$types';

const UNIT_KEYS = ['weight', 'length', 'volume', 'temp'] as const;
const DISPLAY_NAME_MESSAGE = `Use 1 to ${DISPLAY_NAME_MAX_LEN} characters`;
const UNIT_MESSAGE = 'Choose one of the listed units';

// The account page's Details section as a page: where its form posts, and what shows its answer without JavaScript.
export const load: PageServerLoad = ({ locals }) => ({
	parent: locals.session?.kind === 'parent' ? (locals.session.parent ?? null) : null
});

// The answer is the section's own (form.details): the account page's form also holds the kit's password answer.
export const actions: Actions = {
	profile: async ({ request, locals }) => {
		const form = await request.formData();
		const displayName = String(form.get('display_name') ?? '');
		const units = Object.fromEntries(
			UNIT_KEYS.map((k) => [k, String(form.get(k) ?? '')])
		) as unknown as Units;
		const values = { displayName, units };
		const r = await locals.api.updateProfile(displayName, units);
		if (r.ok) return { details: { saved: true } };
		if (r.reason === 'invalid' && r.field === 'display_name') {
			return fail(400, {
				details: { values, field: 'display_name', message: DISPLAY_NAME_MESSAGE }
			});
		}
		if (r.reason === 'invalid' && r.field?.startsWith('units.')) {
			return fail(400, { details: { values, field: r.field.slice(6), message: UNIT_MESSAGE } });
		}
		const failure = failAction(r, { values, field: null });
		return fail(failure.status, { details: failure.data });
	}
};
