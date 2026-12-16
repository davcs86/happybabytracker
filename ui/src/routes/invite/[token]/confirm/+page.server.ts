import { redirect, type Cookies } from '@sveltejs/kit';
import { sessionCookie } from '@hom3lab/tenant-kit-server';
import { appName } from '../../../../lib/app.js';
import { server } from '../../../../lib/server/api.js';
import { PARENT_HOME, TOKEN_PATTERN } from '../../../../lib/server/constants.js';
import { deviceLabel } from '../../../../lib/server/device-label.js';
import {
	INVITE_PENDING_COOKIE,
	INVITE_PENDING_MAX_AGE_S,
	openPending,
	pendingLabel,
	sealPending,
	type InvitePending
} from '../../../../lib/server/invite-pending.js';
import { confirmPath, INVITE_PURPOSE } from '../../../../lib/server/set-password.js';
import type { Actions, PageServerLoad } from './$types';

// The provider's answer to an invite's single sign-on step: the kit's callback sealed its claims for this page. They
// open once, here, and wait in the app's own sealed cookie while the page asks the person to confirm the link (the
// legacy confirmation step, owner 2026-12-16). Confirm calls RedeemInviteSSO, which spends the invite, links and
// admits the person and signs them in, in one transaction, so any refusal leaves the invite usable; Cancel returns to
// the invite.
const ALREADY_LINKED = 'That single sign-on account is already linked to an account';
const NO_ACCESS = 'That single sign-on account is not allowed to use this app as a parent.';
const NO_LONGER_VALID = 'This invite link is no longer valid. Ask for a new one.';
const SSO_OFF = 'Single sign-on is turned off';

const toSignIn = { href: '/login', label: 'Go to sign in' };
const backTo = (token: string) => ({ href: `/invite/${token}`, label: 'Back to the invite' });
const nowS = () => Math.floor(Date.now() / 1000);
const attributes = (token: string) => ({
	path: confirmPath(token),
	httpOnly: true,
	secure: true,
	sameSite: 'lax' as const
});
const clearPending = (cookies: Cookies, token: string) =>
	cookies.delete(INVITE_PENDING_COOKIE, attributes(token));

export const load: PageServerLoad = async (event) => {
	const { token } = event.params;
	const { oidc, env } = server();
	// The kit's callback sends a refusal back here as sso=<reason>.
	if (event.url.searchParams.has('sso') || !oidc || !env.sessionSealKey || !TOKEN_PATTERN.test(token)) {
		return { state: 'failed' as const, back: backTo(token), message: null };
	}
	const claims = oidc.claims(event, INVITE_PURPOSE);
	let pending: InvitePending | null = null;
	if (claims) {
		pending = {
			token,
			claims: {
				iss: claims.iss,
				sub: claims.sub,
				preferredUsername: claims.preferred_username,
				groups: claims.groups,
				authTime: new Date(claims.auth_time * 1000).toISOString()
			},
			exp: nowS() + INVITE_PENDING_MAX_AGE_S
		};
	} else {
		// A reload of the confirmation keeps it while its cookie lasts.
		pending = openPending(env.sessionSealKey, event.cookies.get(INVITE_PENDING_COOKIE), token, nowS());
	}
	if (!pending) return { state: 'nothing' as const };
	// The invite is checked before anything is asked: a reset link, or an invite spent or reissued meanwhile, stops.
	const peek = await event.locals.api.peekToken(token);
	if (!peek.ok || peek.data.kind !== 'invite') {
		clearPending(event.cookies, token);
		if (peek.ok || peek.reason === 'not_found') {
			return { state: 'failed' as const, back: toSignIn, message: NO_LONGER_VALID };
		}
		return { state: 'failed' as const, back: backTo(token), message: null };
	}
	if (claims) {
		event.cookies.set(INVITE_PENDING_COOKIE, sealPending(env.sessionSealKey, pending), {
			...attributes(token),
			maxAge: INVITE_PENDING_MAX_AGE_S
		});
	}
	return {
		state: 'confirm' as const,
		label: pendingLabel(pending.claims.preferredUsername),
		username: peek.data.username
	};
};

export const actions: Actions = {
	// Both spend the pending cookie, so a second post meets nothing to confirm.
	default: async (event) => {
		const { token } = event.params;
		const { env } = server();
		const choice = (await event.request.formData()).get('choice');
		const pending =
			env.sessionSealKey && TOKEN_PATTERN.test(token)
				? openPending(env.sessionSealKey, event.cookies.get(INVITE_PENDING_COOKIE), token, nowS())
				: null;
		clearPending(event.cookies, token);
		if (!pending) return { state: 'failed' as const, back: toSignIn, message: null };
		if (choice === 'cancel') redirect(303, `/invite/${token}`);
		if (choice !== 'confirm') return { state: 'failed' as const, back: backTo(token), message: null };
		const r = await event.locals.api.redeemTokenOidc(
			token,
			pending.claims,
			deviceLabel(event.request.headers.get('user-agent') ?? '')
		);
		if (r.ok) {
			sessionCookie.set(event.cookies, r.data.token, r.data.expiresAt, appName);
			redirect(303, PARENT_HOME);
		}
		const back = backTo(token);
		if (r.reason === 'not_found') return { state: 'failed' as const, back: toSignIn, message: NO_LONGER_VALID };
		if (r.code === 'already_linked') return { state: 'failed' as const, back, message: ALREADY_LINKED };
		if (r.code === 'no_access') return { state: 'failed' as const, back, message: NO_ACCESS };
		if (r.code === 'mode_refused') return { state: 'failed' as const, back, message: SSO_OFF };
		return { state: 'failed' as const, back, message: null };
	}
};
