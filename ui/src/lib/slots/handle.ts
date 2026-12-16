import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';

const isHealth = (path: string) => path === '/healthz' || path.startsWith('/healthz/');
const isAdminArea = (path: string) => path === '/admin' || path.startsWith('/admin/');
// Pages whose URL can carry a one-time token or an authorization code.
const sameOriginReferrer = (path: string) =>
	path.startsWith('/auth/') || path.startsWith('/invite/') || path.startsWith('/reset/');

/**
 * happybabytracker's area rules and headers, after the kit has read the session (event.locals.user) and before it
 * sends an anonymous visitor to /login: a signed-in person who is not the admin gets 404 in the admin area; every
 * response but the health checks' and the build's assets is no-store; token pages send no referrer off the origin.
 */
export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	if (isHealth(path)) return resolve(event);
	if (isAdminArea(path)) {
		const user = await event.locals.user;
		if (user && !user.roles.includes('admin')) error(404, 'Not found');
	}
	const response = await resolve(event);
	if (!path.startsWith('/_app/')) response.headers.set('cache-control', 'no-store');
	if (sameOriginReferrer(path)) response.headers.set('referrer-policy', 'same-origin');
	return response;
};
