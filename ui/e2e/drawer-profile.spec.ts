import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, otherParent, signedInParent } from './hbt';

// The child profile's sheets (legacy drawer-profile.spec.ts) against the real API: each opens the form page in the
// kit's FormSheet (lib/drawer.ts), saves, closes or stays, and toasts; Undo takes a change back.

const link = (name: string | RegExp) => (p: Page) => p.getByRole('link', { name });
const toast = (page: Page, text: string) => page.locator('[data-sonner-toast]').getByText(text);
const undo = (page: Page, message: string) =>
	page
		.locator('[data-sonner-toast]')
		.filter({ hasText: message })
		.getByRole('button', { name: 'Undo' });

// A form link opens a sheet once the page has hydrated; a click before that loads the page, so load again.
async function openSheet(page: Page, from: string, trigger: (page: Page) => Locator, name: string) {
	const sheet = page.getByRole('dialog', { name }).and(page.locator('[data-state="open"]'));
	await expect(async () => {
		await page.goto(from);
		await trigger(page).click();
		await expect(sheet).toBeVisible({ timeout: 1500 });
	}).toPass();
	return sheet;
}

/** Ana and her child Mia, on Mia's profile. */
async function anaAndMia(page: Page) {
	await signedInParent(page, 'Ana');
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	return { mia, profile: `/kids/${mia.id}/profile` };
}

test('Edit details opens in a sheet, saves, closes and says so', async ({ page }) => {
	const { mia, profile } = await anaAndMia(page);
	const sheet = await openSheet(page, profile, link('Edit details'), 'Edit details');
	await expect(page).toHaveURL(`/kids/${mia.id}/settings`);
	await expectAccessible(page);
	await sheet.getByLabel('Name', { exact: true }).fill('Mia Rose');
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet).toBeHidden();
	await expect(page).toHaveURL(profile);
	await expect(toast(page, 'Details saved')).toBeVisible();
	await expect(page.getByText('Mia Rose').first()).toBeVisible();
});

test('a settings row opens Edit details with its field focused', async ({ page }) => {
	// The row's data-drawer-focus names the field the sheet opens on (kit v1.4.2's FormSheet initialFocus).
	const { mia, profile } = await anaAndMia(page);
	const sheet = await openSheet(page, profile, link(/^Growth chart source/), 'Edit details');
	await expect(page).toHaveURL(`/kids/${mia.id}/settings#kid-growth_source`);
	await expect(sheet.getByLabel('Growth chart source')).toBeFocused();
});

test('Modules opens in a sheet and saves', async ({ page }) => {
	const { mia, profile } = await anaAndMia(page);
	const sheet = await openSheet(page, profile, link(/^Modules Choose/), `Modules for ${mia.name}`);
	await expect(page).toHaveURL(`/kids/${mia.id}/modules`);
	await expectAccessible(page);
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Modules saved')).toBeVisible();
});

test('Access changes update the open sheet in place', async ({ page, browser }) => {
	const dan = await otherParent(browser, 'Dan');
	await dan.page.context().close();
	const { mia, profile } = await anaAndMia(page);
	const sheet = await openSheet(page, profile, link('Manage access'), 'Access');
	await expect(page).toHaveURL(`/kids/${mia.id}/access`);
	// The sheet stands in the profile's document: a label must find its own element.
	const ids = await page.locator('[id]').evaluateAll((els) => els.map((el) => el.id));
	expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
	await sheet.getByLabel('Parent’s username').fill(dan.username);
	await sheet.getByRole('button', { name: 'Give access', exact: true }).click();
	const row = sheet.getByRole('listitem').filter({ hasText: 'Dan' });
	await expect(row).toContainText('Caregiver');
	await expect(sheet).toBeVisible();
	await expect(toast(page, 'Access added')).toBeVisible();
	await row.getByRole('button', { name: 'Make Dan a guardian' }).click();
	await expect(row).toContainText('Guardian');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toBeHidden();
	await expect(page).toHaveURL(profile);
});

test('Add a child opens from the switcher and lands on the new child', async ({ page }) => {
	await anaAndMia(page);
	const switcher = page.getByRole('dialog', { name: 'Switch child' });
	await expect(async () => {
		await page.goto('/');
		await page.getByRole('link', { name: /Switch child$/ }).click();
		await expect(switcher).toBeVisible({ timeout: 1500 });
	}).toPass();
	await switcher.getByRole('link', { name: 'Add a child' }).click();
	const sheet = page.getByRole('dialog', { name: 'Add a child' });
	await expect(sheet).toBeVisible();
	await expect(page).toHaveURL('/kids/new');
	await sheet.getByLabel('Name', { exact: true }).fill('Noa');
	await sheet.getByLabel('Birth date').fill('2026-10-01');
	await sheet.getByRole('radio', { name: 'Female' }).check();
	await sheet.getByRole('button', { name: 'Add child' }).click();
	await expect(page.getByRole('heading', { name: 'Noa', level: 1 })).toBeVisible();
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Child added')).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the links are the pages', async ({ page }) => {
		const { mia, profile } = await anaAndMia(page);
		await page.goto(profile);
		await page.getByRole('link', { name: 'Edit details' }).click();
		await expect(page).toHaveURL(`/kids/${mia.id}/settings`);
		await expect(page.getByRole('heading', { name: 'Edit details', level: 1 })).toBeVisible();
	});
});

test('Undo takes back an added person, a role change and a removal', async ({ page, browser }) => {
	// The toaster stays clickable above an open sheet (kit v1.4.2), so the toast's Undo works in the sheet.
	const dan = await otherParent(browser, 'Dan');
	await dan.page.context().close();
	const { profile } = await anaAndMia(page);
	const sheet = await openSheet(page, profile, link('Manage access'), 'Access');
	const row = sheet.getByRole('listitem').filter({ hasText: 'Dan' });

	await sheet.getByLabel('Parent’s username').fill(dan.username);
	await sheet.getByRole('button', { name: 'Give access', exact: true }).click();
	await expect(row).toContainText('Caregiver');
	await undo(page, 'Access added').click();
	await expect(row).toHaveCount(0);
	await expect(toast(page, 'Access removed')).toBeVisible();

	await sheet.getByLabel('Parent’s username').fill(dan.username);
	await sheet.getByRole('button', { name: 'Give access', exact: true }).click();
	await expect(row).toContainText('Caregiver');
	await row.getByRole('button', { name: 'Make Dan a guardian' }).click();
	await expect(row).toContainText('Guardian');
	await undo(page, 'Role changed').click();
	await expect(toast(page, 'Role restored')).toBeVisible();
	await expect(row).toContainText('Caregiver');

	await row.getByRole('button', { name: /^Remove Dan/ }).click();
	await expect(row).toHaveCount(0);
	await undo(page, 'Access removed').click();
	await expect(toast(page, 'Access restored')).toBeVisible();
	await expect(row).toContainText('Caregiver');
});

test('Undo restores a deleted entry', async ({ page }) => {
	const { mia } = await anaAndMia(page);
	await page.goto(`/kids/${mia.id}/log/diapers`);
	await page.getByRole('radio', { name: 'Dirty', exact: true }).check();
	await page.getByLabel('Note', { exact: true }).fill('blowout');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.waitForURL(/\/timeline\?/);
	const timeline = new URL(page.url()).pathname + new URL(page.url()).search;
	const sheet = await openSheet(
		page,
		timeline,
		(p) => p.getByRole('link', { name: /Diaper dirty/ }),
		'Edit diaper'
	);
	await sheet.getByText('Delete this entry', { exact: true }).click();
	await sheet.getByRole('button', { name: 'Yes, delete this entry' }).click();
	await expect(sheet).toBeHidden();
	await expect(page.getByRole('link', { name: /Diaper dirty/ })).toHaveCount(0);
	await undo(page, 'Entry deleted').click();
	await expect(toast(page, 'Entry restored')).toBeVisible();
	await expect(page.getByRole('link', { name: /Diaper dirty/ })).toHaveCount(1);
});

test('Undo restores an entry deleted on its own page', async ({ page }) => {
	const { mia } = await anaAndMia(page);
	await page.goto(`/kids/${mia.id}/log/diapers`);
	await page.getByRole('radio', { name: 'Dirty', exact: true }).check();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(toast(page, 'Diaper logged · dirty')).toBeVisible();
	const entry = page.getByRole('link', { name: /Diaper dirty/ });
	await page.goto((await entry.getAttribute('href'))!);
	await page.waitForLoadState('networkidle');
	await page.getByText('Delete this entry', { exact: true }).click();
	await page.getByRole('button', { name: 'Yes, delete this entry' }).click();
	await page.waitForURL(/\/timeline\?/);
	await expect(entry).toHaveCount(0);
	await undo(page, 'Entry deleted').click();
	await expect(toast(page, 'Entry restored')).toBeVisible();
	await expect(entry).toHaveCount(1);
});
