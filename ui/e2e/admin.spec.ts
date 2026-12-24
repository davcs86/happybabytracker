import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import {
	addKid,
	addParent,
	asAdmin,
	askDisable,
	disableParent,
	expectFieldError,
	freshUsername,
	LINK,
	otherParent,
	parentRow as row,
	shownLink,
	slowly,
	submit,
	tapTwice
} from './hbt';

// The admin's parents screen (legacy admin.spec.ts) against the real API: each test makes its own parents, and a
// parent who signed in or holds a child redeems their invite in a context of its own (hbt.ts).

// The words of the design (docs/plans/ui-redesign/prototype/Admin.dc.html), wherever the markup breaks a line.
const words = (sentence: string) => new RegExp(sentence.replaceAll(' ', '\\s+'));
const inviteText = (name: string) =>
	words(
		`This invite link for ${name} is shown once\\. Copy it now and hand it over by a channel you trust\\. It works once and is valid for 72 hours \\(until .+\\)\\.`
	);
const resetText = (name: string) =>
	words(
		`This reset link for ${name} is shown once\\. Copy it now and hand it over by a channel you trust\\. It works once and is valid for 1 hour \\(until .+\\)\\. Using it also signs the parent out everywhere\\.`
	);
const soleGuardian = (name: string) =>
	`${name} is the only guardian of at least one child. Another guardian must be added first.`;
const linkSheet = (page: Page) => page.getByRole('dialog', { name: 'One-time link' });
const toasts = (page: Page) => page.locator('[data-sonner-toast]');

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

test('create shows the invite link once in a sheet, with its validity and a copy button', async ({
	page,
	context,
	baseURL
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
	const username = freshUsername();
	await page.waitForLoadState('networkidle');
	await addParent(page, `  ${username.toUpperCase()} `, 'Eve');
	const sheet = linkSheet(page);
	await expect(sheet).toContainText(inviteText('Eve'));
	await expect(sheet).toContainText('Closing this window removes the link. You can issue another.');
	const link = await shownLink(page).inputValue();
	expect(link).toMatch(LINK);
	expect(link).toContain('/invite/');
	await expectAccessible(page);

	await sheet.getByRole('button', { name: 'Copy link' }).click();
	await expect(toasts(page).filter({ hasText: 'Link copied' })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

	const token = link.split('/').pop()!;
	expect(page.url()).not.toContain(token);
	expect(JSON.stringify(await context.cookies())).not.toContain(token);
	expect(
		await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
	).not.toContain(token);

	await sheet.getByRole('button', { name: 'Done' }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByText(token)).toHaveCount(0);
	// The form is empty and closed again; the list has the parent.
	await expect(page.getByLabel('Username')).toBeHidden();
	await expect(page.getByLabel('Username')).toHaveValue('');
	await expect(row(page, username)).toContainText('Invited');
	await page.reload();
	await expect(shownLink(page)).toHaveCount(0);
	await expect(row(page, username)).toBeVisible();
});

test('a double tap on New invite link asks for one link and leaves it on the screen', async ({
	page
}) => {
	const username = freshUsername();
	await addParent(page, username, 'Tap');
	await page.reload();
	await page.waitForLoadState('networkidle');
	let asked = 0;
	page.on('request', (r) => (asked += Number(r.method() === 'POST')));
	await row(page, username)
		.getByRole('button', { name: /^New invite link/ })
		.dblclick();
	await expect(linkSheet(page)).toContainText(inviteText('Tap'));
	// Beside the sheet, where a late second tap would land.
	await page.mouse.click(5, 5);
	await expect(shownLink(page)).toHaveValue(LINK);
	expect(asked).toBe(1);
	await page.keyboard.press('Escape');
	await expect(linkSheet(page)).toHaveCount(0);
	await expect(row(page, username).getByRole('button', { name: /^New invite link/ })).toBeFocused();
});

test('a duplicate username and a malformed one get field messages', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'First');
	await page.reload();
	await addParent(page, username, 'Another');
	await expectFieldError(page.getByLabel('Username'), 'That username is already taken');
	await expect(shownLink(page)).toHaveCount(0);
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
	await page.waitForLoadState('networkidle');
	await row(page, username)
		.getByRole('button', { name: /^New invite link/ })
		.click();
	await expect(linkSheet(page)).toContainText(inviteText('Bo'));
	expect(await shownLink(page).inputValue()).toMatch(/\/invite\//);
	await expectAccessible(page);
});

test('a reset link lasts 1 hour', async ({ page, browser }) => {
	const ana = await otherParent(browser, 'Ana');
	await ana.page.context().close();
	await page.reload();
	await page.waitForLoadState('networkidle');
	await row(page, ana.username)
		.getByRole('button', { name: /^New reset link/ })
		.click();
	await expect(linkSheet(page)).toContainText(resetText('Ana'));
	expect(await shownLink(page).inputValue()).toMatch(/\/reset\/[A-Za-z0-9_-]{43}$/);
	await expectAccessible(page);
});

test('disabling the only guardian of a child is refused with the sole-guardian text', async ({
	page,
	browser
}) => {
	const ana = await otherParent(browser, 'Ana');
	const kid = await addKid(ana.page);
	await ana.page.context().close();
	await page.reload();
	// The admin never sees a child: not even the name of the one Ana guards.
	expect(await page.locator('body').innerText()).not.toContain(kid.name);
	const dialog = await askDisable(page, ana.username);
	await submit(dialog.getByRole('button', { name: 'Disable Ana' }));
	await expect(dialog.getByRole('alert')).toHaveText(soleGuardian('Ana'));
	await expectAccessible(page);
	// Asked again, the question is there without the last answer.
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(row(page, ana.username)).toContainText('Active');
	await expect((await askDisable(page, ana.username)).getByRole('alert')).toHaveCount(0);
});

test('disable asks in a dialog what it does; disable and enable say whom', async ({ page }) => {
	const username = freshUsername();
	await addParent(page, username, 'Dan');
	await page.reload();
	const dialog = await askDisable(page, username);
	await expect(dialog).toContainText('Disable Dan?');
	await expect(dialog.getByRole('listitem')).toHaveText([
		'Dan is signed out everywhere and can’t sign in.',
		'Entries they logged stay and keep their name.',
		'You can enable the account again any time.'
	]);
	await expectAccessible(page);
	// Voice control presses by script, while the dialog still stands: Cancel must not send the form around it.
	await dialog.getByRole('button', { name: 'Cancel' }).evaluate((b: HTMLButtonElement) => b.click());
	await expect(dialog).toHaveCount(0);
	await page.reload();
	await expect(row(page, username)).not.toContainText('Disabled');
	await askDisable(page, username);
	await dialog.getByRole('button', { name: 'Disable Dan' }).click();
	await expect(dialog).toHaveCount(0);
	await expect(toasts(page).filter({ hasText: 'Disabled Dan' })).toBeVisible();
	await expect(row(page, username)).toContainText('Disabled');
	await expectAccessible(page);
	await row(page, username).getByRole('button', { name: 'Enable' }).click();
	await expect(toasts(page).filter({ hasText: 'Enabled Dan' })).toBeVisible();
	await expect(row(page, username)).not.toContainText('Disabled');
	await expect(row(page, username).locator('summary', { hasText: 'Disable' })).toBeVisible();
});

test('a second tap on Enable enables no other parent', async ({ page }) => {
	test.slow();
	await asAdmin(page);
	const names = ['Dora', 'Emil', 'Finn'].map((name) => [freshUsername(), name] as const);
	for (const [username, name] of names) {
		await page.goto('/admin/parents');
		await addParent(page, username, name);
	}
	for (const [username] of names) await disableParent(page, username);
	await page.goto('/admin/parents?show=disabled');
	await page.waitForLoadState('networkidle');
	const enable = page.getByRole('button', { name: /^Enable / });
	const before = await enable.count();
	await slowly(page, 40);
	await tapTwice(page, enable.first(), 500);
	await expect(toasts(page).filter({ hasText: 'Enabled' }).first()).toBeVisible();
	await page.waitForTimeout(1500);
	await page.reload();
	await expect(enable).toHaveCount(before - 1);
});

test('each parent says when they were last active and which link is waiting', async ({
	page,
	browser
}) => {
	const cleo = await otherParent(browser, 'Cleo');
	// Ana set a password and signed out: no session is left to have been active.
	const ana = await otherParent(browser, 'Ana');
	await ana.page.request.post('/logout', { headers: { origin: new URL(ana.page.url()).origin } });
	await ana.page.context().close();
	const username = freshUsername();
	await addParent(page, username, 'Waiting');
	await page.reload();
	await expect(row(page, cleo.username)).toContainText(/Last active (Just now|\d+ min ago)/);
	await expect(row(page, ana.username)).toContainText('No recent sign-in');
	// The invited parent never signed in, and has an invite link waiting.
	await expect(row(page, username)).toContainText('Hasn’t signed in yet');
	await expect(row(page, username)).toContainText(
		/Invite link issued (Just now|\d+ min ago)\. Valid until \d{1,2} [A-Z][a-z]{2}(?: \d{4})?, \d{2}:\d{2} UTC\./
	);
	await expect(row(page, cleo.username)).not.toContainText('link issued');
	await expectAccessible(page);

	await page.waitForLoadState('networkidle');
	await row(page, cleo.username)
		.getByRole('button', { name: /^New reset link/ })
		.click();
	await linkSheet(page).getByRole('button', { name: 'Done' }).click();
	await expect(row(page, cleo.username)).toContainText(/Reset link issued (Just now|\d+ min ago)/);
	await cleo.page.context().close();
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
		const panel = page.getByRole('region', { name: 'One-time link' });
		await expect(panel).toContainText(inviteText('Gus'));
		expect(await shownLink(page).inputValue()).toMatch(LINK);
		await expect(page.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
		await expect(row(page, username)).toContainText('Invited');
	});

	test('a row answers in the row: its new link, disabled and enabled', async ({ page }) => {
		const username = freshUsername();
		await addParent(page, username, 'Hal');
		await page.goto('/admin/parents');
		const hal = row(page, username);
		await hal.getByRole('button', { name: /^New invite link/ }).click();
		await expect(page).toHaveURL(/#parent-/);
		await expect(hal.getByRole('region', { name: 'One-time link' })).toContainText(
			inviteText('Hal')
		);
		await hal.locator('summary', { hasText: 'Disable' }).click();
		await expect(hal).toContainText('Hal is signed out everywhere and can’t sign in.');
		await hal.getByRole('button', { name: 'Disable Hal' }).click();
		await expect(hal.getByRole('status')).toHaveText('Disabled Hal');
		await hal.getByRole('button', { name: 'Enable' }).click();
		await expect(hal.getByRole('status')).toHaveText('Enabled Hal');
	});

	test('a refused Disable says why in the row, with the question open', async ({
		page,
		browser
	}) => {
		const eva = await otherParent(browser, 'Eva');
		await addKid(eva.page);
		await eva.page.context().close();
		await page.goto('/admin/parents');
		const own = row(page, eva.username);
		await own.locator('summary', { hasText: 'Disable' }).click();
		await own.getByRole('button', { name: 'Disable Eva' }).click();
		await expect(own.getByRole('alert')).toHaveText(soleGuardian('Eva'));
		await expect(own.getByRole('button', { name: 'Disable Eva' })).toBeVisible();
	});

	test('a duplicate username is refused without JavaScript', async ({ page }) => {
		const username = freshUsername();
		await addParent(page, username, 'Ana');
		await page.goto('/admin/parents');
		await addParent(page, username, 'Ana');
		await expectFieldError(page.getByLabel('Username'), 'That username is already taken');
	});
});
