import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { ownAddress } from './env';
import {
	adminPage,
	createParent,
	expectFieldError,
	expectLanding,
	newLink,
	otherParent,
	signInParent
} from './hbt';

// A reset link (legacy reset.spec.ts) against the real API: the admin's New reset link for a parent who set a
// password, redeemed at /reset/<token>. The malformed link is ui/e2e/links.spec.ts.

const NEW_PASSWORD = 'a brand new password';

test('a reset link sets a new password that then signs in', async ({ page, browser }) => {
	const ana = await otherParent(browser, 'Ana');
	await ana.page.context().close();
	const admin = await adminPage(browser);
	const link = await newLink(admin, ana.username, 'reset');
	await admin.context().close();

	await page.context().setExtraHTTPHeaders(ownAddress(`reset ${ana.username}`));
	await page.goto(link);
	await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
	await expect(page.getByLabel('Username')).toHaveValue(ana.username);
	await expectAccessible(page);
	await page.getByLabel('New password').fill(NEW_PASSWORD);
	await page.getByLabel('Repeat the password').fill(NEW_PASSWORD);
	await page.getByRole('button', { name: 'Set password' }).click();
	await expectLanding(page, { welcome: 'Ana' });

	await page.context().clearCookies();
	await signInParent(page, { username: ana.username, password: NEW_PASSWORD });
	await expectLanding(page, { welcome: 'Ana' });
});

// The floor is 16 characters (owner, 2026-12-16; the legacy form's was 12).
test('the reset form refuses a short password and a mismatch', async ({ page, browser }) => {
	const ana = await otherParent(browser, 'Ana');
	await ana.page.context().close();
	const admin = await adminPage(browser);
	const link = await newLink(admin, ana.username, 'reset');
	await admin.context().close();

	await page.goto(link);
	await page.getByLabel('New password').fill('x'.repeat(15));
	await page.getByLabel('Repeat the password').fill('x'.repeat(15));
	await page.getByRole('button', { name: 'Set password' }).click();
	await expectFieldError(page.getByLabel('New password'), 'Use at least 16 characters');
	await page.getByLabel('New password').fill(NEW_PASSWORD);
	await page.getByLabel('Repeat the password').fill(`${NEW_PASSWORD}!`);
	await page.getByRole('button', { name: 'Set password' }).click();
	await expectFieldError(page.getByLabel('Repeat the password'), 'The passwords do not match');
	await expectAccessible(page);
});

// The legacy "expired" link: the API answers a spent link and an expired one alike (not found; the expiry itself is
// api/internal/service/invites_test.go), so a spent link stands in for it here.
test('a reset link that is spent is no longer valid', async ({ page, browser }) => {
	const ana = await otherParent(browser, 'Ana');
	await ana.page.context().close();
	const admin = await adminPage(browser);
	const link = await newLink(admin, ana.username, 'reset');
	await admin.context().close();
	const spender = await (await browser.newContext()).newPage();
	await spender.context().setExtraHTTPHeaders(ownAddress(`spend ${ana.username}`));
	await spender.goto(link);
	const password = randomBytes(12).toString('hex');
	await spender.getByLabel('New password').fill(password);
	await spender.getByLabel('Repeat the password').fill(password);
	await spender.getByRole('button', { name: 'Set password' }).click();
	await spender.waitForURL((u) => !u.pathname.startsWith('/reset/'));
	await spender.context().close();

	await page.goto(link);
	await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
	await expect(page.getByRole('alert')).toContainText('This link is no longer valid');
	await expect(page.getByLabel('New password')).toHaveCount(0);
	await expectAccessible(page);
});

test('a reset link that is an invite is no longer valid', async ({ page, browser }) => {
	const bo = await createParent(browser, 'Bo');
	await page.goto(bo.link.replace('/invite/', '/reset/'));
	await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible();
	await expect(page.getByRole('alert')).toContainText('This link is no longer valid');
	await expect(page.getByLabel('New password')).toHaveCount(0);
	await expectAccessible(page);
	// The invite itself is untouched.
	await page.goto(bo.link);
	await expect(page.getByLabel('Username')).toHaveValue(bo.username);
});
