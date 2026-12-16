import { expect, test, type Locator, type Page } from '@playwright/test';
import { formatAge, todayIn } from '../src/lib/format';
import { expectAccessible } from './accessible';
import { addKid, expectNotFoundPage, otherParent, share, signedInParent } from './hbt';

// The child profile (legacy profile.spec.ts) against the real API: Cleo guards Leo, born early, and Ana cares for him.

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

const LEO = { name: 'Leo', birthDate: '2024-08-20', timeZone: 'America/Mexico_City' };

/** Cleo's child Leo, born at 35 weeks 2 days, shared with Ana as a caregiver. */
async function cleoAndLeo(page: Page, browser: import('@playwright/test').Browser) {
	const ana = await otherParent(browser, 'Ana');
	await signedInParent(page, 'Cleo');
	await page.goto('/kids/new');
	await page.getByLabel('Name', { exact: true }).fill(LEO.name);
	await page.getByLabel('Birth date').fill(LEO.birthDate);
	await page.getByRole('radio', { name: 'Male', exact: true }).check();
	await page.getByRole('checkbox', { name: 'Born early?' }).check();
	await page.getByLabel('Weeks').fill('35');
	await page.getByLabel(/^Extra days/).fill('2');
	await page.getByLabel('Time zone').selectOption(LEO.timeZone);
	await page.getByRole('button', { name: 'Add child' }).click();
	await page.waitForURL((u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new');
	const id = new URL(page.url()).pathname.split('/')[2];
	await share(page, id, ana.username, 'Caregiver');
	return { ana, leo: { ...LEO, id } };
}

// A form link opens a sheet once the page has hydrated; a click before that loads the page, so load again.
async function openSheet(page: Page, from: string, link: (page: Page) => Locator, name: string) {
	const sheet = page.getByRole('dialog', { name }).and(page.locator('[data-state="open"]'));
	await expect(async () => {
		await page.goto(from);
		await link(page).click();
		await expect(sheet).toBeVisible({ timeout: 1500 });
	}).toPass();
	return sheet;
}

test('a guardian sees the details, the settings, the people and the delete entry', async ({
	page,
	browser
}) => {
	const { ana, leo } = await cleoAndLeo(page, browser);
	await ana.page.context().close();
	await page.goto(`/kids/${leo.id}/profile`);
	await expect(page.getByRole('heading', { name: 'Child profile', level: 1 })).toBeVisible();
	await expect(
		page.getByText(formatAge(leo.birthDate, todayIn(leo.timeZone))).last()
	).toBeVisible();

	const details = region(page, 'Details');
	for (const text of ['Leo', 'August 20, 2024', '35 weeks 2 days', 'Male', leo.timeZone]) {
		await expect(details.getByText(text, { exact: true })).toBeVisible();
	}
	await expect(details.getByRole('link', { name: 'Edit details' })).toHaveAttribute(
		'href',
		`/kids/${leo.id}/settings`
	);

	const settings = region(page, `Settings for ${leo.name}`);
	await expect(settings.getByRole('link')).toHaveText([
		/^Trackers/,
		/^Growth chart source/,
		/^Vaccination schedule/,
		/^Show a missed dose as overdue for \(minutes\)/
	]);
	await expect(settings.getByRole('link', { name: /^Trackers/ })).toHaveAttribute(
		'href',
		`/kids/${leo.id}/modules`
	);
	await expect(settings.getByRole('link', { name: /^Growth chart source/ })).toHaveAttribute(
		'href',
		`/kids/${leo.id}/settings#kid-growth_source`
	);
	await expect(settings.getByText('60 minutes')).toBeVisible();

	const people = region(page, 'People with access');
	const row = (name: string) => people.getByRole('listitem').filter({ hasText: name });
	await expect(people.getByRole('listitem')).toHaveCount(2);
	await expect(row('Cleo')).toContainText('Guardian');
	await expect(row('Cleo')).toContainText('You');
	await expect(row('Ana')).toContainText('Caregiver');
	await expect(people.getByRole('button')).toHaveCount(0);
	await expect(people.getByRole('link', { name: 'Manage access' })).toHaveAttribute(
		'href',
		`/kids/${leo.id}/access`
	);

	const remove = region(page, `Delete all data for ${leo.name}`);
	await expect(
		remove.getByRole('link', { name: `Delete all data for ${leo.name}…` })
	).toHaveAttribute('href', `/kids/${leo.id}/settings#delete`);
	await expectAccessible(page);
});

test('a child not born early has no weeks at birth row', async ({ page }) => {
	await signedInParent(page, 'Ana');
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	await page.goto(`/kids/${mia.id}/profile`);
	await expect(region(page, 'Details').getByText('Female', { exact: true })).toBeVisible();
	await expect(region(page, 'Details').getByText('Weeks at birth', { exact: true })).toHaveCount(0);
	await expectAccessible(page);
});

test('Edit details and Manage access open sheets, and Delete leads to the settings page', async ({
	page,
	browser
}) => {
	const { ana, leo } = await cleoAndLeo(page, browser);
	await ana.page.context().close();
	const profile = `/kids/${leo.id}/profile`;
	const details = await openSheet(
		page,
		profile,
		(p) => p.getByRole('link', { name: 'Edit details' }),
		'Edit details'
	);
	await expect(page).toHaveURL(`/kids/${leo.id}/settings`);
	await details.getByRole('button', { name: 'Cancel' }).click();
	await expect(details).toBeHidden();
	await expect(page).toHaveURL(profile);

	await page.getByRole('link', { name: 'Manage access' }).click();
	await expect(page.getByRole('dialog', { name: 'Access' })).toBeVisible();
	await expect(page).toHaveURL(`/kids/${leo.id}/access`);

	await page.goto(profile);
	await page.getByRole('link', { name: `Delete all data for ${leo.name}…` }).click();
	await expect(page).toHaveURL(`/kids/${leo.id}/settings#delete`);
	await expect(page.getByText(`Delete all data for ${leo.name}…`, { exact: true })).toBeVisible();
});

test('a caregiver gets the same 404 page as for an unknown child', async ({ page, browser }) => {
	const { ana, leo } = await cleoAndLeo(page, browser);
	const unknown = await expectNotFoundPage(ana.page, '/kids/00000000-0000-0000-0000-000000000000/profile');
	await expectAccessible(ana.page);
	expect(await expectNotFoundPage(ana.page, `/kids/${leo.id}/profile`)).toBe(unknown);
	await ana.page.context().close();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the page and its links work', async ({ page, browser }) => {
		const { ana, leo } = await cleoAndLeo(page, browser);
		await ana.page.context().close();
		await page.goto(`/kids/${leo.id}/profile`);
		await expect(page.getByRole('heading', { name: 'Child profile', level: 1 })).toBeVisible();
		await page.getByRole('link', { name: 'Manage access' }).click();
		await expect(page.getByRole('heading', { name: 'Access', level: 1 })).toBeVisible();
	});
});
