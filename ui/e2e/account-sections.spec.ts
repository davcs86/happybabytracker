import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, signedInParent } from './hbt';

// The legacy /account page (account.spec.ts) as the kit account page's sections: Details, Signed-in devices,
// Children you can see, Notifications. The password card is the kit's (ui/e2e/account.spec.ts, kit-owned).

const sessions = (page: import('@playwright/test').Page) =>
	page.getByRole('list', { name: 'Sessions' }).getByRole('listitem');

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
	await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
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
	test('the Details form posts to its own page and comes back saved', async ({ page }) => {
		await signedInParent(page);
		await page.goto('/account');
		await page.getByLabel('Display name').fill('Plain');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page).toHaveURL(/\/account\/profile/);
		await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
		await page.goto('/account');
		await expect(page.getByLabel('Display name')).toHaveValue('Plain');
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
	await sessions(page)
		.filter({ hasNotText: 'Active now' })
		.getByRole('button', { name: /^Sign out/ })
		.click();
	await expect(sessions(page)).toHaveCount(1);
	await other.goto('/account');
	await expect(other).toHaveURL('/login');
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
