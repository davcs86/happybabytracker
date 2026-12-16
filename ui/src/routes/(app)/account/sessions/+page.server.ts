import { fail } from '@sveltejs/kit';
import { failAction, failPage } from '#lib/server/outcome.js';
import type { Actions, PageServerLoad } from './$types';

// The account page's Signed-in devices section as a page: where its forms post, and what shows their answer
// without JavaScript. The answer is the section's own (form.devices).
export const load: PageServerLoad = async ({ locals }) => {
	const r = await locals.api.listSessions();
	if (!r.ok) failPage(r);
	return { sessions: r.data };
};

const refused = (r: Parameters<typeof failAction>[0]) => {
	const failure = failAction(r, { field: null });
	return fail(failure.status, { devices: failure.data });
};

export const actions: Actions = {
	// One call per other session: the list is read once, and a session that is already gone is no failure.
	signoutOthers: async ({ locals }) => {
		const list = await locals.api.listSessions();
		if (!list.ok) return refused(list);
		for (const s of list.data.filter((x) => !x.current)) {
			const r = await locals.api.deleteSession(s.id);
			if (!r.ok && r.reason !== 'not_found') return refused(r);
		}
		return { devices: { done: true } };
	},
	signout: async ({ request, locals }) => {
		const id = String((await request.formData()).get('session_id') ?? '');
		const r = await locals.api.deleteSession(id);
		// Already gone (another device signed out): the reloaded list shows the truth.
		if (r.ok || r.reason === 'not_found') return { devices: { done: true } };
		return refused(r);
	}
};
