import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import {
	addParent,
	asAdmin,
	expectFieldError,
	freshUsername,
	LINK,
	parentRow as row
} from './hbt';

// The admin's parents screen (legacy admin.spec.ts) against the real API: each test makes its own parents. The
// tests that need a parent who signed in or holds a child (the sole-guardian refusal, a reset link, last active)
// need B8's link redemption: see docs/test-map.md.

const INVITE_TEXT = 'Send this link to the parent. It works once and expires in 72 hours';

test.beforeEach(async ({ page }) => {
	await asAdmin(page);
});

test('the list shows each parent with its status and no kid data', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'Listed');
	await page.reload();
	await expect(row(page, username)).toContainText('Listed');
	await expect(row(page, username)).toContainText('Invited');
	await expect(page.getByText(/^\d+ parents? · \d+ active/)).toBeVisible();
	await expect(page.getByText('It never shows children or their names.', { exact: false })).toBeVisible();
	await expectAccessible(page);
});

test('create shows the invite link once, with its validity and a copy button', async ({
	page,
	context,
	baseURL
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
	const username = freshUsername();
	await addParent(page, `  ${username.toUpperCase()} `, 'Eve');
	const panel = page.getByRole('region', { name: `Invite link for ${username}` });
	await expect(panel).toContainText(INVITE_TEXT);
	const link = await panel.getByLabel('One-time link').inputValue();
	expect(link).toMatch(LINK);
	expect(link).toContain('/invite/');
	await expect(row(page, username)).toContainText('Invited');
	await expectAccessible(page);

	await panel.getByRole('button', { name: 'Copy link' }).click();
	await expect(panel.getByText('Copied')).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

	const token = link.split('/').pop()!;
	expect(page.url()).not.toContain(token);
	expect(JSON.stringify(await context.cookies())).not.toContain(token);
	expect(
		await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
	).not.toContain(token);

	await page.reload();
	await expect(page.getByRole('region', { name: /link for/ })).toHaveCount(0);
	await expect(page.getByText(token)).toHaveCount(0);
	await expect(row(page, username)).toBeVisible();
});

test('a duplicate username and a malformed one get field messages', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'First');
	await page.reload();
	await addParent(page, username, 'Another');
	await expectFieldError(page.getByLabel('Username'), 'That username is already taken');
	await expect(page.getByRole('region', { name: /link for/ })).toHaveCount(0);
	await expectAccessible(page);

	await addParent(page, 'no spaces', 'Someone');
	await expectFieldError(
		page.getByLabel('Username'),
		'Use 3 to 32 characters: a–z, 0–9, dot, underscore or hyphen'
	);

	await addParent(page, freshUsername(), '   ');
	await expectFieldError(page.getByLabel('Display name'), 'Use 1 to 64 characters');
	await expectAccessible(page);
});

test('a parent without a password gets a 72-hour invite as their new link', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'Bo');
	await page.reload();
	await row(page, username).getByRole('button', { name: /^New invite link/ }).click();
	const invite = page.getByRole('region', { name: `Invite link for ${username}` });
	await expect(invite).toContainText(INVITE_TEXT);
	expect(await invite.getByLabel('One-time link').inputValue()).toMatch(/\/invite\//);
	await expectAccessible(page);
});

test('disable and enable a parent', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'Dan');
	await page.reload();
	await row(page, username).locator('summary', { hasText: 'Disable' }).click();
	await expect(row(page, username)).toContainText('is signed out everywhere');
	await expectAccessible(page);
	await row(page, username).getByRole('button', { name: 'Disable' }).click();
	await expect(row(page, username)).toContainText('Disabled');
	await expectAccessible(page);
	await row(page, username).getByRole('button', { name: 'Enable' }).click();
	await expect(row(page, username)).not.toContainText('Disabled');
	await expect(row(page, username).locator('summary', { hasText: 'Disable' })).toBeVisible();
});

test('each parent says which link is waiting', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'Waiting');
	await page.reload();
	await expect(row(page, username)).toContainText('Hasn’t signed in yet');
	await expect(row(page, username)).toContainText(
		/Invite link issued (Just now|\d+ min ago)\. Valid until \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC\./
	);
});

test('the footnote says how the admin password is reset', async ({ page }) => {
	await expect(
		page.getByText(
			'The admin’s own username can’t be changed. The operator resets the admin password with the admin command; that signs the admin out.',
			{ exact: true }
		)
	).toBeVisible();
});

test.describe('without JavaScript', () => {
	// axe runs in the page, so these pages are checked by the JavaScript tests above.
	test.use({ javaScriptEnabled: false });

	test('creating a parent shows a selectable link and no copy button', async ({ page }) => {
		const username = freshUsername();
		await addParent(page, username, 'Gus');
		const panel = page.getByRole('region', { name: `Invite link for ${username}` });
		await expect(panel).toContainText(INVITE_TEXT);
		expect(await panel.getByLabel('One-time link').inputValue()).toMatch(LINK);
		await expect(panel.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
		await expect(row(page, username)).toContainText('Invited');
	});

	test('a duplicate username is refused without JavaScript', async ({ page }) => {
		const username = freshUsername();
		await addParent(page, username, 'Ana');
		await page.goto('/admin/parents');
		await addParent(page, username, 'Ana');
		await expectFieldError(page.getByLabel('Username'), 'That username is already taken');
	});
});
