import type { Cookies } from '@sveltejs/kit';
import {
	KID_COOKIE,
	KID_COOKIE_MAX_AGE_S,
	PUSH_DEVICE_COOKIE,
	PUSH_DEVICE_COOKIE_MAX_AGE_S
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
