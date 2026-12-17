import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import type { SsoClaims } from './hbt-api';

// An invite's single sign-on between the provider's answer and the person's Confirm (the legacy confirmation step,
// owner 2026-12-16): the kit's claims cookie opens once, on the confirm page's load, so the claims are sealed again
// into a cookie of the app's own, for this invite's confirm page only, until Confirm or Cancel spends it. Sealed
// (AES-256-GCM) under a key derived from SESSION_SEAL_KEY for this use alone, as the legacy UI's oidc/seal.ts did.

/** The cookie: `__Secure-` (the kit's claims cookie is too), scoped to the invite's confirm page by its Path. */
export const INVITE_PENDING_COOKIE = '__Secure-happybabytracker_invite_pending';
/** As long as the kit keeps the claims it sealed: the person confirms within five minutes of the sign-in. */
export const INVITE_PENDING_MAX_AGE_S = 300;
/** The confirmation names the provider's account by at most this many characters (the legacy label's length). */
export const LABEL_MAX_CHARS = 64;
/** Shown when the provider sent no preferred_username. */
export const LABEL_FALLBACK = 'the single sign-on account you just signed in with';

const INFO = 'happybabytracker invite pending v1';
const AAD = Buffer.from('happybabytracker_invite_pending');
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** What waits for Confirm: the invite it is for, and what the provider proved. */
export type InvitePending = { token: string; claims: SsoClaims; exp: number };

const key = (sealKey: string) => Buffer.from(hkdfSync('sha256', sealKey, '', INFO, 32));

export function sealPending(sealKey: string, pending: InvitePending): string {
	const iv = randomBytes(IV_BYTES);
	const cipher = createCipheriv('aes-256-gcm', key(sealKey), iv);
	cipher.setAAD(AAD);
	const ct = Buffer.concat([cipher.update(JSON.stringify(pending), 'utf8'), cipher.final()]);
	return Buffer.concat([iv, ct, cipher.getAuthTag()]).toString('base64url');
}

const str = (v: unknown): v is string => typeof v === 'string';

function isPending(v: unknown): v is InvitePending {
	if (typeof v !== 'object' || v === null) return false;
	const p = v as Record<string, unknown>;
	const c = p.claims as Record<string, unknown> | null;
	return (
		str(p.token) &&
		typeof p.exp === 'number' &&
		typeof c === 'object' &&
		c !== null &&
		str(c.iss) &&
		str(c.sub) &&
		str(c.preferredUsername) &&
		str(c.authTime) &&
		Array.isArray(c.groups) &&
		c.groups.every(str)
	);
}

/** The pending confirmation for token, or null: a forged, foreign, expired or other invite's value is never trusted. */
export function openPending(
	sealKey: string,
	value: string | undefined,
	token: string,
	nowS: number
): InvitePending | null {
	if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
	const raw = Buffer.from(value, 'base64url');
	if (raw.length <= IV_BYTES + TAG_BYTES) return null;
	try {
		const decipher = createDecipheriv('aes-256-gcm', key(sealKey), raw.subarray(0, IV_BYTES));
		decipher.setAAD(AAD);
		decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES));
		const plain = Buffer.concat([
			decipher.update(raw.subarray(IV_BYTES, raw.length - TAG_BYTES)),
			decipher.final()
		]);
		const payload: unknown = JSON.parse(plain.toString('utf8'));
		if (!isPending(payload) || payload.exp <= nowS || payload.token !== token) return null;
		return payload;
	} catch {
		return null;
	}
}

/** The provider's account as the confirmation names it: its username cut to LABEL_MAX_CHARS characters, or the
 * fallback. Rendered as text, so markup in it stays text. */
export const pendingLabel = (preferredUsername: string) =>
	preferredUsername === '' ? LABEL_FALLBACK : [...preferredUsername].slice(0, LABEL_MAX_CHARS).join('');
