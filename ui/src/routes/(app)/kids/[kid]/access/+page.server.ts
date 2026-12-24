import { fail } from '@sveltejs/kit';
import { KID_COOKIE, PARENT_HOME } from '#lib/server/constants.js';
import { clearKidCookie, setKidCookie } from '#lib/server/cookie.js';
import { failAction, failPage, type ApiFailure } from '#lib/server/outcome.js';
import { redirectSaved } from '#lib/server/saved.js';
import type { Role } from '#lib/types.js';
import type { Actions, PageServerLoad } from './$types';

const PARENT_NOT_FOUND = 'No active account has that username.';
const LAST_GUARDIAN = 'A child needs at least one guardian.';
const ROLE_MESSAGE = 'Choose guardian or caregiver';

const readRole = (form: FormData) => String(form.get('role') ?? '') as Role;

// Refusals the access page words itself; anything else is the shared handling.
function refused(r: ApiFailure, action: 'add' | 'role' | 'remove', username?: string) {
	if (r.code === 'parent_not_found') {
		return fail(404, { action, username, field: 'username', message: PARENT_NOT_FOUND });
	}
	if (r.code === 'last_guardian') return fail(409, { action, field: null, message: LAST_GUARDIAN });
	if (r.reason === 'invalid' && r.field === 'role') {
		return fail(400, { action, username, field: 'role', message: ROLE_MESSAGE });
	}
	return failAction(r, { action, field: null });
}

export const load: PageServerLoad = async ({ locals, params, cookies }) => {
	const [kid, grants] = await Promise.all([
		locals.api.getKid(params.kid),
		locals.api.listAccess(params.kid)
	]);
	if (!kid.ok) failPage(kid);
	if (!grants.ok) failPage(grants);
	setKidCookie(cookies, kid.data.id);
	return { kid: kid.data, grants: grants.data, me: locals.session?.parent?.id };
};

export const actions: Actions = {
	add: async ({ request, locals, params }) => {
		const form = await request.formData();
		const username = String(form.get('username') ?? '');
		const r = await locals.api.setAccess(params.kid, username, readRole(form));
		if (!r.ok) return refused(r, 'add', username);
		// The Undo of the toast needs the id; without the list the toast offers none.
		const grants = await locals.api.listAccess(params.kid);
		const name = username.trim().toLowerCase();
		const added = grants.ok ? grants.data.find((g) => g.username === name) : undefined;
		return { action: 'add' as const, said: 'Access added', parentId: added?.parentId };
	},
	role: async ({ request, locals, params }) => {
		const form = await request.formData();
		const r = await locals.api.setAccess(
			params.kid,
			String(form.get('username') ?? ''),
			readRole(form)
		);
		return r.ok ? { action: 'role' as const, said: 'Role changed' } : refused(r, 'role');
	},
	remove: async ({ request, locals, params, cookies }) => {
		const parentId = String((await request.formData()).get('parent_id') ?? '');
		const self = parentId === locals.session?.parent?.id;
		// A caregiver ends their own grant through LeaveKid; a guardian's sharing right covers their own.
		const kid = self ? await locals.api.getKid(params.kid) : null;
		const r =
			kid?.ok && kid.data.role === 'caregiver'
				? await locals.api.leaveKid(params.kid)
				: await locals.api.removeAccess(params.kid, parentId);
		if (!r.ok) return refused(r, 'remove');
		if (self) {
			if (cookies.get(KID_COOKIE) === params.kid) clearKidCookie(cookies);
			redirectSaved(request, PARENT_HOME, 'You left');
		}
		return { action: 'remove' as const, said: 'Access removed' };
	}
};
