import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { ownAddress } from './env';
import { addKid, adminPage, newLink, signedInParent, signInParent } from './hbt';

// The legacy /account page (account.spec.ts) as the kit account page's sections: Details, Signed-in devices (the kit's,
// ui/e2e/devices.spec.ts: here for a parent's own sessions), Children you can see, Notifications. The password card is the
// kit's (ui/e2e/account.spec.ts).

const sessions = (page: import('@playwright/test').Page) =>
	page.getByRole('list', { name: 'Signed-in devices' }).getByRole('listitem');

test('the old address of the signed-in devices leads to Account, for a parent and for the admin', async ({
	page,
	browser
}) => {
	await signedInParent(page, 'Ana');
	const admin = await adminPage(browser);
	for (const person of [page, admin]) {
		await person.goto('/account/sessions');
		await expect(person).toHaveURL('/account');
		await expect(person.getByRole('heading', { name: 'Signed-in devices' })).toBeVisible();
	}
	await admin.context().close();
});

test('units and display name persist', async ({ page }) => {
	await signedInParent(page, 'Ana');
	await page.goto('/account');
	await page.waitForLoadState('networkidle');
	await expect(page.getByLabel('Display name')).toHaveValue('Ana');
	await expect(page.getByLabel('Volume')).toHaveValue('ml');
	await expectAccessible(page);
	await page.getByLabel('Display name').fill('Ana B');
	await page.getByLabel('Weight').selectOption({ label: 'lb' });
	await page.getByLabel('Length').selectOption({ label: 'in' });
	await page.getByLabel('Volume').selectOption({ label: 'fl oz' });
	await page.getByLabel('Temperature').selectOption({ label: '°F' });
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Saved' })).toBeVisible();
	await expect(page).toHaveURL('/account');
	await expectAccessible(page);

	await page.reload();
	await expect(page.getByLabel('Display name')).toHaveValue('Ana B');
	await expect(page.getByLabel('Weight')).toHaveValue('lb');
	await expect(page.getByLabel('Length')).toHaveValue('in');
	await expect(page.getByLabel('Volume')).toHaveValue('floz');
	await expect(page.getByLabel('Temperature')).toHaveValue('f');
});

test('a blank display name is refused on its field', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/account');
	// Hydration puts the stored value back: type after it.
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Display name').fill('   ');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByLabel('Display name')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByLabel('Display name')).toHaveAccessibleDescription(/Use 1 to 64 characters/);
	await expect(page.getByText('Your password was changed')).toHaveCount(0);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the Details form comes back to Account saved, and is a page of its own only when refused', async ({
		page
	}) => {
		await signedInParent(page);
		await page.goto('/account');
		await page.getByLabel('Display name').fill('Plain');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page).toHaveURL('/account?saved=Saved');
		await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
		await expect(page.getByLabel('Display name')).toHaveValue('Plain');

		await page.getByLabel('Display name').fill('  ');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page).toHaveURL(/\/account\/profile/);
		await expect(page.getByLabel('Display name')).toHaveAttribute('aria-invalid', 'true');
	});
});

test('sign out another session', async ({ page, browser }) => {
	const parent = await signedInParent(page);
	const second = await browser.newContext();
	const other = await second.newPage();
	await other.goto('/login');
	await other.getByLabel('Username').fill(parent.username);
	await other.getByLabel('Password').fill(parent.password);
	await other.getByRole('button', { name: 'Sign in', exact: true }).click();
	await other.waitForURL((u) => u.pathname !== '/login');

	await page.goto('/account');
	await expect(sessions(page)).toHaveCount(2);
	const current = sessions(page).filter({ hasText: 'This device' });
	await expect(current.getByRole('button')).toHaveCount(0);
	await expectAccessible(page);
	await page.waitForLoadState('networkidle');
	await sessions(page)
		.filter({ hasNotText: 'This device' })
		.getByRole('button', { name: /^Sign out/ })
		.click();
	await expect(sessions(page)).toHaveCount(1);
	await other.goto('/account');
	await expect(other).toHaveURL('/login?next=%2Faccount');
	await second.close();
});

test('the children section lists each child with the role', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/account');
	await expect(page.getByText('None yet. A guardian can invite you.')).toBeVisible();
	const kid = await addKid(page);
	await page.goto('/account');
	await expect(page.getByText('Guardian for 1 child')).toBeVisible();
	await expect(
		page.getByRole('list', { name: 'Children' }).getByRole('listitem').filter({ hasText: kid.name })
	).toContainText('Guardian');
	await page.getByRole('link', { name: 'Manage notifications' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
	await expectAccessible(page);
});

// Another browser signs the parent in through the kit's form, so its session carries the label of its user agent.
async function otherSession(browser: import('@playwright/test').Browser, who: { username: string; password: string }) {
	const context = await browser.newContext();
	await signInParent(await context.newPage(), who);
	return context;
}

test('a device shows the name it signed in with and when it was last active', async ({
	page,
	browser
}) => {
	// The invite's redemption is the other session; it is named as a sign-in is (owner, 2026-12-16).
	const redeemed = await browser.newContext();
	const parent = await signedInParent(await redeemed.newPage());
	// This browser signs in through the form, as a person does: its session carries the user agent's label.
	await signInParent(page, parent);
	await page.goto('/account');
	const current = sessions(page).filter({ hasText: 'Active now' });
	await expect(current).toHaveCount(1);
	await expect(current).toContainText(/^(Chrome|Safari|Firefox|Edge|Browser)\b.*This device/);
	const other = sessions(page).filter({ hasNotText: 'This device' });
	await expect(other).toHaveCount(1);
	await expect(other).toContainText(/^Chrome on Linux\b/);
	await expect(other).toContainText(/(Signed in|Last active) (just now|\d+ minutes? ago)/);
	await redeemed.close();
});

test('Sign out all other devices asks first, then ends every other session', async ({
	page,
	browser
}) => {
	const parent = await signedInParent(page);
	const one = await otherSession(browser, parent);
	const two = await otherSession(browser, parent);
	await page.goto('/account');
	await expect(sessions(page)).toHaveCount(3);
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Sign out all other devices' }).click();
	const question = page.getByRole('alertdialog', { name: 'Sign out all other devices?' });
	await expect(question).toContainText(
		'You’ll be signed out on 2 other devices. This device stays signed in.'
	);
	// A second click within half a second would not answer the question that the first one opened.
	await page.waitForTimeout(600);
	await question.getByRole('button', { name: 'Sign out 2 devices' }).click();
	await expect(sessions(page)).toHaveCount(1);
	await expect(page.getByText('No other devices are signed in.')).toBeVisible();
	for (const context of [one, two]) {
		const other = context.pages()[0];
		await other.goto('/account');
		await expect(other).toHaveURL('/login?next=%2Faccount');
		await context.close();
	}
	await expectAccessible(page);
});

// A session made by redeeming an invite or a reset link with a password is named as a sign-in names it (owner,
// 2026-12-16).
test('a session made by redeeming a link carries the device label a sign-in gets', async ({
	page,
	browser
}) => {
	const parent = await signedInParent(page);
	await page.goto('/account');
	const current = () => sessions(page).filter({ hasText: 'Active now' });
	await expect(current()).toContainText(/^Chrome on Linux\b/);

	const admin = await adminPage(browser);
	const link = await newLink(admin, parent.username, 'reset');
	await admin.context().close();
	await page.context().clearCookies();
	await page.context().setExtraHTTPHeaders(ownAddress(`label reset ${parent.username}`));
	await page.goto(link);
	const password = 'another password, long enough';
	await page.getByLabel('New password').fill(password);
	await page.getByLabel('Repeat the password').fill(password);
	await page.getByRole('button', { name: 'Set password' }).click();
	await page.waitForURL((u) => !u.pathname.startsWith('/reset/'));
	await page.goto('/account');
	await expect(current()).toContainText(/^Chrome on Linux\b/);
});
