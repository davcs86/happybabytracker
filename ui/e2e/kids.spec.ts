import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, expectFieldError, signedInParent } from './hbt';

// Adding, editing and deleting a child (legacy kids.spec.ts) against the real API.

test('home with no kids says "Add your first child"', async ({ page }) => {
	await signedInParent(page);
	await expect(page.getByRole('link', { name: 'Add your first child' })).toBeVisible();
	await expectAccessible(page);
});

test('create a child born early', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/kids/new');
	await page.getByRole('checkbox', { name: 'Born early?' }).check();
	await expect(page.getByLabel('Weeks')).toBeVisible();
	await expectAccessible(page);
	await page.getByLabel('Name', { exact: true }).fill('Ivo');
	await page.getByLabel('Birth date').fill('2026-09-15');
	await page.getByRole('radio', { name: 'Male', exact: true }).check();
	await page.getByLabel('Weeks').fill('34');
	await page.getByLabel(/^Extra days/).fill('5');
	await page.getByLabel('Time zone').selectOption('Europe/Madrid');
	await page.getByRole('button', { name: 'Add child' }).click();
	await page.waitForURL((u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new');
	const id = new URL(page.url()).pathname.split('/')[2];
	await page.goto(`/kids/${id}/settings`);
	await expect(page.getByRole('checkbox', { name: 'Born early?' })).toBeChecked();
	await expect(page.getByLabel('Weeks')).toHaveValue('34');
	await expect(page.getByLabel(/^Extra days/)).toHaveValue('5');
	await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Madrid');
	await expect(page.getByRole('radio', { name: 'Male', exact: true })).toBeChecked();
});

test('settings saves the full set; turning off "born early" clears the gestation', async ({
	page
}) => {
	await signedInParent(page);
	await page.goto('/kids/new');
	await page.getByRole('checkbox', { name: 'Born early?' }).check();
	await page.getByLabel('Name', { exact: true }).fill('Leo');
	await page.getByLabel('Birth date').fill('2026-03-01');
	await page.getByRole('radio', { name: 'Female', exact: true }).check();
	await page.getByLabel('Weeks').fill('35');
	await page.getByLabel(/^Extra days/).fill('0');
	await page.getByRole('button', { name: 'Add child' }).click();
	await page.waitForURL((u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new');
	const id = new URL(page.url()).pathname.split('/')[2];

	await page.goto(`/kids/${id}/settings`);
	await expect(page.getByRole('heading', { name: 'Edit details', level: 1 })).toBeVisible();
	await expectAccessible(page);
	await page.getByRole('checkbox', { name: 'Born early?' }).uncheck();
	await page.getByLabel('Name', { exact: true }).fill('Leonardo');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toHaveText('Saved');
	await page.reload();
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Leonardo');
	await expect(page.getByRole('checkbox', { name: 'Born early?' })).not.toBeChecked();
	await page.getByRole('checkbox', { name: 'Born early?' }).check();
	await expect(page.getByLabel('Weeks')).toHaveValue('');
});

test('delete needs the tick and the exact name', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page, { name: 'Mia', birthDate: '2026-05-01' });
	await page.goto(`/kids/${kid.id}/settings`);
	await page.getByText(`Delete all data for ${kid.name}…`, { exact: true }).click();
	const confirm = page.getByLabel(`Type ${kid.name} to confirm`);
	const remove = page.getByRole('button', { name: `Delete all data for ${kid.name}`, exact: true });
	await expect(remove).toBeDisabled();
	await page.getByRole('checkbox', { name: 'I understand this is permanent and immediate' }).check();
	await expect(remove).toBeEnabled();
	await confirm.fill(kid.name.toLowerCase());
	await remove.click();
	await expectFieldError(confirm, 'The name does not match');
	await expectAccessible(page);
	await confirm.fill(kid.name);
	await remove.click();
	await page.waitForURL('/');
	expect((await page.goto(`/kids/${kid.id}`))?.status()).toBe(404);
});
