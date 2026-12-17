import { createDecipheriv, hkdfSync } from 'node:crypto';
import { describe, expect, it } from '../vitest';
import {
	LABEL_FALLBACK,
	openPending,
	pendingLabel,
	sealPending,
	type InvitePending
} from '../../../src/lib/server/invite-pending';

// The invite's pending confirmation (legacy ui/src/lib/server/oidc/seal.test.ts, for the step it sealed).

const KEY = 'k'.repeat(32);
const NOW = 1_800_000_000;
const TOKEN = 't'.repeat(43);
const pending: InvitePending = {
	token: TOKEN,
	claims: {
		iss: 'https://sso.example.test',
		sub: 'sub-1',
		preferredUsername: 'bo.sso',
		groups: ['happybabytracker-parent'],
		authTime: '2027-01-15T08:00:00.000Z'
	},
	exp: NOW + 300
};

describe('sealPending and openPending', () => {
	it('round-trips for the same invite before it expires', () => {
		expect(openPending(KEY, sealPending(KEY, pending), TOKEN, NOW)).toEqual(pending);
	});

	it('refuses another invite, an expired value, another key and a changed byte', () => {
		const sealed = sealPending(KEY, pending);
		expect(openPending(KEY, sealed, 'u'.repeat(43), NOW)).toBeNull();
		expect(openPending(KEY, sealed, TOKEN, NOW + 300)).toBeNull();
		expect(openPending('x'.repeat(32), sealed, TOKEN, NOW)).toBeNull();
		const raw = Buffer.from(sealed, 'base64url');
		raw[20] ^= 1;
		expect(openPending(KEY, raw.toString('base64url'), TOKEN, NOW)).toBeNull();
		expect(openPending(KEY, undefined, TOKEN, NOW)).toBeNull();
		expect(openPending(KEY, 'not base64url!', TOKEN, NOW)).toBeNull();
	});

	it('is not readable without the key, and a fresh IV makes each value different', () => {
		const a = sealPending(KEY, pending);
		expect(a).not.toBe(sealPending(KEY, pending));
		expect(Buffer.from(a, 'base64url').toString('latin1')).not.toContain('bo.sso');
		// The key is derived for this use: a key derived for another one does not open it.
		const raw = Buffer.from(a, 'base64url');
		const other = Buffer.from(hkdfSync('sha256', KEY, '', 'hbt_oidc v1', 32));
		const d = createDecipheriv('aes-256-gcm', other, raw.subarray(0, 12));
		d.setAuthTag(raw.subarray(raw.length - 16));
		d.update(raw.subarray(12, raw.length - 16));
		expect(() => d.final()).toThrow();
	});

	it('refuses a sealed value of the wrong shape', () => {
		const odd = { ...pending, claims: { ...pending.claims, groups: [1] } } as unknown as InvitePending;
		expect(openPending(KEY, sealPending(KEY, odd), TOKEN, NOW)).toBeNull();
	});

	it('fits a cookie with the longest username the kit accepts and many groups', () => {
		const big: InvitePending = {
			...pending,
			claims: {
				...pending.claims,
				preferredUsername: 'a'.repeat(255),
				groups: Array.from({ length: 10 }, (_, i) => `happybabytracker-group-${i}`)
			}
		};
		expect(sealPending(KEY, big).length).toBeLessThan(4000);
	});
});

describe('pendingLabel', () => {
	it('cuts the username to 64 characters, by code point', () => {
		expect(pendingLabel('bo.sso')).toBe('bo.sso');
		expect(pendingLabel(`<b>${'a'.repeat(200)}`)).toBe(`<b>${'a'.repeat(61)}`);
		expect([...pendingLabel('😀'.repeat(70))]).toHaveLength(64);
	});

	it('names the account without a username', () => {
		expect(pendingLabel('')).toBe(LABEL_FALLBACK);
	});
});
