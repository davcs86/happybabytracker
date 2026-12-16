import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, signedInParent } from './hbt';

// Sharing a child (legacy access.spec.ts) between two parents the admin made, against the real API.

const PARENT_NOT_FOUND = 'No active account has that username.';
const LAST_GUARDIAN = 'A child needs at least one guardian.';

const grant = (page: Page, displayName: string) =>
	page
		.getByRole('list', { name: 'People with access' })
		.getByRole('listitem')
		.filter({ hasText: displayName });

async function add(page: Page, username: string, role: 'Caregiver' | 'Guardian') {
	await page.getByLabel('Username').fill(username);
	await page.getByRole('radio', { name: role, exact: true }).check();
	await page.getByRole('button', { name: 'Give access', exact: true }).click();
}

test('grant, change role and remove', async ({ page, browser }) => {
	const theirs = await browser.newContext();
	const dan = await signedInParent(await theirs.newPage(), 'Dan');
	await theirs.close();
	await signedInParent(page, 'Ana');
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/access`);
	await add(page, `  ${dan.username.toUpperCase()} `, 'Caregiver');
	await expect(grant(page, 'Dan')).toContainText('Caregiver');
	await expectAccessible(page);

	await grant(page, 'Dan').getByRole('button', { name: 'Make Dan a guardian' }).click();
	await expect(grant(page, 'Dan')).toContainText('Guardian');
	await grant(page, 'Dan')
		.getByRole('button', { name: `Remove Dan’s access to ${kid.name}` })
		.click();
	await expect(grant(page, 'Dan')).toHaveCount(0);
	await expect(grant(page, 'Ana')).toBeVisible();
});

test(`an unknown username reads "${PARENT_NOT_FOUND}"`, async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/access`);
	await add(page, 'nobody-here', 'Caregiver');
	await expect(page.getByText(PARENT_NOT_FOUND)).toBeVisible();
});

test(`the only guardian cannot leave: "${LAST_GUARDIAN}"`, async ({ page }) => {
	await signedInParent(page, 'Ana');
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/access`);
	await grant(page, 'Ana').getByRole('button', { name: 'Leave' }).click();
	await expect(page.getByRole('alert')).toHaveText(LAST_GUARDIAN);
	await expect(grant(page, 'Ana')).toContainText('Guardian');
	await expectAccessible(page);
});

test('a caregiver sees the child, leaves it, and it is gone', async ({ page, browser }) => {
	const theirs = await browser.newContext();
	const guardianPage = await theirs.newPage();
	await signedInParent(guardianPage, 'Gia');
	const kid = await addKid(guardianPage);
	const careContext = await browser.newContext();
	const carer = await careContext.newPage();
	const cleo = await signedInParent(carer, 'Cleo');
	await guardianPage.goto(`/kids/${kid.id}/access`);
	await add(guardianPage, cleo.username, 'Caregiver');
	await expect(grant(guardianPage, 'Cleo')).toContainText('Caregiver');
	await theirs.close();

	expect((await carer.goto(`/kids/${kid.id}/settings`))?.status()).toBe(404);
	expect((await carer.goto(`/kids/${kid.id}/access`))?.status()).toBe(404);
	await carer.goto(`/kids/${kid.id}`);
	await carer.getByText('Leave this child', { exact: true }).click();
	await carer.getByRole('button', { name: `Yes, leave ${kid.name}` }).click();
	await carer.waitForURL('/');
	expect((await carer.goto(`/kids/${kid.id}`))?.status()).toBe(404);
	await careContext.close();
	expect(page).toBeTruthy();
});
