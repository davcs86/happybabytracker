import { expect, test } from '@playwright/test';
import { person, signIn } from './env';
import { addKid, signedInParent } from './hbt';

// Where people land (legacy hooks.server.ts:65-68, login.spec.ts "next is honoured", next.test.ts): the admin
// stays in their own pages, and a page asked for while signed out opens after sign-in.

test('the admin is sent from a parent’s page to the parents list', async ({ page }) => {
	await signIn(page, person);
	for (const path of ['/kids', '/kids/new', '/timeline', '/growth', '/account/notifications']) {
		await page.goto(path);
		await expect(page, path).toHaveURL('/admin/parents');
	}
	await page.goto('/account');
	await expect(page).toHaveURL('/account');
});

// kit v1.4.2 lets the harness sign its person in under a role of the tenant's choosing; until then the kit's own
// specs land the run's admin on '/', so '/' stays the admin's.
test.skip('the admin lands on the parents list after sign-in', async ({ page }) => {
	await signIn(page, person);
	await expect(page).toHaveURL('/admin/parents');
});

test('a page asked for while signed out opens after sign-in', async ({ page }) => {
	await page.goto('/admin/parents?show=invited');
	await expect(page).toHaveURL('/login');
	await page.getByLabel('Username').fill(person.username);
	await page.getByLabel('Password').fill(person.password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page).toHaveURL('/admin/parents?show=invited');
});

test('a reminder’s deep link opens its page after a parent signs in', async ({ page, browser }) => {
	const parent = await signedInParent(page);
	const kid = await addKid(page);
	const fresh = await browser.newContext();
	const other = await fresh.newPage();
	await other.goto(`/kids/${kid.id}/medication`);
	await expect(other).toHaveURL('/login');
	await other.getByLabel('Username').fill(parent.username);
	await other.getByLabel('Password').fill(parent.password);
	await other.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(other).toHaveURL(`/kids/${kid.id}/medication`);
	await fresh.close();
});
