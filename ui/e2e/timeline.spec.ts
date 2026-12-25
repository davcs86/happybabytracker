import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { DEFAULT_VISIT_DURATION_MIN } from '../src/lib/constants';
import { dayHeading, inSentence, when } from '../src/lib/dates';
import { todayIn } from '../src/lib/format';
import { weekDates } from '../src/lib/timeline';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import {
	addKid,
	expectFieldError,
	expectNotFoundPage,
	logEntry,
	openSheet,
	overflows,
	pathOf,
	pageAs,
	parentsTest as test,
	postRedirect,
	setModules,
	setUnits,
	share,
	signedInParent,
	untilHydrated,
	type SharedParent
} from './hbt';

// The timeline (legacy timeline.spec.ts) against the real API. The legacy tests seeded the stub's rows; here each test
// makes its own child and logs its entries through the forms' plain posts (`logEntry`), so the timeline reads what the
// API stored. Ana, Cleo and Dan are made once per worker (`parentsTest`); a test that changes the parent's units makes its own.

// The day headings only: the strip and the running cards have their own level-2 headings.
const dayHeadings = (page: Page) =>
	page.getByRole('heading', {
		level: 2,
		name: /^(Today|Yesterday|\d{1,2} [A-Z][a-z]{2}( \d{4})?)$/
	});
const heading = (date: string) => dayHeading(date, new Date(), 'UTC');

const MS_PER_MINUTE = 60_000;
const DAY1 = '2026-10-14';
const DAY2 = '2026-10-15';
const RANGE = `from=${DAY1}&to=${DAY2}`;
const PAGE_SIZE = 50;
// A whole minute that many minutes ago, as the form's datetime-local takes it for a child in UTC.
const minutesAgo = (m: number) =>
	instantToLocalInput(
		new Date(
			Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE - m * MS_PER_MINUTE
		).toISOString(),
		'UTC'
	);

const timelineUrl = (kid: string, query = '') => `/kids/${kid}/timeline?${query}`;

// Six entries on two days, one of each tracker, with a note on the bottle.
async function seedTwoDays(page: Page, kid: string) {
	await logEntry(page, kid, 'bottles', {
		at: `${DAY1}T09:05`,
		contents: ['breast_milk', 'formula'],
		volume: '120',
		volume_unit: 'ml',
		note: 'woke hungry'
	});
	await logEntry(page, kid, 'diapers', { at: `${DAY1}T11:30`, kind: 'wet' });
	await logEntry(page, kid, 'sleep', { started_at: `${DAY1}T13:05`, ended_at: `${DAY1}T14:40` });
	await logEntry(page, kid, 'nursing', {
		started_at: `${DAY2}T08:00`,
		ended_at: `${DAY2}T08:25`,
		left_minutes: '8',
		right_minutes: '5'
	});
	await logEntry(page, kid, 'pumping', {
		started_at: `${DAY2}T10:00`,
		duration_minutes: '20',
		volume: '90',
		volume_unit: 'ml',
		side: 'both'
	});
	await logEntry(page, kid, 'meals', { at: `${DAY2}T12:15`, what: 'pear', reaction: 'liked it' });
}

const day = (page: Page, date: string) => page.getByRole('region', { name: heading(date) });
const entries = (page: Page, date: string) =>
	day(page, date).getByRole('list', { name: 'Entries' }).getByRole('listitem');
// A row's accessible name is its timeline line, with the note after it.
const entryNames = (page: Page, date: string) =>
	entries(page, date)
		.getByRole('link')
		.evaluateAll((links) => links.map((a) => a.getAttribute('aria-label')));
const link = (page: Page, name: string | RegExp) => page.getByRole('link', { name });
const totals = (page: Page, date: string) =>
	day(page, date).getByRole('list', { name: 'Totals' }).getByRole('listitem');
const show = (page: Page) => page.getByRole('button', { name: 'Show', exact: true }).click();
const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });

/** A child of Cleo's in Madrid that Ana sees as caregiver. */
async function caredKid(browser: Browser, cleo: SharedParent, ana: SharedParent) {
	const page = await pageAs(browser, cleo);
	const kid = await addKid(page, {
		name: 'Leo',
		birthDate: '2026-01-10',
		timeZone: 'Europe/Madrid'
	});
	await share(page, kid.id, ana.username, 'Caregiver');
	return { kid, page };
}

// A sick visit and a cancelled dental visit around a diaper, on DAY1; the visits' pages, from the timeline.
async function seedVisits(page: Page, kid: string) {
	for (const [kind, at] of [
		['sick', `${DAY1}T10:00`],
		['dental', `${DAY1}T15:00`]
	]) {
		await postRedirect(page, `/kids/${kid}/visits/new?/save`, {
			kind,
			starts_at: at,
			duration_min: String(DEFAULT_VISIT_DURATION_MIN)
		});
	}
	await logEntry(page, kid, 'diapers', { at: `${DAY1}T11:30`, kind: 'wet' });
	await page.goto(timelineUrl(kid, `from=${DAY1}&to=${DAY1}`));
	const sick = await pathOf(link(page, SICK));
	const dental = await pathOf(link(page, /^15:00\s*Dental visit/));
	await page.goto(dental);
	await page.getByRole('button', { name: 'Cancel visit' }).click();
	await expect(page.getByRole('button', { name: 'Restore visit' })).toBeVisible();
	return { sick, dental };
}
// A visit row has no aria-label: its name is its visible text, clock first.
const SICK = /^10:00\s*Sick visit$/;
const DENTAL = /^15:00\s*Dental visit\s*Cancelled$/;

// One more diaper than a page holds, on one day.
const PAGE_DAY = '2026-10-10';
async function seedMoreThanAPage(page: Page, kid: string) {
	for (let i = 0; i <= PAGE_SIZE; i++) {
		const at = new Date(Date.parse(`${PAGE_DAY}T06:00:00Z`) + i * MS_PER_MINUTE);
		await logEntry(page, kid, 'diapers', {
			at: instantToLocalInput(at.toISOString(), 'UTC'),
			kind: 'wet'
		});
	}
}
// Resolved targets: the raw href is relative before hydration and absolute after it.
const rowLinks = async (page: Page) =>
	page
		.locator('a[href*="/log/diapers/"]')
		.evaluateAll((a) => a.map((e) => (e as HTMLAnchorElement).href));

async function pageThroughOlder(page: Page) {
	const kid = await addKid(page);
	await seedMoreThanAPage(page, kid.id);
	await page.goto(timelineUrl(kid.id, `from=${PAGE_DAY}&to=${PAGE_DAY}`));
	const first = await rowLinks(page);
	expect(first).toHaveLength(PAGE_SIZE);
	await expect(page.getByRole('link', { name: 'Back to newest' })).toHaveCount(0);
	await expect(totals(page, PAGE_DAY)).toHaveText(['Diapers 51 (51 wet)']);

	await page.getByRole('link', { name: 'Older' }).click();
	await expect(page).toHaveURL(/cursor=/);
	await expect(page.getByRole('link', { name: 'Older' })).toHaveCount(0);
	await expect.poll(() => rowLinks(page)).toHaveLength(1);
	const second = await rowLinks(page);
	expect(first).not.toContain(second[0]);
	await expect(page.getByLabel('From', { exact: true })).toHaveValue(PAGE_DAY);
	await expect(entries(page, PAGE_DAY).first().getByRole('link')).toHaveAccessibleName(
		'06:00 Diaper wet'
	);

	await page.getByRole('link', { name: 'Back to newest' }).click();
	await expect(page).not.toHaveURL(/cursor=/);
	await expect.poll(() => rowLinks(page)).toEqual(first);
}

// A fever, a cough and an other symptom, with a diaper between them, on one day.
async function seedSymptoms(page: Page, kid: string) {
	await logEntry(page, kid, 'symptoms', {
		at: `${DAY1}T09:12`,
		symptom: 'fever',
		temperature: '38.4',
		temperature_unit: 'c',
		method: 'ear'
	});
	await logEntry(page, kid, 'symptoms', {
		at: `${DAY1}T10:30`,
		symptom: 'cough',
		severity: 'moderate',
		note: 'at night'
	});
	await logEntry(page, kid, 'diapers', { at: `${DAY1}T11:30`, kind: 'wet' });
	await logEntry(page, kid, 'symptoms', {
		at: `${DAY1}T12:00`,
		symptom: 'other',
		other_text: 'hiccups'
	});
}

test.describe('as Ana', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('six entries on two days sit under two headings, newest first, with their day totals', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedTwoDays(page, kid.id);
		const response = await page.goto(timelineUrl(kid.id, RANGE));
		expect(response?.headers()['cache-control']).toBe('no-store');
		await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();

		await expect(dayHeadings(page)).toHaveText([heading(DAY2), heading(DAY1)]);
		await expect
			.poll(() => entryNames(page, DAY2))
			.toEqual([
				'12:15 Solids: pear · liked it',
				'10:00 Pumping 20 min, 90 ml (both)',
				'08:00 Nursing L 8 min · R 5 min'
			]);
		await expect
			.poll(() => entryNames(page, DAY1))
			.toEqual([
				'13:05 Sleep 13:05–14:40 (1 h 35 min)',
				'11:30 Diaper wet',
				'09:05 Bottle 120 ml, breast milk + formula woke hungry'
			]);
		await expect(totals(page, DAY2)).toHaveText(['Nursing 1 · 13 min']);
		await expect(totals(page, DAY1)).toHaveText([
			'Bottles 1 · 120 ml',
			'Diapers 1 (1 wet)',
			'Sleep 1 h 35 min'
		]);
		await expect(page.getByRole('link', { name: /^09:05 Bottle/ })).toHaveAttribute(
			'href',
			new RegExp(`^/kids/${kid.id}/log/bottles/[^/]+$`)
		);
		await expect(page.getByRole('link', { name: 'Log something' })).toHaveAttribute(
			'href',
			`/kids/${kid.id}`
		);
		await expect(page.getByRole('link', { name: 'Older' })).toHaveCount(0);
		expect(await overflows(page)).toBe(false);
		await expectAccessible(page);
	});

	test('the filter form shows the kid’s dates and every tracker, none pressed', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(timelineUrl(kid.id, RANGE));
		await expect(page.getByLabel('From', { exact: true })).toHaveValue(DAY1);
		await expect(page.getByLabel('To', { exact: true })).toHaveValue(DAY2);
		for (const name of [
			'Bottle',
			'Nursing',
			'Pumping',
			'Sleep',
			'Diaper',
			'Solids',
			'Symptoms',
			'Visits'
		]) {
			await expect(box(page, name)).not.toBeChecked();
		}
		await expect(page.getByText('Nothing logged in this range')).toBeVisible();
		await expectAccessible(page);
	});

	test('the default range is the strip’s seven days, ending on the kid’s today', async ({
		page
	}) => {
		const kid = await addKid(page);
		await logEntry(page, kid.id, 'diapers', { kind: 'dirty' });
		const threeDaysAgo = minutesAgo(3 * 24 * 60);
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at: threeDaysAgo });
		await page.goto(`/kids/${kid.id}/timeline`);
		const today = todayIn('UTC');
		await expect(page.getByLabel('From', { exact: true })).toHaveValue(weekDates(today)[0]);
		await expect(page.getByLabel('To', { exact: true })).toHaveValue(today);
		await expect
			.poll(() => entryNames(page, today))
			.toEqual([expect.stringMatching(/Diaper dirty$/)]);
		await expect(link(page, /Diaper wet/)).toBeVisible();
	});

	test('pressing one tracker lists it alone, and releasing it brings the rest back', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedTwoDays(page, kid.id);
		await page.goto(timelineUrl(kid.id, RANGE));
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await expect(link(page, /Bottle 120 ml/)).toBeVisible();

		await box(page, 'Diaper').check();
		await show(page);
		await page.waitForURL(/types=diaper$/);
		await expect(box(page, 'Diaper')).toBeChecked();
		await expect(box(page, 'Sleep')).not.toBeChecked();
		await expect(link(page, /Bottle 120 ml/)).toHaveCount(0);
		await expect(link(page, '11:30 Diaper wet')).toBeVisible();
		await expect(totals(page, DAY1)).toHaveText(['Diapers 1 (1 wet)']);

		await box(page, 'Diaper').uncheck();
		await show(page);
		await expect(link(page, /Bottle 120 ml/)).toBeVisible();
		await expect(page).not.toHaveURL(/types=/);
		await expect(totals(page, DAY1).first()).toHaveText('Bottles 1 · 120 ml');
	});

	test('a switched-off module’s entries stay hidden until its chip is pressed', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedTwoDays(page, kid.id);
		await setModules(page, kid.id, { Bottle: false });
		await page.goto(timelineUrl(kid.id, RANGE));
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await expect(link(page, /Bottle 120 ml/)).toHaveCount(0);
		await expect(link(page, '11:30 Diaper wet')).toBeVisible();
		await expect(totals(page, DAY1)).toHaveText(['Diapers 1 (1 wet)', 'Sleep 1 h 35 min']);

		await box(page, 'Bottle').check();
		await show(page);
		await expect(link(page, '09:05 Bottle 120 ml')).toBeVisible();
		await expect(link(page, '11:30 Diaper wet')).toHaveCount(0);
		await expect(totals(page, DAY1)).toHaveText(['Bottles 1 · 120 ml']);
	});

	test('a visit is a row of its day, Cancelled when it is, and opens the visit page', async ({
		page
	}) => {
		const kid = await addKid(page);
		const { sick, dental } = await seedVisits(page, kid.id);
		await page.goto(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}`));
		const rows = entries(page, DAY1).getByRole('link');
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(0)).toHaveAccessibleName(DENTAL);
		await expect(rows.nth(1)).toHaveAccessibleName('11:30 Diaper wet');
		await expect(rows.nth(2)).toHaveAccessibleName(SICK);
		await expect(rows.nth(0)).toHaveAttribute('href', dental);
		expect(dental).toMatch(new RegExp(`^/kids/${kid.id}/visits/[^/]+$`));
		await expect(rows.nth(0)).not.toHaveAttribute('data-drawer');
		await expect(totals(page, DAY1)).toHaveText(['Diapers 1 (1 wet)']);
		await expectAccessible(page);

		await untilHydrated(page.getByLabel('From', { exact: true }));
		await link(page, SICK).click();
		await expect(page).toHaveURL(sick);
		await expect(page.getByRole('heading', { level: 1, name: 'Sick visit' })).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
	});

	test('the Visits chip narrows the timeline to visits, and another chip hides them', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedVisits(page, kid.id);
		await page.goto(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}&types=visit`));
		await expect(box(page, 'Visits')).toBeChecked();
		await expect(box(page, 'Diaper')).not.toBeChecked();
		await expect(entries(page, DAY1)).toHaveCount(2);
		await expect(link(page, '11:30 Diaper wet')).toHaveCount(0);

		await untilHydrated(page.getByLabel('From', { exact: true }));
		await box(page, 'Visits').uncheck();
		await box(page, 'Diaper').check();
		await show(page);
		await page.waitForURL(/types=diaper/);
		await expect(page).not.toHaveURL(/types=visit/);
		await expect(link(page, '11:30 Diaper wet')).toBeVisible();
		await expect(link(page, SICK)).toHaveCount(0);
		await expect(link(page, DENTAL)).toHaveCount(0);
	});

	test('with Medical visits off, visits stay hidden until the Visits chip is pressed', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedVisits(page, kid.id);
		await setModules(page, kid.id, { 'Medical visits': false });
		await page.goto(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}`));
		await expect(link(page, '11:30 Diaper wet')).toBeVisible();
		await expect(link(page, SICK)).toHaveCount(0);
		await expectAccessible(page);

		await untilHydrated(page.getByLabel('From', { exact: true }));
		await box(page, 'Visits').check();
		await show(page);
		await expect(link(page, SICK)).toBeVisible();
		await expect(link(page, DENTAL)).toBeVisible();
		await expect(link(page, '11:30 Diaper wet')).toHaveCount(0);
	});

	test('Older reaches the second page without repeating an entry, Back to newest returns', async ({
		page
	}) => {
		await pageThroughOlder(page);
	});

	test('Older carries a narrowed filter to the next page', async ({ page }) => {
		const kid = await addKid(page);
		await seedMoreThanAPage(page, kid.id);
		await logEntry(page, kid.id, 'bottles', {
			at: `${PAGE_DAY}T05:00`,
			contents: ['formula'],
			volume: '60',
			volume_unit: 'ml'
		});
		await page.goto(timelineUrl(kid.id, `from=${PAGE_DAY}&to=${PAGE_DAY}`));
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await box(page, 'Diaper').check();
		await show(page);
		await page.waitForURL(/types=/);
		await page.getByRole('link', { name: 'Older' }).click();
		await expect(page).toHaveURL(/cursor=/);
		await expect(page).toHaveURL(/types=diaper/);
		await expect(page).not.toHaveURL(/types=bottle/);
		await expect(box(page, 'Bottle')).not.toBeChecked();
		await expect.poll(() => rowLinks(page)).toHaveLength(1);
		await expect(link(page, /Bottle 60 ml/)).toHaveCount(0);
	});

	test('an invalid date, a reversed range and a long range show a message on the field', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedTwoDays(page, kid.id);
		await page.goto(timelineUrl(kid.id, 'from=garbage&to=2026-10-15'));
		await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
		await expectFieldError(page.getByLabel('From', { exact: true }), 'Enter a valid date');
		await expect(page.getByLabel('To', { exact: true })).not.toHaveAttribute(
			'aria-invalid',
			'true'
		);
		await expect(page.getByRole('list', { name: 'Entries' })).toHaveCount(0);
		await expectAccessible(page);

		await page.goto(timelineUrl(kid.id, 'from=2026-10-15&to=2026-10-14'));
		await expectFieldError(
			page.getByLabel('To', { exact: true }),
			'The end date is before the start date'
		);
		await expectAccessible(page);

		await page.goto(timelineUrl(kid.id, 'from=2026-01-01&to=2026-06-01'));
		await expectFieldError(page.getByLabel('To', { exact: true }), 'Pick at most 93 days');

		await page.goto(timelineUrl(kid.id, 'from=2026-10-13&to=2026-10-13&types=nope'));
		await expect(page.getByText('Nothing logged in this range')).toBeVisible();
	});

	test('an invalid cursor shows a message and a way back, not an error page', async ({ page }) => {
		const kid = await addKid(page);
		await seedTwoDays(page, kid.id);
		await page.goto(timelineUrl(kid.id, `${RANGE}&cursor=bogus`));
		await expect(page.getByRole('alert').filter({ hasText: 'no longer works' })).toBeVisible();
		await expectAccessible(page);
		await page.getByRole('link', { name: 'Back to newest' }).click();
		await expect(page).not.toHaveURL(/cursor=/);
		await expect(entries(page, DAY2)).toHaveCount(3);
	});

	test('a row opens its edit page, and saving returns to the timeline with the change shown', async ({
		page
	}) => {
		const kid = await addKid(page);
		await logEntry(page, kid.id, 'diapers', { at: `${DAY1}T11:30`, kind: 'wet' });
		await page.goto(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}`));
		await untilHydrated(page.getByLabel('From', { exact: true }));
		const row = page.getByRole('link', { name: '11:30 Diaper wet' });
		const path = await pathOf(row);
		await row.click();
		await untilHydrated(page.getByLabel('Note', { exact: true }));
		await expect(page).toHaveURL(path);
		await page.getByRole('radio', { name: 'Both' }).check();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page).toHaveURL(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}`));
		await expect.poll(() => entryNames(page, DAY1)).toEqual(['11:30 Diaper both']);
		await expect(totals(page, DAY1)).toHaveText(['Diapers 1 (1 both)']);
	});

	test('a Madrid day of 23 hours holds an entry at 00:30 and one at 23:30 under one heading', async ({
		page
	}) => {
		const kid = await addKid(page, {
			name: 'Leo',
			birthDate: '2026-01-10',
			timeZone: 'Europe/Madrid'
		});
		// The Madrid wall clock of 2026-03-28T22:30Z, 23:30Z, 2026-03-29T21:30Z and 22:00Z.
		for (const [at, kind] of [
			['2026-03-28T23:30', 'dry'],
			['2026-03-29T00:30', 'wet'],
			['2026-03-29T23:30', 'dirty'],
			['2026-03-30T00:00', 'both']
		]) {
			await logEntry(page, kid.id, 'diapers', { at, kind });
		}
		// As for the legacy two-year-old, whose Diaper is off by default, the module is off: the box starts unticked.
		await setModules(page, kid.id, { Diaper: false });

		await page.goto(timelineUrl(kid.id, 'from=2026-03-29&to=2026-03-29'));
		await expect(page.getByLabel('Diaper', { exact: true })).not.toBeChecked();
		await expect(page.getByText('Nothing logged in this range')).toBeVisible();

		await page.goto(timelineUrl(kid.id, 'from=2026-03-29&to=2026-03-29&types=diaper'));
		await expect(dayHeadings(page)).toHaveText([heading('2026-03-29')]);
		await expect
			.poll(() => entryNames(page, '2026-03-29'))
			.toEqual(['23:30 Diaper dirty', '00:30 Diaper wet']);
		await expect(totals(page, '2026-03-29')).toHaveText(['Diapers 2 (1 wet, 1 dirty)']);

		await page.goto(timelineUrl(kid.id, 'from=2026-03-28&to=2026-03-30&types=diaper'));
		await expect(dayHeadings(page)).toHaveText([
			heading('2026-03-30'),
			heading('2026-03-29'),
			heading('2026-03-28')
		]);
		await expect.poll(() => entryNames(page, '2026-03-28')).toEqual(['23:30 Diaper dry']);
		await expect.poll(() => entryNames(page, '2026-03-30')).toEqual(['00:00 Diaper both']);
	});

	test('a caregiver sees the kid’s timeline', async ({ page, browser, ana, cleo }) => {
		const { kid, page: guardian } = await caredKid(browser, cleo, ana);
		// 11:30 UTC on DAY1 is 13:30 in Madrid.
		await logEntry(guardian, kid.id, 'diapers', { at: `${DAY1}T13:30`, kind: 'wet' });
		await guardian.context().close();
		await page.goto(timelineUrl(kid.id, `from=${DAY1}&to=${DAY1}&types=diaper`));
		await expect.poll(() => entryNames(page, DAY1)).toEqual(['13:30 Diaper wet']);
	});

	test('the Symptoms chip narrows the timeline to symptoms, and another chip hides them', async ({
		page
	}) => {
		const kid = await addKid(page);
		await seedSymptoms(page, kid.id);
		await page.goto(timelineUrl(kid.id, `${RANGE}&types=symptom`));
		await expect(box(page, 'Symptoms')).toBeChecked();
		await expect(box(page, 'Diaper')).not.toBeChecked();
		await expect
			.poll(() => entryNames(page, DAY1))
			.toEqual([
				'12:00 Other: hiccups',
				expect.stringMatching(/^10:30 Cough, moderate/),
				'09:12 Fever 38.4 °C (ear)'
			]);

		await page.goto(timelineUrl(kid.id, RANGE));
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await box(page, 'Diaper').check();
		await show(page);
		await page.waitForURL(/types=diaper$/);
		await expect(box(page, 'Symptoms')).not.toBeChecked();
		await expect.poll(() => entryNames(page, DAY1)).toEqual(['11:30 Diaper wet']);
	});

	test('a sleep that ends the next day marks its end', async ({ page }) => {
		const kid = await addKid(page);
		await logEntry(page, kid.id, 'sleep', {
			started_at: `${DAY1}T22:00`,
			ended_at: `${DAY2}T06:00`
		});
		await page.goto(timelineUrl(kid.id, RANGE));
		await expect
			.poll(() => entryNames(page, DAY1))
			.toEqual(['22:00 Sleep 22:00–06:00 +1 day (8 h)']);
	});

	test('a phone a day ahead: Timeline and Home go by the server’s clock', async ({ page }) => {
		test.skip(new Date().getUTCHours() < 1, 'the entry would fall on yesterday');
		const kid = await addKid(page);
		const at = instantToLocalInput(new Date(Date.now() - 30 * MS_PER_MINUTE).toISOString(), 'UTC');
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at });
		await page.clock.install({ time: Date.now() + 24 * 60 * MS_PER_MINUTE });
		await page.goto(`/kids/${kid.id}/timeline`);
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await page.clock.runFor(2000);
		await expect(dayHeadings(page)).toHaveText(['Today']);
		await expect(page.getByRole('region', { name: 'Since last' })).toContainText(/3\d min ago/);

		// A link of the page that runs already, so Home runs, too, once it is there.
		await page.getByRole('link', { name: 'Home', exact: true }).first().click();
		const tiles = page.getByRole('region', { name: 'Quick log' }).getByRole('listitem');
		await expect(tiles.first()).toBeVisible();
		await page.clock.runFor(2000);
		await expect(tiles.filter({ hasText: 'Diaper' })).toContainText(/3\d min ago/);
	});

	test('Since last, the week strip, the age line and the day filter', async ({ page }) => {
		test.skip(new Date().getUTCHours() < 2, 'entries would fall on yesterday');
		const kid = await addKid(page);
		// The page goes by the server's clock, so the next minute may begin before it has loaded.
		const base = Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE;
		const at = (m: number) =>
			instantToLocalInput(new Date(base - m * MS_PER_MINUTE).toISOString(), 'UTC');
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at: at(90) });
		await logEntry(page, kid.id, 'bottles', {
			contents: ['formula'],
			volume: '120',
			volume_unit: 'ml',
			at: at(30)
		});
		await page.goto(`/kids/${kid.id}/timeline`);

		await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
		// The age line is the child selector's (its parts follow screen-reader separators).
		await expect(page.getByText(/\d+ (month|week|day|year)s?\b/).first()).toBeVisible();

		const since = page.getByRole('region', { name: 'Since last' });
		await expect(since).toContainText('Last feed');
		await expect(since).toContainText(/3[01] min ago/);
		await expect(since).toContainText(/1 h 3[01] min ago/);

		const strip = page.getByRole('region', { name: 'Last 7 days' });
		await expect(strip.getByRole('listitem').getByRole('link')).toHaveCount(7);
		const todayCell = strip.getByRole('link', { name: /^Today: 1 bottle \(120 ml\) · 1 diaper/ });
		// Each day has its total, and the key names every color, each by the color of its blocks.
		await expect(todayCell.getByText('2', { exact: true })).toBeVisible();
		await expect(
			strip.getByRole('link', { name: /^Yesterday: / }).getByText('0', { exact: true })
		).toBeVisible();
		const key = strip.getByRole('list', { name: 'Colors' }).getByRole('listitem');
		await expect(key).toHaveText([
			/^\s*Bottle\s*$/,
			/^\s*Nursing\s*$/,
			/^\s*Pumping\s*$/,
			/^\s*Sleep\s*$/,
			/^\s*Tummy time\s*$/,
			/^\s*Diaper\s*$/,
			/^\s*Solids\s*$/,
			/^\s*Symptoms\s*$/,
			/^\s*Visits\s*$/
		]);
		const color = (l: Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
		expect(await color(key.filter({ hasText: 'Diaper' }).locator('.tracker-bar'))).toBe(
			await color(todayCell.locator('.tracker-diaper'))
		);
		await expect(key.first()).toHaveCSS('font-size', '12px');
		// With no dates the timeline shows the strip's seven days, so no single day is current.
		await expect(todayCell).not.toHaveAttribute('aria-current', 'date');
		await expectAccessible(page);

		await strip.getByRole('link', { name: /^Yesterday: nothing logged/ }).click();
		await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
		await expect(page.getByText('Nothing logged in this range')).toBeVisible();

		await strip.getByRole('link', { name: 'Show all days' }).click();
		await expect(todayCell).not.toHaveAttribute('aria-current', 'date');
		await expect(page.getByRole('link', { name: 'Show all days' })).toHaveCount(1);
	});

	test('the week strip counts a visit, as the list has it', async ({ page }) => {
		const kid = await addKid(page);
		await postRedirect(page, `/kids/${kid.id}/visits/new?/save`, {
			kind: 'sick',
			starts_at: `${todayIn('UTC')}T10:00`,
			duration_min: String(DEFAULT_VISIT_DURATION_MIN)
		});
		await page.goto(`/kids/${kid.id}/timeline`);
		await expect(page.getByRole('link', { name: SICK })).toBeVisible();
		const strip = page.getByRole('region', { name: 'Last 7 days' });
		const today = strip.getByRole('link', { name: /^Today: 1 visit$/ });
		await expect(today.getByText('1', { exact: true })).toBeVisible();
		await expect(today.locator('.tracker-visit')).toHaveCount(1);
	});

	test('one or two figures of Since last fill the card', async ({ page }) => {
		const kid = await addKid(page);
		const cells = page.getByRole('region', { name: 'Since last' }).locator('> div');
		const filled = async () => {
			const card = (await page.getByRole('region', { name: 'Since last' }).boundingBox())!;
			const last = (await cells.last().boundingBox())!;
			expect(last.x + last.width).toBeGreaterThanOrEqual(card.x + card.width - 2);
		};
		await setModules(page, kid.id, { Bottle: false, Nursing: false, Diaper: false });
		await page.goto(`/kids/${kid.id}/timeline`);
		await expect(cells).toHaveCount(1);
		await filled();
		await setModules(page, kid.id, { Diaper: true });
		await page.goto(`/kids/${kid.id}/timeline`);
		await expect(cells).toHaveCount(2);
		await filled();
		const [one, two] = [(await cells.nth(0).boundingBox())!, (await cells.nth(1).boundingBox())!];
		expect(two.width).toBeGreaterThan(one.width * 1.8);
	});

	test('a running sleep is a card on the timeline, and End closes it', async ({ page }) => {
		const kid = await addKid(page);
		const started = minutesAgo(25);
		await logEntry(page, kid.id, 'sleep', { started_at: started });
		await page.goto(`/kids/${kid.id}/timeline`);
		const card = page.getByRole('region', { name: 'Running now' });
		// Within the first 25 minutes of a day the sleep began yesterday.
		const since = inSentence(when(`${started}:00Z`, new Date(), 'UTC'));
		await expect(card.getByText(`Asleep since ${since}`, { exact: true })).toBeVisible();
		await expect(page.getByRole('region', { name: 'Since last' })).toContainText('Asleep for');
		await card.getByRole('button', { name: 'End sleep' }).click();
		await expect(card).toHaveCount(0);
		await expect(page).toHaveURL(new RegExp(`/kids/${kid.id}/timeline`));
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long unbroken meal and note wrap on a phone', async ({ page }) => {
			const kid = await addKid(page);
			const token = 'w'.repeat(200);
			await logEntry(page, kid.id, 'meals', { at: `${DAY1}T12:00`, what: token, note: token });
			await page.goto(timelineUrl(kid.id, RANGE));
			await expect(entries(page, DAY1)).toHaveCount(1);
			expect(await overflows(page)).toBe(false);
		});

		test('the filter is folded and says what is shown; one chip and Show leave it open', async ({
			page
		}) => {
			const kid = await addKid(page);
			await logEntry(page, kid.id, 'diapers', { kind: 'wet' });
			await logEntry(page, kid.id, 'meals', { what: 'pear' });
			await page.goto(`/kids/${kid.id}/timeline`);
			const fold = page.locator('summary', { hasText: 'Filter: 7 days, all' });
			await expect(fold).toHaveCSS('min-height', '48px');
			await expect(page.getByRole('button', { name: 'Show', exact: true })).toBeHidden();
			await expect(link(page, /Diaper wet$/)).toBeInViewport();
			await expectAccessible(page);

			await untilHydrated(fold);
			await fold.click();
			await box(page, 'Solids').check();
			await show(page);
			await page.waitForURL(/types=meal$/);
			await expect(page.locator('summary', { hasText: 'Filter: 7 days, solids' })).toBeVisible();
			await expect(page.getByRole('button', { name: 'Show', exact: true })).toBeVisible();
			await expect(link(page, /Diaper wet$/)).toHaveCount(0);

			await page.getByRole('link', { name: /^Yesterday: / }).click();
			await page.waitForURL(/from=(\S+)&to=\1/);
			await box(page, 'Solids').uncheck();
			await show(page);
			await expect(page.locator('summary', { hasText: 'Filter: yesterday, all' })).toBeVisible();
			await expect(page.getByRole('button', { name: 'Show', exact: true })).toBeHidden();

			await page.goto(timelineUrl(kid.id, `from=${DAY2}&to=${DAY1}`));
			const to = page.getByLabel('To', { exact: true });
			await expectFieldError(to, 'The end date is before the start date');
			await expect(to).toBeVisible();
		});

		test('the open filter stays open and as it was filled in when the page loads its data again', async ({
			page
		}) => {
			const kid = await addKid(page);
			await page.clock.install();
			await page.goto(`/kids/${kid.id}/timeline`);
			const fold = page.locator('summary', { hasText: 'Filter: 7 days, all' });
			await untilHydrated(fold);
			await fold.click();
			await box(page, 'Solids').check();
			await logEntry(page, kid.id, 'diapers', { kind: 'wet' });
			await page.clock.runFor(6 * MS_PER_MINUTE);
			await expect(link(page, /Diaper wet$/)).toBeVisible();
			await expect(box(page, 'Solids')).toBeVisible();
			await expect(box(page, 'Solids')).toBeChecked();
		});
	});

	test('from 1280 px the filter shows without its fold', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(`/kids/${kid.id}/timeline`);
		await expect(page.locator('summary', { hasText: 'Filter:' })).toBeHidden();
		await untilHydrated(page.getByLabel('From', { exact: true }));
		await box(page, 'Solids').check();
		await show(page);
		await page.waitForURL(/types=meal$/);
		await page.getByRole('link', { name: /^Yesterday: / }).click();
		await expect(box(page, 'Solids')).toBeChecked();
		await expectAccessible(page);
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('Older and Back to newest are plain links', async ({ page }) => {
			await pageThroughOlder(page);
		});

		test('the filter form is a plain GET', async ({ page }) => {
			const kid = await addKid(page);
			await seedTwoDays(page, kid.id);
			await page.goto(timelineUrl(kid.id, RANGE));
			await box(page, 'Nursing').check();
			await box(page, 'Solids').check();
			await page.getByLabel('From', { exact: true }).fill(DAY2);
			await show(page);
			await expect(page).toHaveURL(/from=2026-10-15&to=2026-10-15&types=nursing&types=meal/);
			await expect(entries(page, DAY2)).toHaveCount(2);
			await expect(box(page, 'Nursing')).toBeChecked();
			await expect(box(page, 'Sleep')).not.toBeChecked();
		});
	});
});

test.describe('as Dan', () => {
	test.use({ storageState: async ({ dan }, use) => use(dan.state) });

	test('a parent without a grant and an unknown kid get the same 404 page', async ({
		page,
		browser,
		ana
	}) => {
		const anas = await pageAs(browser, ana);
		const kid = await addKid(anas);
		await anas.context().close();
		const unknown = await expectNotFoundPage(page, `/kids/k-unknown/timeline?${RANGE}`);
		expect(await expectNotFoundPage(page, timelineUrl(kid.id, RANGE))).toBe(unknown);
	});
});

test('symptoms read in the parent unit, and a row opens the symptom edit page', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await seedSymptoms(page, kid.id);
	await page.goto(timelineUrl(kid.id, RANGE));
	await expect
		.poll(() => entryNames(page, DAY1))
		.toEqual([
			'12:00 Other: hiccups',
			'11:30 Diaper wet',
			'10:30 Cough, moderate at night',
			'09:12 Fever 38.4 °C (ear)'
		]);
	await expectAccessible(page);

	await setUnits(page, { Temperature: '°F' });
	await page.goto(timelineUrl(kid.id, RANGE));
	await expect(entries(page, DAY1).last().getByRole('link')).toHaveAccessibleName(
		'09:12 Fever 101.12 °F (ear)'
	);
	const fever = page.getByRole('link', { name: /^09:12 Fever/ });
	const path = await pathOf(fever);
	expect(path).toMatch(new RegExp(`^/kids/${kid.id}/log/symptoms/[^/]+$`));
	await openSheet(
		page,
		timelineUrl(kid.id, RANGE),
		(p) => p.getByRole('link', { name: /^09:12 Fever/ }),
		'Edit symptom'
	);
	await expect(page).toHaveURL(path);
});
