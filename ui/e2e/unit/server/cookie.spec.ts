import type { Cookies } from '@sveltejs/kit';
import { describe, expect, it, vi } from '../vitest';
import {
	clearKidCookie,
	clearPushDeviceCookie,
	setKidCookie,
	setPushDeviceCookie
} from '../../../src/lib/server/cookie';

// The app's own cookies (legacy cookie.test.ts): the session, theme and OIDC cookies are the kit's now.

function fakeCookies() {
	return { set: vi.fn(), delete: vi.fn() } as unknown as Cookies & {
		set: ReturnType<typeof vi.fn>;
		delete: ReturnType<typeof vi.fn>;
	};
}

const hardened = { path: '/', httpOnly: true, secure: true, sameSite: 'strict' };

describe('push device cookie', () => {
	const scoped = { ...hardened, path: '/account/notifications' };

	it('is set as hbt_push_device with the device id only, scoped to the notifications page', () => {
		const cookies = fakeCookies();
		setPushDeviceCookie(cookies, 'd-1');
		expect(cookies.set).toHaveBeenCalledWith('hbt_push_device', 'd-1', {
			...scoped,
			maxAge: 365 * 24 * 60 * 60
		});
	});

	it('is cleared with the same path and attributes', () => {
		const cookies = fakeCookies();
		clearPushDeviceCookie(cookies);
		expect(cookies.delete).toHaveBeenCalledWith('hbt_push_device', scoped);
	});
});

describe('kid cookie', () => {
	it('is set as hbt_kid with the kid id only, hardened, for 30 days', () => {
		const cookies = fakeCookies();
		setKidCookie(cookies, 'k-1');
		expect(cookies.set).toHaveBeenCalledWith('hbt_kid', 'k-1', {
			...hardened,
			maxAge: 30 * 24 * 60 * 60
		});
	});

	it('is cleared with the same path and attributes', () => {
		const cookies = fakeCookies();
		clearKidCookie(cookies);
		expect(cookies.delete).toHaveBeenCalledWith('hbt_kid', hardened);
	});
});
