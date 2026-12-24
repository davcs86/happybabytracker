import { fail } from '@sveltejs/kit';
import { DISPLAY_NAME_MAX_LEN, USERNAME_MAX_LEN, USERNAME_MIN_LEN } from '#lib/constants.js';
import { failAction, failPage, type ApiFailure } from '#lib/server/outcome.js';
import type { ParentLink } from '#lib/types.js';
import type { Actions, PageServerLoad } from './$types';

const USERNAME_MESSAGE = `Use ${USERNAME_MIN_LEN} to ${USERNAME_MAX_LEN} characters: a–z, 0–9, dot, underscore or hyphen`;
export const load: PageServerLoad = async ({ locals }) => {
	const [r, orphans] = await Promise.all([
		locals.api.listParents(),
		locals.api.kidsWithoutActiveGuardian()
	]);
	if (!r.ok) failPage(r);
	// A failed count hides the line only: the list still shows.
	return { parents: r.data, kidsWithoutGuardian: orphans.ok ? orphans.data : null };
};

// The answer names the parent by id: the page has the name. The link lives only in this response's data: never a
// cookie, a URL or a log.
const shown = (id: string, link: ParentLink) => ({ id, link });

function parentFailure(r: ApiFailure, id: string) {
	if (r.code === 'sole_guardian') return fail(409, { id, code: r.code });
	if (r.reason === 'not_found') return fail(404, { id, code: 'gone' });
	return failAction(r, { id });
}

const parentId = async (request: Request) =>
	String((await request.formData()).get('parent_id') ?? '');

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		const username = String(form.get('username') ?? '');
		const displayName = String(form.get('display_name') ?? '');
		const values = { username, displayName };
		const r = await locals.api.createParent(username, displayName);
		if (r.ok) return { created: true, ...shown(r.data.parent.id, r.data.link) };
		if (r.code === 'username_taken') {
			return fail(409, { values, field: 'username', message: 'That username is already taken' });
		}
		if (r.reason === 'invalid' && r.field === 'username') {
			return fail(400, { values, field: 'username', message: USERNAME_MESSAGE });
		}
		if (r.reason === 'invalid' && r.field === 'display_name') {
			return fail(400, {
				values,
				field: 'display_name',
				message: `Use 1 to ${DISPLAY_NAME_MAX_LEN} characters`
			});
		}
		return failAction(r, { values, field: null });
	},
	link: async ({ request, locals }) => {
		const id = await parentId(request);
		const r = await locals.api.parentLink(id);
		return r.ok ? shown(id, r.data) : parentFailure(r, id);
	},
	disable: async ({ request, locals }) => {
		const id = await parentId(request);
		const r = await locals.api.setParentDisabled(id, true);
		return r.ok ? { id, done: 'disabled' as const } : parentFailure(r, id);
	},
	enable: async ({ request, locals }) => {
		const id = await parentId(request);
		const r = await locals.api.setParentDisabled(id, false);
		return r.ok ? { id, done: 'enabled' as const } : parentFailure(r, id);
	},
	unlink: async ({ request, locals }) => {
		const id = await parentId(request);
		const r = await locals.api.unlinkParentSso(id);
		return r.ok ? { id, done: 'unlinked' as const } : parentFailure(r, id);
	}
};
