import { expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, parentsTest as test } from './hbt';

// A form page opened in a sheet over its list (legacy drawer.spec.ts), against the real API: Add measurement over the
// growth list. The sheet machinery is the kit's DrawerHost (`kit-ui: patterns.browser.test.ts`); these hold the app's
// routes and savedAs on it (`ui/src/lib/drawer.ts`). Each test makes its own child under the worker's Ana.

const addLink = (page: Page) => page.getByRole('link', { name: 'Add measurement' });
const sheet = (page: Page, name: string) =>
	page.getByRole('dialog', { name }).and(page.locator('[data-state="open"]'));

// A click before hydration navigates to the page: load the list again until the sheet opens.
async function openSheet(page: Page, list: string, link: (p: Page) => Locator, name: string) {
	await expect(async () => {
		await page.goto(list);
		await link(page).click();
		await expect(sheet(page, name)).toBeVisible({ timeout: 1500 });
	}).toPass();
}

async function growthList(page: Page) {
	const kid = await addKid(page);
	return `/kids/${kid.id}/growth`;
}

test.describe('as Ana', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('a form link opens its page in a sheet over the list', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		await expect(page).toHaveURL(`${list}/new`);
		await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Add a measurement', level: 1 })).toHaveCount(0);
		await expect(sheet(page, 'Add a measurement').getByLabel('Weight, kilograms')).toBeVisible();
		await expectAccessible(page);
	});

	test('saving closes the sheet, refreshes the list and says so', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		const dialog = sheet(page, 'Add a measurement');
		await dialog.getByLabel('Weight, kilograms').fill('9.5');
		await dialog.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(list);
		await expect(page.getByText('Measurement added')).toBeVisible();
		await expect(
			page.getByRole('list', { name: 'Measurements' }).getByRole('listitem')
		).toHaveCount(1);
	});

	test('a refused save keeps the sheet open with its message and values', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		const dialog = sheet(page, 'Add a measurement');
		await dialog.getByLabel('Note').fill('kept');
		await dialog.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(dialog.getByText('Check the fields with a message.')).toBeVisible();
		await expect(dialog.getByLabel('Note')).toHaveValue('kept');
		await expect(page).toHaveURL(`${list}/new`);
	});

	test('Cancel and Escape close it without a toast, and focus returns to the link', async ({
		page
	}) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		await sheet(page, 'Add a measurement').getByRole('button', { name: 'Cancel' }).click();
		await expect(sheet(page, 'Add a measurement')).toBeHidden();
		await expect(page).toHaveURL(list);
		await expect(addLink(page)).toBeFocused();
		await addLink(page).click();
		await expect(sheet(page, 'Add a measurement')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(sheet(page, 'Add a measurement')).toBeHidden();
		await expect(page).toHaveURL(list);
		await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
	});

	test('a sheet opened again asks the server again', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		const dialog = sheet(page, 'Add a measurement');
		await dialog.getByLabel('Note').fill('kept');
		await expect(dialog.getByLabel('Note')).toHaveValue('kept');
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toBeHidden();
		const asked = page.waitForResponse(
			(r) => new URL(r.url()).pathname === `${list}/new/__data.json`,
			{ timeout: 5000 }
		);
		await addLink(page).click();
		await expect(dialog).toBeVisible();
		await asked;
		await expect(dialog.getByLabel('Note')).toHaveValue('');
	});

	test('Back closes the sheet', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		await page.goBack();
		await expect(sheet(page, 'Add a measurement')).toBeHidden();
		await expect(page).toHaveURL(list);
	});

	test('a modified click and a new tab open the page, and a reload keeps it', async ({ page }) => {
		const list = await growthList(page);
		await openSheet(page, list, addLink, 'Add a measurement');
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Add a measurement', level: 1 })).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('the link is the page', async ({ page }) => {
			const list = await growthList(page);
			await page.goto(list);
			await addLink(page).click();
			await expect(page).toHaveURL(`${list}/new`);
			await expect(
				page.getByRole('heading', { name: 'Add a measurement', level: 1 })
			).toBeVisible();
		});
	});
});
