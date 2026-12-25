import { describe, expect, it } from '../vitest';
import { newRequestKey, requestKey } from '../../../src/lib/server/request-key';

const form = (key?: string) => {
	const data = new FormData();
	if (key !== undefined) data.set('idempotency-key', key);
	return data;
};

describe('requestKey', () => {
	it('reads the key of a page, and that of a form of its own', () => {
		for (const key of [newRequestKey(), '0123456789abcdef'.repeat(2) + '-mc1x9k3z'])
			expect(requestKey(form(key))).toBe(key);
	});

	it('reads none from a page that was open before there were keys', () => {
		expect(requestKey(form())).toBeUndefined();
	});

	it.each(['', 'short', 'k'.repeat(65), `${'k'.repeat(30)} `])('refuses %j', (key) => {
		expect(() => requestKey(form(key))).toThrow(expect.objectContaining({ status: 400 }));
	});
});
