import { expect, test } from '@playwright/test';
import { expectAccessible } from './accessible';
import { addKid, signedInParent } from './hbt';

// Every page a parent reaches renders through the adapter against the real API, with its one h1 and no axe
// violation: the legacy page specs' first assertion, before each one's own flows.

test('a parent who redeems an invite lands on Welcome, then adds a child and reaches every page', async ({
	page
}) => {
	test.slow();
	const parent = await signedInParent(page, 'Pat');
	await expect(page).toHaveURL('/');
	await expect(page.getByRole('heading', { level: 1, name: 'Welcome, Pat' })).toBeVisible();
	await expectAccessible(page);

	const kid = await addKid(page);
	const pages: [string, string | RegExp][] = [
		[`/kids/${kid.id}`, kid.name],
		[`/kids/${kid.id}/timeline`, /Timeline/],
		[`/kids/${kid.id}/growth`, /Growth/],
		[`/kids/${kid.id}/growth/new`, 'Add a measurement'],
		[`/kids/${kid.id}/vaccines`, /Vaccines/],
		[`/kids/${kid.id}/vaccines/new`, 'Record a vaccination'],
		[`/kids/${kid.id}/medication`, /Medication/],
		[`/kids/${kid.id}/medication/new`, 'Add a course'],
		[`/kids/${kid.id}/visits`, 'Medical visits'],
		[`/kids/${kid.id}/visits/new`, /visit/i],
		[`/kids/${kid.id}/milestones`, /Milestones/],
		[`/kids/${kid.id}/milestones/new`, /milestone/i],
		[`/kids/${kid.id}/export`, /Export/],
		[`/kids/${kid.id}/profile`, /profile/i],
		[`/kids/${kid.id}/access`, /Access/],
		[`/kids/${kid.id}/settings`, /details/i],
		[`/kids/${kid.id}/modules`, /Modules/],
		[`/kids/${kid.id}/log/bottles`, /bottle/i],
		['/kids', /child/i],
		['/account', 'Account'],
		['/account/notifications', 'Notifications'],
		['/account/profile', 'Details'],
		['/account/sessions', 'Signed-in devices']
	];
	for (const [path, heading] of pages) {
		const response = await page.goto(path);
		expect(response?.status(), path).toBe(200);
		await expect(page.getByRole('heading', { level: 1 }), path).toHaveCount(1);
		await expect(page.getByRole('heading', { level: 1 }), path).toHaveText(heading);
		await expectAccessible(page);
	}
	expect(parent.username).toBeTruthy();
});

test('Home, Timeline and Growth go to the current child', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto('/timeline');
	await expect(page).toHaveURL(`/kids/${kid.id}/timeline`);
	await page.goto('/growth');
	await expect(page).toHaveURL(new RegExp(`/kids/${kid.id}/growth`));
	await page.goto('/');
	await expect(page).toHaveURL(`/kids/${kid.id}`);
});

test('an unknown child and another parent’s child are the same 404', async ({ page, browser }) => {
	await signedInParent(page);
	const theirs = await browser.newContext();
	const other = await theirs.newPage();
	await signedInParent(other);
	const kid = await addKid(other);
	await theirs.close();
	const unknown = await page.goto('/kids/00000000-0000-0000-0000-000000000000');
	const ungranted = await page.goto(`/kids/${kid.id}`);
	expect(unknown?.status()).toBe(404);
	expect(ungranted?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
	await expect(page.getByText(kid.name)).toHaveCount(0);
});
