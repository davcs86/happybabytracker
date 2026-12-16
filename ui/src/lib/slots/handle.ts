import { error, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { refusalOf } from '@hom3lab/tenant-kit-server';
import { server } from '../server/api.js';
import {
	ADMIN_HOME,
	NEXT_COOKIE,
	NEXT_COOKIE_MAX_AGE_S,
	UNAVAILABLE_MESSAGE
} from '../server/constants.js';
import { createApi } from '../server/hbt-api.js';
import { landing } from '../server/landing.js';
import { safeNext } from '../server/next.js';

const isHealth = (path: string) => path === '/healthz' || path.startsWith('/healthz/');
const isAdminArea = (path: string) => path === '/admin' || path.startsWith('/admin/');
// Pages whose URL can carry a one-time token or an authorization code.
const sameOriginReferrer = (path: string) =>
	path.startsWith('/auth/') || path.startsWith('/invite/') || path.startsWith('/reset/');
// Reachable without a session (hooks.server.ts): these never read the profile, so a down API changes nothing there.
const isPublic = (path: string) =>
	['/login', '/logout', '/theme'].includes(path) || sameOriginReferrer(path);

// The admin's own pages: the parents' list, their account and its sessions; '/' stays theirs too until kit v1.4.2
// lets the e2e harness sign its person in as a parent (the kit's specs land the admin on '/').
const adminMay = (path: string) =>
	isAdminArea(path) ||
	path === '/' ||
	path === '/account' ||
	path === '/account/sessions' ||
	path.startsWith('/account/tokens');

const NEXT_ATTRIBUTES = { path: '/', httpOnly: true, secure: true, sameSite: 'lax' } as const;

/**
 * happybabytracker's area rules and headers, after the kit has read the session (event.locals.user) and before it
 * sends an anonymous visitor to /login: a signed-in person who is not the admin gets 404 in the admin area; every
 * response but the health checks' and the build's assets is no-store; token pages send no referrer off the origin.
 * It also gives each request the app's API (locals.api) and a parent's profile (locals.session).
 */
export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	const { api } = server();
	event.locals.api = createApi({
		person: () => api.forRequest(event),
		service: () => api.forService(event),
		refusal: refusalOf
	});
	event.locals.session = null;
	if (isHealth(path)) return resolve(event);
	if (isAdminArea(path)) {
		const user = await event.locals.user;
		if (user && !user.roles.includes('admin')) error(404, 'Not found');
	}
	if (!isPublic(path)) {
		const user = await event.locals.user;
		// The kit sends a signed-out visitor to /login without the page asked for: it is kept here, and the
		// landing after sign-in ('/') goes on to it, so a reminder's deep link still opens its page.
		if (user === null && event.request.method === 'GET' && path !== '/') {
			const next = safeNext(path + event.url.search);
			if (next) event.cookies.set(NEXT_COOKIE, next, { ...NEXT_ATTRIBUTES, maxAge: NEXT_COOKIE_MAX_AGE_S });
		}
		const kept = event.cookies.get(NEXT_COOKIE);
		if (user && path === '/' && event.request.method === 'GET' && kept !== undefined) {
			event.cookies.delete(NEXT_COOKIE, NEXT_ATTRIBUTES);
			const to = landing(user.roles.includes('admin') ? 'admin' : 'parent', kept);
			if (to !== '/') redirect(303, to);
		}
		// The admin never sees a parent's page (legacy hooks.server.ts:65-68).
		if (user?.roles.includes('admin') && !adminMay(path)) redirect(303, ADMIN_HOME);
		if (user?.roles.includes('parent')) {
			const r = await event.locals.api.profile();
			// Keeps the cookie: an unreachable API is not a signed-out user.
			if (!r.ok && r.reason !== 'unauthorized') error(503, UNAVAILABLE_MESSAGE);
			if (r.ok) event.locals.session = { kind: 'parent', parent: r.data };
		} else if (user?.roles.includes('admin')) {
			event.locals.session = { kind: 'admin', admin: { username: user.username, ssoLinked: false } };
		}
	}
	const response = await resolve(event);
	if (!path.startsWith('/_app/')) response.headers.set('cache-control', 'no-store');
	if (sameOriginReferrer(path)) response.headers.set('referrer-policy', 'same-origin');
	return response;
};
