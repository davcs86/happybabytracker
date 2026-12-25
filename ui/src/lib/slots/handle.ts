import { error, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { Code } from '@connectrpc/connect';
import { refusalOf, toHttpError } from '@hom3lab/tenant-kit-server';
import { UNREACHABLE } from '../constants.js';
import { server } from '../server/api.js';
import { ADMIN_HOME } from '../server/constants.js';
import { passSaved } from '../server/cookie.js';
import { createApi } from '../server/hbt-api.js';

// The kit's 504 is an answer that was lost, by the time limit or by a connection that broke once it was made: the API
// may have done what was asked.
const refusal = (err: unknown) =>
	toHttpError(err).status === 504 ? { code: Code.DeadlineExceeded, name: '' } : refusalOf(err);

const isHealth = (path: string) => path === '/healthz' || path.startsWith('/healthz/');
const isAdminArea = (path: string) => path === '/admin' || path.startsWith('/admin/');
// Pages whose URL can carry a one-time token or an authorization code.
const sameOriginReferrer = (path: string) =>
	path.startsWith('/auth/') || path.startsWith('/invite/') || path.startsWith('/reset/');
// Reachable without a session (hooks.server.ts): these never read the profile, so a down API changes nothing there.
const isPublic = (path: string) =>
	['/login', '/logout', '/theme'].includes(path) || sameOriginReferrer(path);

// The admin's own pages: the parents' list, their account, '/' (owner 2026-12-17: the kit's generated e2e specs sign
// the run's admin in to '/') and who is signed in, which the kit asks before a save goes on.
const adminMay = (path: string) =>
	isAdminArea(path) ||
	path === '/' ||
	path === '/account' ||
	path === '/account/sessions' ||
	path === '/api/session' ||
	path.startsWith('/account/tokens');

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
		refusal
	});
	event.locals.session = null;
	if (isHealth(path)) return resolve(event);
	if (isAdminArea(path)) {
		const user = await event.locals.user;
		if (user && !user.roles.includes('admin')) error(404, 'Not found');
	}
	if (!isPublic(path)) {
		const user = await event.locals.user;
		// The admin never sees a parent's page (legacy hooks.server.ts:65-68): a sign-in's next (the kit's /login)
		// to one lands them on the parents list.
		if (user?.roles.includes('admin') && !adminMay(path)) redirect(303, ADMIN_HOME);
		if (user?.roles.includes('parent')) {
			const r = await event.locals.api.profile();
			// Keeps the cookie: an unreachable API is not a signed-out user.
			if (!r.ok && r.reason !== 'unauthorized') error(503, UNREACHABLE);
			if (r.ok) event.locals.session = { kind: 'parent', parent: r.data };
		} else if (user?.roles.includes('admin')) {
			event.locals.session = { kind: 'admin', admin: { username: user.username, ssoLinked: false } };
		}
	}
	const response = await resolve(event);
	passSaved(event, response);
	if (!path.startsWith('/_app/')) response.headers.set('cache-control', 'no-store');
	if (sameOriginReferrer(path)) response.headers.set('referrer-policy', 'same-origin');
	return response;
};
