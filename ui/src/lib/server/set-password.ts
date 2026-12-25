import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { sessionCookie } from '@hom3lab/tenant-kit-server';
import { passwordProblems } from '@hom3lab/tenant-kit-ui';
import { appName } from '../app.js';
import { MIN_PASSWORD_LEN, SAVE_FAILED, UNREACHABLE } from '../constants.js';
import type { FinishBy, SetPasswordPage } from '../set-password.js';
import { server } from './api.js';
import { deviceLabel } from '@hom3lab/tenant-kit-server/core';
import { PARENT_HOME, TOKEN_PATTERN } from './constants.js';
import { saveFailed } from './outcome.js';

/** Which link: an invite sets a new parent's first password, a reset a forgotten one. */
export type LinkKind = 'invite' | 'reset';

type Event = RequestEvent<{ token: string }>;

const finishBy = (kind: LinkKind): FinishBy => {
	const { offer } = server();
	if (kind === 'reset') return offer.password ? 'password' : 'off';
	return offer.password ? (offer.sso ? 'both' : 'password') : 'sso';
};

/** The tenant SSO purpose an invite's single sign-on step runs under (kit v1.4, A7). */
export const INVITE_PURPOSE = 'invite';

/** Where the provider sends the person back for an invite: its confirm page, which redeems it. */
export const confirmPath = (token: string) => `/invite/${token}/confirm`;

const failure = (status: number, message: string) => fail(status, { message });

/**
 * The load of /invite/[token] and /reset/[token]. A token outside TOKEN_PATTERN is an invalid link without a call;
 * a link of the other kind shows as invalid; a lookup that cannot complete is 503.
 */
export const setPasswordLoad =
	(kind: LinkKind) =>
	async ({ params, locals }: Event): Promise<SetPasswordPage> => {
		const by = finishBy(kind);
		if (!TOKEN_PATTERN.test(params.token)) return { valid: false, finishBy: by };
		const r = await locals.api.peekToken(params.token);
		if (r.ok && r.data.kind === kind) return { valid: true, username: r.data.username, finishBy: by };
		if (r.ok || r.reason === 'not_found') return { valid: false, finishBy: by };
		error(503, UNREACHABLE);
	};

/** The password action: spends the link, sets the password and signs the parent in, in one API call. */
export async function redeemWithPassword(event: Event) {
	const form = await event.request.formData();
	const password = String(form.get('password') ?? '');
	const problems = passwordProblems(password, String(form.get('confirm') ?? ''), MIN_PASSWORD_LEN);
	if (problems.length > 0) return fail(400, { problems });
	// The session is named as a sign-in names it (owner, 2026-12-16).
	const r = await event.locals.api.redeemToken(
		event.params.token,
		password,
		event.getClientAddress(),
		deviceLabel(event.request.headers.get('user-agent') ?? '')
	);
	if (r.ok) {
		sessionCookie.set(event.cookies, r.data.token, r.data.expiresAt, appName);
		redirect(303, PARENT_HOME);
	}
	if (r.code === 'mode_refused') return failure(403, 'Password sign-in is turned off');
	switch (r.reason) {
		case 'not_found':
			return fail(404, { invalid: true });
		case 'invalid':
			return fail(400, {
				problems: [
					{ field: 'password' as const, message: `Use at least ${MIN_PASSWORD_LEN} characters` }
				]
			});
		case 'rate_limited':
			return failure(429, SAVE_FAILED['too-many-attempts'].sentence);
		default: {
			const { status, message } = saveFailed(r);
			return failure(status, message);
		}
	}
}

export const SSO_UNAVAILABLE = 'Single sign-on is not available right now, try again later';

/** The single sign-on action: the provider proves who the person is, then sends them to the confirm page. */
export async function startInviteSso(event: Event) {
	const { oidc } = server();
	if (!oidc || !TOKEN_PATTERN.test(event.params.token)) return failure(503, SSO_UNAVAILABLE);
	const location = await oidc.start(event, { tenant: INVITE_PURPOSE }, confirmPath(event.params.token));
	if (!location) return failure(503, SSO_UNAVAILABLE);
	redirect(303, location, { external: true });
}
