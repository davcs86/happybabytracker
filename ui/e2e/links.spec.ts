import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';

// /invite/<token> and /reset/<token>: the routes and the token's form. Looking a token up is Task B9b's (an RPC).
const WELL_FORMED = 'A'.repeat(21) + '_-' + 'z09'.repeat(6) + 'B'.repeat(2);

test('a link token is 43 base64url characters', () => {
	expect(WELL_FORMED).toMatch(/^[A-Za-z0-9_-]{43}$/);
});

for (const kind of ['invite', 'reset'] as const) {
	test(`a malformed ${kind} link shows "This link is no longer valid"`, async ({ page }) => {
		await page.goto(`/${kind}/not.a.token`);
		const alert = page.getByRole('alert');
		await expect(alert).toContainText('This link is no longer valid');
		await expect(alert).toContainText(`lasts ${kind === 'invite' ? '72 hours' : '1 hour'}.`);
		await expect(page.getByLabel('New password')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
		await expectAccessible(page);
	});

	test(`a ${kind} link of the token's form is public`, async ({ request }) => {
		const res = await request.get(`/${kind}/${WELL_FORMED}`, { maxRedirects: 0 });
		expect(res.status()).not.toBe(303);
		expect(res.headers()['referrer-policy']).toBe('same-origin');
	});
}
