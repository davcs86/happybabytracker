import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { formatAge, todayIn } from '../src/lib/format';
import { expectAccessible } from './accessible';
import {
	addKid,
	daysAgo,
	expectFieldError,
	expectLanding,
	expectNotFoundPage,
	logEntry,
	newKid,
	otherParent,
	pathOf,
	postRedirect,
	seenAgain,
	share,
	signedInParent,
	submit,
	untilHydrated
} from './hbt';

// Adding, editing and deleting a child (legacy kids.spec.ts) against the real API. The legacy stub's request log
// (the PATCH bodies) is read back through the settings page after a reload: what was stored is what it shows.

const ageOf = (kid: { birthDate: string; timeZone?: string }) =>
	formatAge(kid.birthDate, todayIn(kid.timeZone ?? 'UTC'));

// The header switcher opens a sheet; a click before hydration is the Choose a child page, so it retries.
async function openSwitcher(page: Page, current: string): Promise<Locator> {
	const sheet = page.getByRole('dialog', { name: 'Switch child' });
	await expect(async () => {
		await page.getByRole('link', { name: new RegExp(`^Child: ${current}\\s*[,.]`) }).click();
		await expect(sheet).toBeVisible({ timeout: 1000 });
	}).toPass();
	return sheet;
}

// The More entries sit in the More sheet on a phone and in the side navigation from 768 px.
async function moreEntries(page: Page): Promise<Locator> {
	const more = page.getByRole('button', { name: 'More', exact: true });
	if (!(await more.isVisible())) return page.getByRole('navigation', { name: 'Primary' });
	const sheet = page.getByRole('dialog', { name: 'More' });
	await expect(async () => {
		await more.click();
		await expect(sheet).toBeVisible({ timeout: 1000 });
	}).toPass();
	return sheet;
}
const entry = (entries: Locator, name: string) =>
	entries.getByRole('link', { name: new RegExp(`^\\s*${name}`) });

type KidForm = {
	name?: string;
	birthDate?: string;
	sex?: 'Female' | 'Male';
	early?: { weeks: string; days: string };
	timeZone?: string;
};

async function fillKid(page: Page, kid: KidForm) {
	if (kid.name !== undefined) await page.getByLabel('Name', { exact: true }).fill(kid.name);
	if (kid.birthDate !== undefined) await page.getByLabel('Birth date').fill(kid.birthDate);
	if (kid.sex) await page.getByRole('radio', { name: kid.sex, exact: true }).check();
	if (kid.early) {
		await page.getByRole('checkbox', { name: 'Born early?' }).check();
		await page.getByLabel('Weeks').fill(kid.early.weeks);
		await page.getByLabel(/^Extra days/).fill(kid.early.days);
	}
	if (kid.timeZone) await page.getByLabel('Time zone').selectOption(kid.timeZone);
}

const kidIdOf = (page: Page) => new URL(page.url()).pathname.split('/')[2];
const schedule = (page: Page) => page.getByLabel('Vaccination schedule', { exact: true });
const optionValues = (page: Page) =>
	schedule(page)
		.locator('option')
		.evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
// The API's shipped schedules (api/internal/vaccines/data): mx, uk and us, in the API's order.
const SHIPPED = ['mx', 'uk', 'us'];
const overdue = (page: Page) => page.getByLabel('Show a missed dose as overdue for (minutes)');
const OVERDUE_HINT =
	'From 5 to 1440 (24 hours). A missed dose leaves the home list after this time, or when the next dose of that course is due, whichever comes first.';
const NO_SCHEDULE = 'No vaccination schedule chosen yet.';
const CAPTION = /^Schedule: .+, .+$/;
const settingsOf = async (page: Page, id: string) => {
	await page.goto(`/kids/${id}/settings`);
	await untilHydrated(page.getByLabel('Name', { exact: true }));
};

/** Ana guards Mia and Ivy (her first and newest children); Cleo guards Leo, long past the milestone lists, and Ana
 * cares for him: as legacy's seeded people. */
async function family(page: Page, browser: Browser) {
	const cleo = await otherParent(browser, 'Cleo');
	const leo = await addKid(cleo.page, { name: 'Leo', birthDate: '2021-08-20', sex: 'Male' });
	const ana = await signedInParent(page, 'Ana');
	await share(cleo.page, leo.id, ana.username, 'Caregiver');
	await cleo.page.context().close();
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	return { ana, leo, mia };
}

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

test('the kid home shows name and age; only guardians get the profile and modules', async ({
	page,
	browser
}) => {
	const { leo, mia } = await family(page, browser);
	await page.goto('/');
	await expectLanding(page, { kid: mia });
	await expect(page.getByRole('main').getByText(ageOf(mia))).toBeVisible();
	let entries = await moreEntries(page);
	for (const [name, path] of [
		['Modules', 'modules'],
		['Child profile', 'profile'],
		['Milestones', 'milestones'],
		['Export PDF', 'export']
	]) {
		await expect(entry(entries, name)).toHaveAttribute('href', `/kids/${mia.id}/${path}`);
	}
	await expectAccessible(page);
	const sheet = await openSwitcher(page, mia.name);
	await sheet.getByRole('link', { name: new RegExp(`^${leo.name}`) }).click();
	await expect(page.getByRole('heading', { name: leo.name, level: 1 })).toBeVisible();
	await expect(page.getByRole('main').getByText(ageOf(leo))).toBeVisible();
	entries = await moreEntries(page);
	await expect(
		entries.getByRole('link', { name: /^\s*(Modules|Child profile|Settings)/ })
	).toHaveCount(0);
	// Leo is past the milestone lists, so his Milestones module is off and the entry is hidden.
	await expect(entry(entries, 'Milestones')).toHaveCount(0);
	await expect(entry(entries, 'Export PDF')).toHaveAttribute('href', `/kids/${leo.id}/export`);
	await expectAccessible(page);
});

test('the Switch child sheet stays open when the page under it loads its data again', async ({
	page
}) => {
	await signedInParent(page);
	const mia = await newKid(page, { name: 'Mia' });
	await newKid(page, { name: 'Leo' });
	await page.clock.install();
	await page.goto(`/kids/${mia.id}`);
	const sheet = await openSwitcher(page, mia.name);
	await logEntry(page, mia.id, 'diapers', { kind: 'wet' });
	await seenAgain(page);
	await expect(page.getByText('Diaper wet')).toBeVisible();
	await page.clock.runFor(1000);
	await expect(sheet).toBeVisible();
});

test('the Switch child sheet closes when the current child is chosen', async ({ page }) => {
	await signedInParent(page);
	const mia = await newKid(page, { name: 'Mia' });
	await logEntry(page, mia.id, 'diapers', { kind: 'wet' });
	for (const path of [
		`/kids/${mia.id}`,
		`/kids/${mia.id}/timeline?from=${todayIn('UTC')}&to=${todayIn('UTC')}`
	]) {
		await page.goto(path);
		const sheet = await openSwitcher(page, mia.name);
		await sheet.getByRole('link', { name: /^Mia/ }).click();
		await expect(sheet).toBeHidden();
	}
});

test('the Switch child sheet closes with Back', async ({ page }) => {
	await signedInParent(page);
	const mia = await newKid(page, { name: 'Mia' });
	await logEntry(page, mia.id, 'diapers', { kind: 'wet' });
	await page.goto(`/kids/${mia.id}/timeline`);
	const strip = page.getByRole('region', { name: 'Last 7 days' });
	await strip.getByRole('link', { name: /^Today: / }).click();
	await expect(page).toHaveURL(/[?&]from=/);
	const sheet = await openSwitcher(page, mia.name);
	await page.goBack();
	await expect(page).toHaveURL(`/kids/${mia.id}/timeline`);
	await expect(sheet).toBeHidden();

	await (await openSwitcher(page, mia.name)).getByRole('link', { name: 'Add a child' }).click();
	const add = page.getByRole('dialog', { name: 'Add a child' });
	await expect(add).toBeVisible();
	await page.goBack();
	await expect(add).toBeHidden();
	await expect(sheet).toBeHidden();
});

test('/ and a kid page are sent with Cache-Control: no-store', async ({ page }) => {
	await signedInParent(page);
	const mia = await addKid(page);
	for (const path of ['/', `/kids/${mia.id}`, `/kids/${mia.id}/settings`, `/kids/${mia.id}/profile`]) {
		const response = await page.request.get(path);
		expect(response.status(), path).toBe(200);
		expect(response.headers()['cache-control'], path).toBe('no-store');
	}
});

test('the last visited kid is remembered in hbt_kid and preselected on /', async ({
	page,
	browser
}) => {
	const { leo, mia } = await family(page, browser);
	await page.goto('/');
	const sheet = await openSwitcher(page, mia.name);
	await expect(sheet.getByRole('link', { name: new RegExp(`^${mia.name}`) })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await sheet.getByRole('link', { name: new RegExp(`^${leo.name}`) }).click();
	await expect(page).toHaveURL(new RegExp(`/kids/${leo.id}$`));
	await expect(page.getByRole('heading', { name: leo.name, level: 1 })).toBeVisible();
	await expectAccessible(page);
	const cookie = (await page.context().cookies()).find((c) => c.name === 'hbt_kid');
	// The harness serves plain http on localhost, where the cookie cannot be Secure (the image's origin is https).
	expect(cookie).toMatchObject({ value: leo.id, httpOnly: true, sameSite: 'Strict', path: '/' });
	const days = ((cookie?.expires ?? 0) - Date.now() / 1000) / 86400;
	expect(days).toBeGreaterThan(29.9);
	expect(days).toBeLessThanOrEqual(30);

	await page.goto('/');
	const again = await openSwitcher(page, leo.name);
	await expect(again.getByRole('link', { name: new RegExp(`^${leo.name}`) })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await expect(again.getByRole('link', { name: new RegExp(`^${mia.name}`) })).not.toHaveAttribute(
		'aria-current'
	);
});

test.describe('the time zone', () => {
	test.use({ timezoneId: 'Asia/Tokyo' });

	test('defaults to the device zone and stays editable', async ({ page }) => {
		await signedInParent(page);
		await page.goto('/kids/new');
		await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Tokyo');
		await page.getByLabel('Time zone').selectOption('America/Mexico_City');
		await expect(page.getByLabel('Time zone')).toHaveValue('America/Mexico_City');
	});
});

// Chromium reports ICU's Asia/Calcutta; Firefox and Safari report the current name.
const reportKolkata = (page: Page) =>
	page.addInitScript(() => {
		const resolved = Intl.DateTimeFormat.prototype.resolvedOptions;
		Intl.DateTimeFormat.prototype.resolvedOptions = function () {
			return { ...resolved.call(this), timeZone: 'Asia/Kolkata' };
		};
	});

test.describe('a device zone ICU lists only under an older name', () => {
	test.use({ timezoneId: 'Asia/Kolkata' });

	test('is added, selected and stored; the home page shows the age', async ({ page }) => {
		await reportKolkata(page);
		await signedInParent(page);
		await page.goto('/kids/new');
		await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
		await expectAccessible(page);
		await fillKid(page, { name: 'Anu', birthDate: '2026-09-01', sex: 'Female' });
		await page.getByRole('button', { name: 'Add child' }).click();
		await expect(page.getByRole('heading', { name: 'Anu', level: 1 })).toBeVisible();
		await page.goto('/');
		await expect(
			page.getByRole('main').getByText(formatAge('2026-09-01', todayIn('Asia/Kolkata')))
		).toBeVisible();
		await expectAccessible(page);
	});
});

/** A child stored in Asia/Kolkata by another browser that reports the current IANA name; then shared with page's
 * parent, who signs in here. */
async function kolkataKid(page: Page, browser: Browser) {
	// Not the calling test's options: the zone is the device's, read by the page's script.
	const context = await browser.newContext({ timezoneId: 'Asia/Kolkata', javaScriptEnabled: true });
	const other = await context.newPage();
	await reportKolkata(other);
	await signedInParent(other, 'Cleo');
	await other.goto('/kids/new');
	await expect(other.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
	await fillKid(other, { name: 'Anu', birthDate: '2026-09-01', sex: 'Female' });
	await other.getByRole('button', { name: 'Add child' }).click();
	await expect(other.getByRole('heading', { name: 'Anu', level: 1 })).toBeVisible();
	const id = kidIdOf(other);
	const ana = await signedInParent(page, 'Ana');
	await share(other, id, ana.username, 'Guardian');
	await context.close();
	return id;
}

test('settings keeps a stored zone missing from the ICU list selected', async ({ page, browser }) => {
	const id = await kolkataKid(page, browser);
	await settingsOf(page, id);
	await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
	await expectAccessible(page);
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toHaveText('Saved');
	await page.reload();
	await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
	await page.goto('/');
	await expect(
		page.getByRole('main').getByText(formatAge('2026-09-01', todayIn('Asia/Kolkata')))
	).toBeVisible();
});

test('create a child without "born early"', async ({ page }) => {
	await signedInParent(page);
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	await page.goto(`/kids/${mia.id}`);
	await page.waitForLoadState('networkidle');
	await (await openSwitcher(page, mia.name)).getByRole('link', { name: 'Add a child' }).click();
	await expect(page.getByRole('dialog', { name: 'Add a child' })).toBeVisible();
	await expect(page.getByLabel('Weeks')).toBeHidden();
	await expectAccessible(page);
	await fillKid(page, { name: '  Noa ', birthDate: '2026-10-01', sex: 'Female', timeZone: 'UTC' });
	await page.getByRole('button', { name: 'Add child' }).click();
	await expect(page.getByRole('heading', { name: 'Noa', level: 1 })).toBeVisible();
	await expect(
		page.getByRole('main').getByText(formatAge('2026-10-01', todayIn('UTC')))
	).toBeVisible();
	await expectAccessible(page);

	await entry(await moreEntries(page), 'Child profile').click();
	await page.getByRole('link', { name: 'Edit details' }).click();
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Noa');
	await expect(page.getByRole('checkbox', { name: 'Born early?' })).not.toBeChecked();
	await expect(page.getByLabel('Weeks')).toBeHidden();
	await expect(page.getByLabel('Time zone')).toHaveValue('UTC');
	await expectAccessible(page);
});

test('field errors from a 422 land on the right field', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/kids/new');
	await page.waitForLoadState('networkidle');
	const add = () => page.getByRole('button', { name: 'Add child' }).click();

	await fillKid(page, { name: '   ', birthDate: '2026-10-01', sex: 'Female', timeZone: 'UTC' });
	await add();
	await expectFieldError(page.getByLabel('Name', { exact: true }), 'Enter a name of 1 to 64 characters');
	await expectAccessible(page);

	await fillKid(page, { name: 'Noa', birthDate: '2999-01-01' });
	await add();
	await expectFieldError(page.getByLabel('Birth date'), 'Enter a birth date from 1900-01-01 to today');
	await expect(page.getByLabel('Name', { exact: true })).not.toHaveAttribute('aria-invalid');
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Noa');

	await page.goto('/kids/new');
	await page.waitForLoadState('networkidle');
	await fillKid(page, { name: 'Noa', birthDate: '2026-10-01', timeZone: 'UTC' });
	await add();
	await expectFieldError(page.getByRole('radiogroup', { name: 'Sex' }), 'Choose female or male');

	await fillKid(page, { sex: 'Female', early: { weeks: '21', days: '0' } });
	await add();
	await expectFieldError(page.getByLabel('Weeks'), 'Enter weeks from 22 to 44');

	await fillKid(page, { early: { weeks: '30', days: '7' } });
	await add();
	await expectFieldError(page.getByLabel(/^Extra days/), 'Enter days from 0 to 6');
	await expectAccessible(page);

	await fillKid(page, { early: { weeks: '30', days: '1' } });
	// Stands in for a zone the API cannot load: the select itself only offers real ones.
	await page.getByLabel('Time zone').evaluate((select: HTMLSelectElement) => {
		select.removeAttribute('name');
		const zone = Object.assign(document.createElement('input'), {
			type: 'hidden',
			name: 'time_zone',
			value: 'Mars/Olympus'
		});
		select.form?.append(zone);
	});
	await add();
	await expectFieldError(page.getByLabel('Time zone'), 'Choose a time zone from the list');
	await expectAccessible(page);
});

test('settings shows a 422 on its field', async ({ page }) => {
	await signedInParent(page);
	const mia = await addKid(page);
	await settingsOf(page, mia.id);
	await page.getByLabel('Birth date').fill('1899-12-31');
	await page.getByRole('button', { name: 'Save' }).click();
	await expectFieldError(page.getByLabel('Birth date'), 'Enter a birth date from 1900-01-01 to today');
	await expectAccessible(page);
});

test('a caregiver sees the kid without settings or access; direct visits are 404', async ({
	page,
	browser
}) => {
	const { leo } = await family(page, browser);
	await page.goto(`/kids/${leo.id}`);
	await expect(page.getByRole('heading', { name: leo.name, level: 1 })).toBeVisible();
	await expect(page.getByRole('link', { name: /Settings|Access/ })).toHaveCount(0);
	await expect(page.getByRole('button', { name: /Delete|Save/ })).toHaveCount(0);
	await expectAccessible(page);

	const UNKNOWN = '00000000-0000-0000-0000-000000000000';
	const forbidden = await expectNotFoundPage(page, `/kids/${leo.id}/settings`);
	await expectAccessible(page);
	const unknown = await expectNotFoundPage(page, `/kids/${UNKNOWN}/settings`);
	expect(forbidden).toBe(unknown);
	await expectNotFoundPage(page, `/kids/${leo.id}/access`);
	expect(await expectNotFoundPage(page, `/kids/${leo.id}/profile`)).toBe(unknown);
	await expectNotFoundPage(page, `/kids/${UNKNOWN}`);
	await expectNotFoundPage(page, '/kids/not.an.id');
});

test('settings offer None yet and exactly the shipped schedules; saving one shows on the Vaccines page', async ({
	page
}) => {
	await signedInParent(page);
	const ivy = await addKid(page);
	await settingsOf(page, ivy.id);
	await expect(schedule(page)).toHaveValue('');
	const values = await optionValues(page);
	expect(values[0]).toBe('');
	expect([...values.slice(1)].sort()).toEqual(SHIPPED);
	await expect(schedule(page).locator('option').first()).toHaveText('None yet');
	for (const option of await schedule(page).locator('option').all()) {
		if ((await option.getAttribute('value')) !== '')
			await expect(option).toHaveText(/^[^—]+ \([A-Za-z]+\)$/);
	}
	// What tells the choices apart fits, on a phone too; the hint has the full names.
	await page.setViewportSize({ width: 390, height: 844 });
	for (const select of [schedule(page), page.getByLabel('Growth chart source')]) {
		const [text, room] = await select.evaluate((e) => {
			const s = e as HTMLSelectElement;
			const ctx = document.createElement('canvas').getContext('2d')!;
			const style = getComputedStyle(s);
			ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			const widest = Math.max(...[...s.options].map((o) => ctx.measureText(o.text.trim()).width));
			return [
				widest,
				s.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
			];
		});
		expect(text).toBeLessThanOrEqual(room);
	}
	await expect(schedule(page)).toHaveAccessibleDescription(
		/United States — Centers for Disease Control and Prevention \(CDC\)/
	);
	await expect(page.getByLabel('Growth chart source').locator('option')).toHaveText([
		'WHO (2006, 2007)',
		'CDC (2000)'
	]);
	await expect(page.getByLabel('Growth chart source')).toHaveAccessibleDescription(
		/WHO Child Growth Standards \(2006\) and Growth Reference \(2007\)/
	);
	await expectAccessible(page);

	await schedule(page).selectOption('uk');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toHaveText('Saved');
	await page.goto(`/kids/${ivy.id}/vaccines`);
	await expect(page.getByText(CAPTION)).toBeVisible();
	await expect(page.getByText(NO_SCHEDULE)).toHaveCount(0);

	await settingsOf(page, ivy.id);
	await expect(schedule(page)).toHaveValue('uk');
	await schedule(page).selectOption('');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toHaveText('Saved');
	await page.goto(`/kids/${ivy.id}/vaccines`);
	await expect(page.getByText(NO_SCHEDULE)).toBeVisible();
	await settingsOf(page, ivy.id);
	await expect(schedule(page)).toHaveValue('');
});

test('a new child has no schedule and the Vaccines page asks to choose one', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/kids/new');
	await expect(schedule(page)).toHaveValue('');
	const values = await optionValues(page);
	expect([values[0], ...values.slice(1).sort()]).toEqual(['', ...SHIPPED]);
	await expectAccessible(page);
	await fillKid(page, { name: 'Noa', birthDate: '2026-08-01', sex: 'Female' });
	await page.getByRole('button', { name: 'Add child' }).click();
	await expect(page.getByRole('heading', { name: 'Noa', level: 1 })).toBeVisible();
	const id = kidIdOf(page);
	await settingsOf(page, id);
	await expect(schedule(page)).toHaveValue('');
	await page.goto(`/kids/${id}/vaccines`);
	await expect(page.getByText(NO_SCHEDULE)).toBeVisible();
	await expect(page.getByRole('link', { name: /Choose a schedule/ })).toBeVisible();
});

test('settings change the overdue minutes from 60 to 15 and read 15 back', async ({ page }) => {
	await signedInParent(page);
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01' });
	await settingsOf(page, mia.id);
	await expect(overdue(page)).toHaveValue('60');
	await expect(overdue(page)).toHaveAccessibleDescription(OVERDUE_HINT);
	await expectAccessible(page);

	await page.getByLabel('Name', { exact: true }).fill('Mia Rose');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expect(page.getByRole('status')).toHaveText('Saved');

	await overdue(page).fill('15');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expect(page.getByRole('status')).toHaveText('Saved');
	await expectAccessible(page);

	await settingsOf(page, mia.id);
	await expect(overdue(page)).toHaveValue('15');
	await page.getByLabel('Name', { exact: true }).fill('Mia');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expect(page.getByRole('status')).toHaveText('Saved');
	// A save that leaves the minutes alone keeps them.
	await settingsOf(page, mia.id);
	await expect(overdue(page)).toHaveValue('15');
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Mia');
});

test('settings refuse overdue minutes outside the range on the field and keep what was typed', async ({
	page
}) => {
	await signedInParent(page);
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01' });
	await settingsOf(page, mia.id);
	const message = 'Enter minutes from 5 to 1440';
	for (const text of ['4', '1441', '60.5', '']) {
		await overdue(page).fill(text);
		await submit(page.getByRole('button', { name: 'Save' }));
		await expectFieldError(overdue(page), message);
		await expect(overdue(page)).toHaveValue(text);
		await expectAccessible(page);
	}
	await settingsOf(page, mia.id);
	await expect(overdue(page)).toHaveValue('60');

	await overdue(page).fill('5');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expect(page.getByRole('status')).toHaveText('Saved');
	await settingsOf(page, mia.id);
	await expect(overdue(page)).toHaveValue('5');
});

test('settings change the tummy-time goal, refuse an off-step one, and the Today bar follows', async ({
	page
}) => {
	const goal = page.getByLabel('Daily tummy time goal (minutes)');
	await signedInParent(page);
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-09-01' });
	await settingsOf(page, mia.id);
	await expect(goal).toHaveValue('30');
	await expect(goal).toHaveAccessibleDescription(
		'WHO recommends at least 30 minutes a day for babies who aren’t crawling yet.'
	);

	await goal.fill('33');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expectFieldError(goal, 'Enter minutes from 5 to 120, in steps of 5');
	await expect(goal).toHaveValue('33');
	await expectAccessible(page);
	await settingsOf(page, mia.id);
	await expect(goal).toHaveValue('30');

	await goal.fill('45');
	await submit(page.getByRole('button', { name: 'Save' }));
	await expect(page.getByRole('status')).toHaveText('Saved');
	await settingsOf(page, mia.id);
	await expect(goal).toHaveValue('45');

	await page.goto(`/kids/${mia.id}`);
	// The kit's Progress is a native <progress>: its value is the attribute, not aria-valuenow.
	const bar = page.getByRole('progressbar', { name: 'Tummy time' });
	await expect(bar).toHaveAttribute('value', '0');
	await expect(bar).toHaveAttribute('aria-valuetext', '0 / 45 min');
	await expectAccessible(page);
});

test('a new child form does not offer the overdue minutes', async ({ page }) => {
	await signedInParent(page);
	await page.goto('/kids/new');
	await expect(overdue(page)).toHaveCount(0);
	await expect(page.getByText(OVERDUE_HINT)).toHaveCount(0);
});

const removeButton = (page: Page, name: string) =>
	page.getByRole('button', { name: `Delete all data for ${name}`, exact: true });
const openDelete = (page: Page, name: string) =>
	page.getByText(`Delete all data for ${name}…`, { exact: true }).click();
const tick = (page: Page) =>
	page.getByRole('checkbox', { name: 'I understand this is permanent and immediate' });

test.describe('without JavaScript', () => {
	// axe runs in the page, so these pages are checked by the JavaScript tests above.
	test.use({ javaScriptEnabled: false, timezoneId: 'Asia/Tokyo' });

	test('creating a child works; the zone stays UTC and the early fields follow the box', async ({
		page
	}) => {
		await signedInParent(page);
		await page.goto('/kids/new');
		await expect(page.getByLabel('Time zone')).toHaveValue('UTC');
		await expect(page.getByLabel('Weeks')).toBeHidden();
		await fillKid(page, {
			name: 'Zoe',
			birthDate: '2026-08-01',
			sex: 'Female',
			early: { weeks: '36', days: '0' }
		});
		await page.getByRole('button', { name: 'Add child' }).click();
		await expect(page.getByRole('heading', { name: 'Zoe', level: 1 })).toBeVisible();
		await page.goto('/');
		await expect(
			page.getByRole('main').getByText(formatAge('2026-08-01', todayIn('UTC')))
		).toBeVisible();
	});

	test('settings renders a stored zone missing from the ICU list as selected', async ({
		page,
		browser
	}) => {
		const id = await kolkataKid(page, browser);
		await page.goto(`/kids/${id}/settings`);
		await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Kolkata');
	});

	test('settings saves a schedule as a plain form post', async ({ page }) => {
		await signedInParent(page);
		const ivy = await addKid(page);
		await page.goto(`/kids/${ivy.id}/settings`);
		await schedule(page).selectOption('us');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toHaveText('Saved');
		await page.goto(`/kids/${ivy.id}/settings`);
		await expect(schedule(page)).toHaveValue('us');
		await page.goto(`/kids/${ivy.id}/vaccines`);
		await expect(page.getByText(CAPTION)).toBeVisible();
		expect(new URL(page.url()).pathname).toBe(`/kids/${ivy.id}/vaccines`);
	});

	test('settings save the overdue minutes as a plain form post and refuse a bad one', async ({
		page
	}) => {
		await signedInParent(page);
		const mia = await addKid(page);
		await page.goto(`/kids/${mia.id}/settings`);
		await overdue(page).fill('4');
		await submit(page.getByRole('button', { name: 'Save' }));
		await expectFieldError(overdue(page), 'Enter minutes from 5 to 1440');
		await expect(overdue(page)).toHaveValue('4');
		await page.goto(`/kids/${mia.id}/settings`);
		await expect(overdue(page)).toHaveValue('60');

		await overdue(page).fill('15');
		await submit(page.getByRole('button', { name: 'Save' }));
		await expect(page.getByRole('status')).toHaveText('Saved');
		await expect(overdue(page)).toHaveValue('15');
	});

	test('delete is a plain form post that still checks the name', async ({ page }) => {
		await signedInParent(page, 'Ana');
		const leo = await addKid(page, { name: 'Leo', birthDate: '2025-08-20' });
		const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01' });
		await page.goto(`/kids/${mia.id}/settings`);
		await openDelete(page, mia.name);
		const confirm = page.getByLabel(`Type ${mia.name} to confirm`);
		await tick(page).check();
		await confirm.fill('Nope');
		await removeButton(page, mia.name).click();
		await expectFieldError(confirm, 'The name does not match');
		await confirm.fill(mia.name);
		await removeButton(page, mia.name).click();
		await expectLanding(page, { kid: leo });
		await expect(page.getByRole('status')).toHaveText('Child deleted');
		expect((await page.goto(`/kids/${mia.id}`))?.status()).toBe(404);
	});

	test('a 422 lands on its field without JavaScript', async ({ page }) => {
		await signedInParent(page);
		await page.goto('/kids/new');
		await fillKid(page, { name: 'Zoe', birthDate: '2026-08-01' });
		await page.getByRole('button', { name: 'Add child' }).click();
		await expectFieldError(page.getByRole('radiogroup', { name: 'Sex' }), 'Choose female or male');
		await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Zoe');
	});
});

test('the delete list counts the entries and the people, and offers the PDF first', async ({
	page
}) => {
	await signedInParent(page);
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01' });
	for (const kind of ['Wet', 'Dirty']) {
		await page.goto(`/kids/${mia.id}/log/diapers`);
		await page.getByRole('radio', { name: kind, exact: true }).check();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await page.waitForURL(/\/timeline\?/);
	}
	await page.goto(`/kids/${mia.id}/settings`);
	await openDelete(page, mia.name);
	await expect(
		page.getByText(
			'2 logged entries: feeds, sleep, diapers, solids and pumping, including entries other people logged'
		)
	).toBeVisible();
	await expect(page.getByText('Access for 1 person', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Export a PDF first' })).toHaveAttribute(
		'href',
		`/kids/${mia.id}/export`
	);
	await expectAccessible(page);
});

test('no page of the app scrolls sideways at 360 px with the text at 200 %', async ({ page }) => {
	test.slow();
	await page.setViewportSize({ width: 360, height: 800 });
	await signedInParent(page);
	const kid = await newKid(page, {
		name: 'Maximiliana Alexandrina',
		birthDate: daysAgo(400),
		vaccineSchema: 'us'
	});
	const at = `/kids/${kid.id}`;
	await postRedirect(page, `${at}/log/sleep?/save`, { started_at: '', ended_at: '' });
	await postRedirect(page, `${at}/log/nursing?/save`, { side: 'left' });
	await postRedirect(page, `${at}/medication/new?/save`, {
		name: 'Calpol',
		dose: '2.5 ml',
		kind: 'none',
		active: 'on'
	});
	await page.goto(`${at}/vaccines`);
	const dismiss = await page
		.getByRole('main')
		.locator('a[href*="/vaccines/dismiss"]')
		.first()
		.evaluate((a) => (a as HTMLAnchorElement).href);
	const wide: Record<string, unknown> = {};
	for (const path of [
		'/kids/new',
		at,
		`${at}/timeline`,
		`${at}/growth`,
		`${at}/growth/new`,
		`${at}/medication`,
		`${at}/medication/new`,
		`${at}/milestones`,
		`${at}/vaccines`,
		`${at}/vaccines/new`,
		dismiss,
		`${at}/visits`,
		`${at}/visits/new`,
		`${at}/modules`,
		`${at}/profile`,
		`${at}/settings`,
		`${at}/access`,
		`${at}/export`,
		...['bottles', 'diapers', 'meals', 'nursing', 'pumping', 'sleep', 'symptoms', 'tummy'].map(
			(kind) => `${at}/log/${kind}`
		),
		'/account',
		'/account/notifications'
	]) {
		await page.goto(path);
		await page.waitForLoadState('networkidle');
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		const over = await page.evaluate(() => {
			const out = (el: Element) =>
				el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 0.5;
			const past = [...document.body.querySelectorAll('*')].filter(out);
			return {
				by: document.scrollingElement!.scrollWidth - innerWidth,
				past: past
					.filter((el) => !past.some((other) => other !== el && el.contains(other)))
					.map((el) => `${el.tagName} ${el.className} ${el.textContent!.trim().slice(0, 40)}`)
			};
		});
		if (over.by > 0) wide[path.replace(kid.id, ':kid')] = over;
	}
	expect(wide).toEqual({});
});

test('at 360 px and 200 % text titles and tabs keep their words whole, and buttons their card', async ({
	page,
	browser
}) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await signedInParent(page);
	const kid = await newKid(page);
	const dan = await otherParent(browser, 'Dan');
	await dan.page.context().close();
	await share(page, kid.id, dan.username, 'Guardian');
	const at = (path: string) => `/kids/${kid.id}/${path}`;
	const open = async (path: string) => {
		await page.goto(at(path));
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
	};
	/** The lines that each element's own text takes. */
	const lines = (els: Element[]) =>
		els.map((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
		});
	await open('timeline');
	expect(await page.locator('main h1').evaluateAll(lines)).toEqual([1]);
	await open('growth');
	const tabs = page.getByRole('navigation', { name: 'Measures' }).getByRole('link');
	expect(await tabs.evaluateAll(lines)).toEqual([1, 1, 1, 1]);
	await open('access');
	const row = page.getByRole('listitem').filter({ hasText: 'Dan' });
	const right = (await row.boundingBox())!.x + (await row.boundingBox())!.width;
	for (const button of await row.getByRole('button').all()) {
		const box = (await button.boundingBox())!;
		expect(box.x + box.width).toBeLessThanOrEqual(right + 0.5);
	}
	await page.goto(at('modules'));
	await page.getByLabel('Milestones').uncheck();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('main').getByRole('status')).toHaveText('Saved');
	await open('milestones');
	const card = (await page
		.locator('section', { has: page.locator('#off-heading') })
		.boundingBox())!;
	const button = (await page
		.getByRole('main')
		.getByRole('link', { name: 'Open modules' })
		.boundingBox())!;
	expect(button.x + button.width).toBeLessThan(card.x + card.width);
});

test('at 360 px and 200 % text the cards of Vaccines, Medication, Milestones and Visits keep their words whole and their buttons inside', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await signedInParent(page);
	const kid = await newKid(page, { birthDate: daysAgo(10), vaccineSchema: 'us' });
	const at = (path: string) => `/kids/${kid.id}/${path}`;
	await postRedirect(page, at('medication/new?/save'), {
		name: 'Vitamin D',
		dose: '1 drop',
		kind: 'none',
		active: 'on'
	});
	const courses = await (await page.request.get(at('medication'))).text();
	const medication = /medication\/([0-9a-f-]{36})"/.exec(courses)![1];
	const logged = await postRedirect(page, at('medication?/log'), { medication, amount: '1 drop' });
	const dose = /logged=([0-9a-f-]{36})/.exec(logged)![1];
	await postRedirect(page, at(`medication/doses/${dose}?/save`), {
		given_at: `${daysAgo(1)}T22:15`,
		given_at_original: '',
		amount: '1 drop',
		amount_original: '1 drop',
		note: '',
		note_original: ''
	});
	await postRedirect(page, at('visits/new?/save'), {
		kind: 'specialist',
		starts_at: `${daysAgo(-3)}T10:00`,
		duration_min: '30'
	});
	await page.goto(at('visits'));
	const visit = await pathOf(page.getByRole('link', { name: /^Specialist visit/ }));
	await postRedirect(page, `${visit}?/cancel`, {});

	/** What a card shows wrong: a word on two lines, and a button or a heading that leaves its card. */
	const faults = (cards: Element[]) =>
		cards.flatMap((card) => {
			const found: string[] = [];
			const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
			for (let text = walk.nextNode(); text; text = walk.nextNode()) {
				if (text.parentElement!.closest('.sr-only')) continue;
				for (const word of text.textContent!.matchAll(/\p{L}+/gu)) {
					const range = document.createRange();
					range.setStart(text, word.index);
					range.setEnd(text, word.index + word[0].length);
					const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
					if (lines.size > 1) found.push(word[0]);
				}
			}
			const right = card.getBoundingClientRect().right;
			for (const button of card.querySelectorAll('a, button'))
				if (button.getBoundingClientRect().right > right + 0.5)
					found.push(button.textContent!.trim());
			for (const heading of card.querySelectorAll('h3')) {
				const range = document.createRange();
				range.selectNodeContents(heading);
				if (heading.checkVisibility() && range.getBoundingClientRect().right > right + 0.5)
					found.push(heading.textContent!.trim());
			}
			return found;
		});
	const main = page.getByRole('main');
	for (const [path, shown] of [
		['vaccines', main.getByRole('link', { name: 'Record birth vaccines' })],
		['medication', main.getByRole('button', { name: 'Log dose now of Vitamin D' })],
		['milestones', main.getByRole('heading', { name: 'Language/Communication' }).first()],
		['visits', main.getByText('Cancelled', { exact: true })]
	] as const) {
		await page.goto(at(path));
		await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
		await expect(shown).toBeVisible();
		expect
			.soft(await page.locator('main :is(h1, li, section)').evaluateAll(faults), path)
			.toEqual([]);
	}
});
