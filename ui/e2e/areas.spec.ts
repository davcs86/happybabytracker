import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { member, signIn } from './env';

// happybabytracker's tenant handle (src/lib/slots/handle.ts). member holds no role: never the admin.

test('/ is sent with Cache-Control: no-store', async ({ page }) => {
	await signIn(page, member);
	const response = await page.request.get('/');
	expect(response.status()).toBe(200);
	expect(response.headers()['cache-control']).toBe('no-store');
});

test('a parent gets the 404 page on /admin/*', async ({ page }) => {
	await signIn(page, member);
	for (const path of ['/admin', '/admin/parents', '/admin/account', '/admin/account/link-sso']) {
		const response = await page.goto(path);
		expect(response?.status()).toBe(404);
		await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
		await expectAccessible(page);
	}
});

test('an anonymous visitor to /admin/* is sent to /login', async ({ request }) => {
	for (const path of ['/admin', '/admin/parents']) {
		const res = await request.get(path, { maxRedirects: 0 });
		expect(res.status(), path).toBe(303);
		// The kit's /login keeps the page asked for (kit v1.4.2).
		expect(res.headers().location, path).toBe(`/login?next=${encodeURIComponent(path)}`);
	}
});

// A malformed token is answered without the API: the link form is all these need.
test('referrer-policy is same-origin on the callback, invite and reset pages', async ({ request }) => {
	for (const path of ['/auth/callback', '/invite/not.a.token', '/reset/not.a.token']) {
		const res = await request.get(path, { maxRedirects: 0 });
		expect(res.headers()['referrer-policy'], path).toBe('same-origin');
		expect(res.headers()['cache-control'], path).toBe('no-store');
	}
	const login = await request.get('/login');
	expect(login.headers()['referrer-policy']).toBeUndefined();
});
