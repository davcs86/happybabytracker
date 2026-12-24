import { isHttpError, isRedirect } from '@sveltejs/kit';
import { describe, expect, it, vi } from '../vitest';
import { SAVE_FAILED } from '#lib/constants.js';
import { KID_COOKIE, NOT_FOUND_MESSAGE } from '#lib/server/constants.js';
import type { ApiFailure } from '#lib/server/outcome.js';
import { actions } from '../../../src/routes/(app)/kids/[kid]/+page.server';

// The leave action's answers to the API's refusals (legacy access.spec.ts "a caregiver leaves a kid": the stub's
// leave_unavailable, leave_rate_limited and leave_forbidden scenarios, which the real API cannot be made to give).
// The panel shows the action's message with or without JavaScript: the same server answer either way.

const KID = 'k-leo';
const caregiver = { ok: true as const, data: { id: KID, role: 'caregiver' } };

async function leave(answer: { ok: true; data: null } | ApiFailure, cookie: string | undefined = KID) {
	const api = {
		getKid: vi.fn(async () => caregiver),
		leaveKid: vi.fn(async () => answer),
		removeAccess: vi.fn()
	};
	const cookies = { get: vi.fn(() => cookie), set: vi.fn(), delete: vi.fn() };
	const event = {
		locals: { api, session: { parent: { id: 'p-ana' } } },
		params: { kid: KID },
		cookies,
		request: new Request(`http://localhost/kids/${KID}?/leave`, {
			method: 'POST',
			headers: { 'x-sveltekit-action': 'true' }
		})
	};
	try {
		return { result: await actions.leave(event as never), api, cookies };
	} catch (thrown) {
		return { thrown, api, cookies };
	}
}

describe('the leave action', () => {
	it('an unreachable API keeps the page, with its message and the session', async () => {
		const { result, thrown, api, cookies } = await leave({
			ok: false,
			status: 503,
			reason: 'unavailable'
		});
		expect(thrown).toBeUndefined();
		expect(result).toMatchObject({
			status: 503,
			data: { form: 'leave', message: SAVE_FAILED['server-error'].sentence }
		});
		expect(api.leaveKid).toHaveBeenCalledWith(KID);
		expect(cookies.delete).not.toHaveBeenCalled();
	});

	it('a rate-limited leave shows the generic failure', async () => {
		const { result, thrown } = await leave({ ok: false, status: 429, reason: 'rate_limited' } as ApiFailure);
		expect(thrown).toBeUndefined();
		expect(result).toMatchObject({
			status: 500,
			data: { form: 'leave', message: SAVE_FAILED['server-error'].sentence }
		});
	});

	it('a forbidden leave is the 404 page, as an unknown kid', async () => {
		const { thrown } = await leave({ ok: false, status: 403, reason: 'forbidden' });
		expect(isHttpError(thrown) && thrown.status).toBe(404);
		expect(isHttpError(thrown) && thrown.body.message).toBe(NOT_FOUND_MESSAGE);
	});

	it('a grant already gone goes home and forgets the kid it left', async () => {
		const { thrown, cookies } = await leave({ ok: false, status: 404, reason: 'not_found' });
		expect(isRedirect(thrown) && thrown.location).toBe('/');
		expect(cookies.get).toHaveBeenCalledWith(KID_COOKIE);
		expect(cookies.delete).toHaveBeenCalled();
	});
});
