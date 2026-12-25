import type { Cookies, RequestEvent } from '@sveltejs/kit';
import {
	KID_COOKIE,
	KID_COOKIE_MAX_AGE_S,
	PUSH_DEVICE_COOKIE,
	PUSH_DEVICE_COOKIE_MAX_AGE_S,
	SAVED_COOKIE,
	SAVED_COOKIE_MAX_AGE_S
} from './constants';
import { notificationsPath } from '../paths';

const ATTRIBUTES = { path: '/', httpOnly: true, secure: true, sameSite: 'strict' } as const;

// Holds a kid id only: it preselects the last visited kid on /.
export function setKidCookie(cookies: Cookies, kidId: string): void {
	cookies.set(KID_COOKIE, kidId, { ...ATTRIBUTES, maxAge: KID_COOKIE_MAX_AGE_S });
}

export function clearKidCookie(cookies: Cookies): void {
	cookies.delete(KID_COOKIE, { ...ATTRIBUTES });
}

// Holds a push device id only, and only the notifications page and its subscribe route read it.
const PUSH_DEVICE_ATTRIBUTES = { ...ATTRIBUTES, path: notificationsPath } as const;

export function setPushDeviceCookie(cookies: Cookies, deviceId: string): void {
	cookies.set(PUSH_DEVICE_COOKIE, deviceId, {
		...PUSH_DEVICE_ATTRIBUTES,
		maxAge: PUSH_DEVICE_COOKIE_MAX_AGE_S
	});
}

export function clearPushDeviceCookie(cookies: Cookies): void {
	cookies.delete(PUSH_DEVICE_COOKIE, { ...PUSH_DEVICE_ATTRIBUTES });
}

export const justSaved = (cookies: Cookies) => cookies.get(SAVED_COOKIE) !== undefined;

/** The answer to a save leads to an address that names it; the page that follows says it, and none after that one. */
export function passSaved({ request, cookies, url }: RequestEvent, response: Response): void {
	const to = response.headers.get('location');
	const saved = request.method === 'POST' && !!to && new URL(to, url).searchParams.has('saved');
	const isPage = !!response.headers.get('content-type')?.startsWith('text/html');
	if (!saved && !(isPage && justSaved(cookies))) return;
	const maxAge = saved ? SAVED_COOKIE_MAX_AGE_S : 0;
	// After the answer is made, only its headers still take a cookie.
	response.headers.append(
		'set-cookie',
		cookies.serialize(SAVED_COOKIE, saved ? '1' : '', { ...ATTRIBUTES, maxAge })
	);
}
