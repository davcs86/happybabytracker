import { redirect } from '@sveltejs/kit';
import { sessionCookie } from '@hom3lab/tenant-kit-server';
import { appName } from '../../../../lib/app.js';
import { server } from '../../../../lib/server/api.js';
import { PARENT_HOME, TOKEN_PATTERN } from '../../../../lib/server/constants.js';
import { deviceLabel } from '../../../../lib/server/device-label.js';
import { INVITE_PURPOSE } from '../../../../lib/server/set-password.js';
import type { PageServerLoad } from './$types';

// The provider's answer to an invite's single sign-on step: the kit's callback sealed its claims for this page.
// They open once, here; the API spends the invite, links and admits the person and signs them in, in one
// transaction, so any refusal leaves the invite usable.
const ALREADY_LINKED = 'That single sign-on account is already linked to an account';
const NO_ACCESS = 'That single sign-on account is not allowed to use this app as a parent.';
const NO_LONGER_VALID = 'This invite link is no longer valid. Ask for a new one.';
const SSO_OFF = 'Single sign-on is turned off';

export const load: PageServerLoad = async (event) => {
	const { token } = event.params;
	const back = { href: `/invite/${token}`, label: 'Back to the invite' };
	const { oidc } = server();
	// The kit's callback sends a refusal back here as sso=<reason>.
	if (event.url.searchParams.has('sso') || !oidc || !TOKEN_PATTERN.test(token)) {
		return { failed: true as const, back, message: null };
	}
	const claims = oidc.claims(event, INVITE_PURPOSE);
	if (!claims) return { failed: false as const };
	const r = await event.locals.api.redeemTokenOidc(
		token,
		{
			iss: claims.iss,
			sub: claims.sub,
			preferredUsername: claims.preferred_username,
			groups: claims.groups,
			authTime: new Date(claims.auth_time * 1000).toISOString()
		},
		deviceLabel(event.request.headers.get('user-agent') ?? '')
	);
	if (r.ok) {
		sessionCookie.set(event.cookies, r.data.token, r.data.expiresAt, appName);
		redirect(303, PARENT_HOME);
	}
	const toSignIn = { href: '/login', label: 'Go to sign in' };
	if (r.reason === 'not_found') return { failed: true as const, back: toSignIn, message: NO_LONGER_VALID };
	if (r.code === 'already_linked') return { failed: true as const, back, message: ALREADY_LINKED };
	if (r.code === 'no_access') return { failed: true as const, back, message: NO_ACCESS };
	if (r.code === 'mode_refused') return { failed: true as const, back, message: SSO_OFF };
	return { failed: true as const, back, message: null };
};
