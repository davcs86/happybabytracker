import { expect, type Browser, type Page } from '@playwright/test';
import { DEFAULT_VISIT_DURATION_MIN, MEDICATION_TEXT_MAX_LEN } from '../src/lib/constants';
import { formatAge, todayIn } from '../src/lib/format';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import { origin } from './env';
import {
	addKid,
	daysAgo,
	expectNotFoundPage,
	logEntry,
	openSheet,
	overflows,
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

// The child's home (legacy home.spec.ts) against the real API. The legacy tests seeded fixed children (Mia under a
// year, Ivy at 13 months, Leo past two in Madrid, Remy born early) and their rows in the stub; here each test makes the
// child it needs, its age counted back from today, and logs through the forms' plain posts. A test that needs a parent
// with no child, or changes the parent's units, makes a parent of its own.

const quickLog = (page: Page) => page.getByRole('region', { name: 'Quick log' });
const mainNav = (page: Page) => page.getByRole('navigation', { name: 'Primary' });
const running = (page: Page) => page.getByRole('region', { name: 'Running now' });
const today = (page: Page) => page.getByRole('region', { name: 'Today' });
const due = (page: Page) => page.getByRole('region', { name: 'Due' });
// A tile's text may carry a one-line hint after its name.
const tiles = (names: string[]) => names.map((name) => new RegExp(`^\\s*${name}`));
const MS_PER_MINUTE = 60_000;
const DAY_MIN = 24 * 60;
// The wall clock in a zone, computed here so the page's own helper is not what proves it.
const clock = (iso: string, timeZone: string) =>
	new Intl.DateTimeFormat('en-GB', {
		timeZone,
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).format(new Date(iso));
// A whole minute that many minutes from now.
const inMinutes = (n: number) =>
	new Date(Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE + n * MS_PER_MINUTE);
const instant = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const hhmm = (d: Date) => instant(d).slice(11, 16);
const local = (d: Date, zone = 'UTC') => instantToLocalInput(instant(d), zone);
const minutesAgo = (m: number) => inMinutes(-m);

const UNDER_A_YEAR = 200;
const THIRTEEN_MONTHS = 400;
const PAST_TWO = 800;
const MADRID = 'Europe/Madrid';

const BABY_TILES = [
	'Bottle',
	'Nursing',
	'Diaper',
	'Sleep',
	'Tummy time',
	'Pumping',
	'Solids',
	'Milestones',
	'Growth',
	'Vaccines',
	'Symptoms',
	'Medication',
	'Medical visits'
];

// Entries minutes old fall on yesterday just after UTC midnight, and Today would not show them.
function skipNearMidnight(minutes: number) {
	const since = Date.now() - Date.parse(`${todayIn('UTC')}T00:00:00Z`);
	test.skip(since < minutes * MS_PER_MINUTE, 'entries would fall on yesterday');
}

// Stay an hour clear of UTC and Madrid midnight before it, and a quarter hour after it, since a dose set minutes in the
// past would fall on yesterday. After 05:00 one of minutes ago is listed for the night to come too.
function skipNearDayEnd() {
	const since = (zone: string) => {
		const [h, m] = clock(new Date().toISOString(), zone).split(':').map(Number);
		return h * 60 + m;
	};
	const zones = ['UTC', MADRID].map(since);
	test.skip(Math.min(...zones.map((s) => 24 * 60 - s)) < 60, 'entries would fall on tomorrow');
	test.skip(Math.min(...zones) < 15, 'entries would fall on yesterday');
	test.skip(
		zones.some((s) => s >= 300 && s < 315),
		'entries would be due tonight again'
	);
}

/** A child's details saved on its settings page: the vaccination schedule, the minutes a missed dose is overdue. */
async function editKid(page: Page, kid: string, change: { schedule?: string; overdue?: string }) {
	await page.goto(`/kids/${kid}/settings`);
	await page.waitForLoadState('networkidle');
	if (change.schedule) {
		await page.getByLabel('Vaccination schedule').selectOption(change.schedule);
	}
	if (change.overdue) {
		await page.getByLabel('Show a missed dose as overdue for (minutes)').fill(change.overdue);
	}
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
}

/** A course of one daily dose from start, through the Add a course form's plain post. */
const dailyCourse = (page: Page, kid: string, name: string, start: Date, zone = 'UTC') =>
	postRedirect(page, `/kids/${kid}/medication/new?/save`, {
		name,
		dose: '1 drop',
		kind: 'every',
		hours: '24',
		start_at: local(start, zone),
		active: 'on'
	});

/** A visit through the Add a visit form's plain post. */
const addVisit = (page: Page, kid: string, kind: string, at: Date, zone = 'UTC') =>
	postRedirect(page, `/kids/${kid}/visits/new?/save`, {
		kind,
		starts_at: local(at, zone),
		duration_min: String(DEFAULT_VISIT_DURATION_MIN)
	});

/** "10:30", "yesterday 10:30", "tomorrow 10:30" or "3 Dec, 10:30" in a zone: computed here, so that the page's own
    helper is not what proves it, and by calendar days, as a day of the clock change has 23 or 25 hours. */
const dayAndClock = (iso: string, timeZone: string) => {
	const ymd = (d: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone }).format(d);
	const [day, today] = [ymd(new Date(iso)), ymd(new Date())];
	const time = clock(iso, timeZone);
	const near = ['yesterday ', '', 'tomorrow '];
	const away = (Date.parse(day) - Date.parse(today)) / (DAY_MIN * MS_PER_MINUTE);
	if (Math.abs(away) <= 1) return `${near[away + 1]}${time}`;
	const month = new Intl.DateTimeFormat('en-US', { timeZone, month: 'short' }).format(
		new Date(iso)
	);
	const year = day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`;
	return `${Number(day.slice(8))} ${month}${year}, ${time}`;
};

/** A child of Cleo's that Ana sees as caregiver: past two, in Madrid. */
async function caredKid(browser: Browser, cleo: SharedParent, ana: SharedParent) {
	const page = await pageAs(browser, cleo);
	const kid = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO), timeZone: MADRID });
	await share(page, kid.id, ana.username, 'Caregiver');
	return { kid, guardian: page };
}

const hrefs = (page: Page) =>
	due(page)
		.getByRole('link')
		.evaluateAll((as) => as.map((a) => new URL((a as HTMLAnchorElement).href).pathname));

test.describe('as Ana', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('a kid under 12 months: Bottle, Nursing, Diaper, Sleep, then the rest; links go to the log pages', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		await expect(page.getByText(formatAge(kid.birthDate, todayIn('UTC'))).first()).toBeVisible();
		await expect(quickLog(page).getByRole('listitem')).toHaveText(tiles(BABY_TILES));
		const log = (name: string) => quickLog(page).getByRole('link', { name, exact: true });
		await expect(log('Bottle')).toHaveAttribute('href', `/kids/${kid.id}/log/bottles`);
		await expect(log('Nursing')).toHaveAttribute('href', `/kids/${kid.id}/log/nursing`);
		await expect(log('Diaper')).toHaveAttribute('href', `/kids/${kid.id}/log/diapers`);
		await expect(log('Pumping')).toHaveAttribute('href', `/kids/${kid.id}/log/pumping`);
		await expect(log('Solids')).toHaveAttribute('href', `/kids/${kid.id}/log/meals`);
		await expect(log('Growth')).toHaveAttribute('href', `/kids/${kid.id}/growth/new`);
		await expect(quickLog(page).getByRole('button', { name: 'Sleep' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Due' })).toHaveCount(0);
		await expectAccessible(page);
	});

	test('a 13-month kid starts with Solids', async ({ page }) => {
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		await expect(quickLog(page).getByRole('listitem')).toHaveText(
			tiles([
				'Solids',
				'Bottle',
				'Sleep',
				'Diaper',
				'Nursing',
				'Pumping',
				'Milestones',
				'Growth',
				'Vaccines',
				'Symptoms',
				'Medication',
				'Medical visits'
			])
		);
		await expectAccessible(page);
	});

	test('a kid over 24 months has no timer trackers and no empty headings', async ({ page }) => {
		const kid = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		const main = page.getByRole('main');
		await expect(main.getByRole('button', { name: /Sleep|Nursing/ })).toHaveCount(0);
		await expect(main.getByRole('link', { name: /Sleep|Nursing/ })).toHaveCount(0);
		await expect(quickLog(page).getByRole('listitem')).toHaveText(
			tiles(['Symptoms', 'Medication', 'Growth', 'Vaccines', 'Medical visits'])
		);
		for (const heading of ['Due', 'Running now', 'Today']) {
			await expect(page.getByRole('heading', { name: heading })).toHaveCount(0);
		}
		await expectAccessible(page);
	});

	test('the Vaccines tile opens the Vaccines page in every band and hides with the module off', async ({
		page
	}) => {
		const kids = [
			await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) }),
			await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) }),
			await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) })
		];
		for (const kid of kids) {
			await page.goto(`/kids/${kid.id}`);
			await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
			await expect(
				quickLog(page).getByRole('link', { name: 'Vaccines', exact: true })
			).toHaveAttribute('href', `/kids/${kid.id}/vaccines`);
		}
		await expectAccessible(page);
		await quickLog(page).getByRole('link', { name: 'Vaccines', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Vaccines', level: 1 })).toBeVisible();

		const mia = kids[0];
		await setModules(page, mia.id, { Vaccines: false });
		await page.goto(`/kids/${mia.id}`);
		await expect(quickLog(page).getByRole('listitem')).toHaveText(
			tiles(BABY_TILES.filter((t) => t !== 'Vaccines'))
		);
	});

	test('the Milestones tile opens the Milestones page and hides with the module off', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		const tile = quickLog(page).getByRole('link', { name: 'Milestones', exact: true });
		await expect(tile).toHaveAttribute('href', `/kids/${kid.id}/milestones`);
		await expectAccessible(page);
		await tile.click();
		await expect(page.getByRole('heading', { name: 'Milestones', level: 1 })).toBeVisible();

		await setModules(page, kid.id, { Milestones: false });
		await page.goto(`/kids/${kid.id}`);
		await expect(quickLog(page).getByRole('link', { name: 'Vaccines', exact: true })).toBeVisible();
		await expect(tile).toHaveCount(0);
	});

	test('Due lists each visit with its status as text, linked to the Vaccines page', async ({
		page
	}) => {
		skipNearMidnight(5);
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, kid.id, { schedule: 'us' });
		await logEntry(page, kid.id, 'diapers', { kind: 'wet' });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: 'Due', level: 2 })).toBeVisible();
		await expect(due(page).getByRole('listitem')).toHaveText(IVY_DUE);
		const links = due(page).getByRole('link');
		await expect(links).toHaveCount(IVY_DUE.length);
		expect(await hrefs(page)).toEqual(IVY_DUE.map(() => `/kids/${kid.id}/vaccines`));
		// After Running now (the left column) and before Today.
		await expect(today(page)).toBeVisible();
		const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
		expect(headings.indexOf('Due')).toBeGreaterThan(headings.indexOf('Quick log'));
		expect(headings.indexOf('Due')).toBeLessThan(headings.indexOf('Today'));
		await expectAccessible(page);
		await links.first().click();
		await expect(page.getByRole('heading', { name: 'Vaccines', level: 1 })).toBeVisible();

		await setModules(page, kid.id, { Vaccines: false });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Due' })).toHaveCount(0);
		await expect(quickLog(page).getByRole('link', { name: 'Vaccines' })).toHaveCount(0);
	});

	test('with a timer running, Due sits between Running now and Today', async ({ page }) => {
		skipNearMidnight(5);
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, kid.id, { schedule: 'us' });
		await logEntry(page, kid.id, 'sleep', { started_at: local(minutesAgo(5)) });
		await logEntry(page, kid.id, 'diapers', { kind: 'wet' });
		await page.goto(`/kids/${kid.id}`);
		await expect(running(page)).toBeVisible();
		await expect(today(page)).toBeVisible();
		const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
		expect(headings.indexOf('Running now')).toBeGreaterThan(-1);
		expect(headings.indexOf('Running now')).toBeLessThan(headings.indexOf('Due'));
		expect(headings.indexOf('Due')).toBeLessThan(headings.indexOf('Today'));
	});

	test('Due shows at most three visits and links the rest from the Vaccines page', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(PAST_TWO) });
		await editKid(page, kid.id, { schedule: 'us' });
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText(MANY_DUE);
		const more = due(page).getByRole('link', { name: MANY_MORE });
		await expect(more).toHaveAttribute('href', `/kids/${kid.id}/vaccines`);
		await expectAccessible(page);
	});

	test('a visit of the next 24 hours is in Due before the vaccines, a later one after them', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(PAST_TWO) });
		await editKid(page, kid.id, { schedule: 'us' });
		const soon = inMinutes(20 * 60);
		await addVisit(page, kid.id, 'dental', soon);
		await addVisit(page, kid.id, 'sick', inMinutes(2 * DAY_MIN));
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Dental visit, ${dayAndClock(instant(soon), 'UTC')}`,
			...FIRST_DUE.slice(0, 2),
			'21 more on the Vaccines page',
			'1 more on the Visits page'
		]);
	});

	test('Due shows a medication entry with its time, then overdue as text, then drops it', async ({
		page
	}) => {
		// The legacy test moved the stub's clock past the dose. The real API keeps real time: the three states are three
		// courses here, a dose ten minutes ahead, one two minutes past (inside the child's five), one past those five.
		skipNearDayEnd();
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, kid.id, { overdue: '5' });
		const ahead = inMinutes(10);
		await dailyCourse(page, kid.id, 'Vitamin D', ahead);
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([`Vitamin D · ${hhmm(ahead)}`]);
		expect(await hrefs(page)).toEqual([`/kids/${kid.id}/medication`]);
		await expectAccessible(page);

		const late = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, late.id, { overdue: '5' });
		const past = inMinutes(-2);
		await dailyCourse(page, late.id, 'Vitamin D', past);
		await page.goto(`/kids/${late.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Vitamin D · ${hhmm(past)} · overdue`
		]);
		await expectAccessible(page);

		const gone = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, gone.id, { overdue: '5' });
		await dailyCourse(page, gone.id, 'Vitamin D', inMinutes(-7));
		await page.goto(`/kids/${gone.id}`);
		await expect(page.getByRole('heading', { name: gone.name, level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Due' })).toHaveCount(0);
	});

	test('medication entries come before vaccine groups and the module off hides only them', async ({
		page
	}) => {
		skipNearDayEnd();
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await editKid(page, kid.id, { schedule: 'us' });
		const at = inMinutes(10);
		await dailyCourse(page, kid.id, 'Vitamin D', at);
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Vitamin D · ${hhmm(at)}`,
			...IVY_DUE_AFTER_ONE
		]);
		expect((await hrefs(page))[0]).toBe(`/kids/${kid.id}/medication`);
		await expectAccessible(page);

		await setModules(page, kid.id, { Medication: false });
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText(IVY_DUE);
		await expectAccessible(page);
	});

	test('Due shows three entries and one more line for each hidden kind, linked to its page', async ({
		page
	}) => {
		skipNearDayEnd();
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		const names = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo'];
		const first = inMinutes(3);
		const at = (i: number) => new Date(first.getTime() + i * MS_PER_MINUTE);
		for (const [i, name] of names.entries()) await dailyCourse(page, kid.id, name, at(i));
		await editKid(page, kid.id, { schedule: 'us' });
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Alfa · ${hhmm(at(0))}`,
			`Bravo · ${hhmm(at(1))}`,
			`Charlie · ${hhmm(at(2))}`,
			'2 more on the Medication page',
			IVY_MORE_VACCINES
		]);
		await expect(
			due(page).getByRole('link', { name: '2 more on the Medication page' })
		).toHaveAttribute('href', `/kids/${kid.id}/medication`);
		await expect(due(page).getByRole('link', { name: IVY_MORE_VACCINES })).toHaveAttribute(
			'href',
			`/kids/${kid.id}/vaccines`
		);
		await expectAccessible(page);
	});

	test('Due lists an upcoming visit at the kid’s clock, linked to its page, until the module is off', async ({
		page,
		browser,
		ana,
		cleo
	}) => {
		const { kid, guardian } = await caredKid(browser, cleo, ana);
		const at = inMinutes(2 * DAY_MIN);
		await addVisit(guardian, kid.id, 'dental', at, MADRID);
		await addVisit(guardian, kid.id, 'sick', inMinutes(9 * DAY_MIN), MADRID);
		await page.goto(`/kids/${kid.id}`);
		const line = `Dental visit, ${dayAndClock(instant(at), MADRID)}`;
		await expect(due(page).getByRole('listitem')).toHaveText([line]);
		const link = due(page).getByRole('link');
		await expect(link).toHaveAccessibleName(line);
		const [visit] = await hrefs(page);
		expect(visit).toMatch(new RegExp(`^/kids/${kid.id}/visits/[^/]+$`));
		await expectAccessible(page);

		await link.click();
		await expect(page).toHaveURL(visit);
		await expect(page.getByRole('heading', { level: 1, name: 'Dental visit' })).toBeVisible();

		await setModules(guardian, kid.id, { 'Medical visits': false });
		await guardian.context().close();
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'Due' })).toHaveCount(0);
	});

	test('visits follow medication in Due, and the hidden ones are counted on the Visits page', async ({
		page
	}) => {
		skipNearDayEnd();
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		const med = inMinutes(10);
		await dailyCourse(page, kid.id, 'Vitamin D', med);
		const starts = [1, 2, 3, 4].map((d) => inMinutes(d * DAY_MIN));
		for (const at of starts) await addVisit(page, kid.id, 'well_child', at);
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Vitamin D · ${hhmm(med)}`,
			`Well-child visit, ${dayAndClock(instant(starts[0]), 'UTC')}`,
			`Well-child visit, ${dayAndClock(instant(starts[1]), 'UTC')}`,
			'2 more on the Visits page'
		]);
		await expect(
			due(page).getByRole('link', { name: '2 more on the Visits page' })
		).toHaveAttribute('href', `/kids/${kid.id}/visits`);
		await expectAccessible(page);
	});

	test("a caregiver sees the kid's medication entry at the kid's own clock time", async ({
		page,
		browser,
		ana,
		cleo
	}) => {
		skipNearDayEnd();
		const { kid, guardian } = await caredKid(browser, cleo, ana);
		const at = inMinutes(10);
		await dailyCourse(guardian, kid.id, 'Vitamin D', at, MADRID);
		await guardian.context().close();
		await page.goto(`/kids/${kid.id}`);
		await expect(due(page).getByRole('listitem')).toHaveText([
			`Vitamin D · ${clock(instant(at), MADRID)}`
		]);
		await expectAccessible(page);
	});

	test('one tap on Sleep starts a timer; End returns to the normal buttons', async ({ page }) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		await page.waitForLoadState('networkidle');
		await quickLog(page).getByRole('button', { name: 'Sleep' }).click();
		await expect(running(page).getByRole('listitem')).toHaveText([
			/^\s*Asleep since \d{2}:\d{2}\s+\d+:\d{2}:\d{2}\s+End sleep\s*$/
		]);
		await expect(quickLog(page).getByRole('listitem')).toHaveText(
			tiles(BABY_TILES.filter((t) => t !== 'Sleep' && t !== 'Tummy time'))
		);
		await expectAccessible(page);
		// One timer: the tap posted once.
		await page.reload();
		await expect(running(page).getByRole('listitem')).toHaveCount(1);

		await page.waitForLoadState('networkidle');
		await running(page).getByRole('button', { name: 'End sleep' }).click();
		await expect(running(page)).toHaveCount(0);
		await expect(quickLog(page).getByRole('listitem')).toHaveText(tiles(BABY_TILES));
		await expect(today(page).getByRole('term')).toHaveText([
			'Bottles',
			'Nursing',
			'Diapers',
			'Sleep',
			'Tummy time'
		]);
		await expectAccessible(page);
	});

	test('tummy time starts in one tap, hides Sleep while it runs, and ends', async ({ page }) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		await page.waitForLoadState('networkidle');
		await quickLog(page).getByRole('button', { name: 'Tummy time' }).click();
		await expect(running(page)).toContainText(/Tummy time since \d{2}:\d{2}/);
		await expect(quickLog(page).getByRole('button', { name: 'Sleep' })).toHaveCount(0);
		await expect(quickLog(page).getByRole('button', { name: 'Tummy time' })).toHaveCount(0);
		await expectAccessible(page);
		await running(page).getByRole('button', { name: 'End tummy time' }).click();
		await expect(running(page)).toHaveCount(0);
		await expect(quickLog(page).getByRole('button', { name: 'Sleep' })).toBeVisible();
		await expect(quickLog(page).getByRole('button', { name: 'Tummy time' })).toBeVisible();
	});

	test('a running timer shows its start in the kid’s zone', async ({ page }) => {
		const kid = await addKid(page, {
			name: 'Leo',
			birthDate: daysAgo(UNDER_A_YEAR),
			timeZone: MADRID
		});
		const started = minutesAgo(120);
		await logEntry(page, kid.id, 'sleep', { started_at: local(started, MADRID) });
		await page.goto(`/kids/${kid.id}`);
		await expect(
			running(page).getByText(`Asleep since ${dayAndClock(instant(started), MADRID)}`, {
				exact: true
			})
		).toBeVisible();
		await expectAccessible(page);
	});

	test('a nursing timer: side and start, switch side, end', async ({ page }) => {
		skipNearMidnight(15);
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const started = minutesAgo(10);
		await logEntry(page, kid.id, 'nursing', { started_at: local(started), side: 'left' });
		await page.goto(`/kids/${kid.id}`);
		const timer = running(page).getByRole('listitem');
		await expect(timer).toContainText(`Nursing, left since ${clock(instant(started), 'UTC')}`);
		await expect(quickLog(page).getByRole('link', { name: 'Nursing' })).toHaveCount(0);
		await expectAccessible(page);

		await page.waitForLoadState('networkidle');
		await timer.getByRole('button', { name: 'Switch side' }).click();
		await expect(timer).toContainText(/Nursing, right since \d{2}:\d{2}/);
		await expect(timer).not.toContainText('Nursing, left');

		await timer.getByRole('button', { name: 'End nursing' }).click();
		await expect(running(page)).toHaveCount(0);
		await expect(quickLog(page).getByRole('link', { name: 'Nursing' })).toBeVisible();
		await expect(today(page).getByRole('definition').nth(1)).toContainText(/^1 · \d+ min Last: /);
		await expectAccessible(page);
	});

	test('a running nursing timer shows its clock and the side tiles', async ({ page }) => {
		skipNearMidnight(15);
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const started = minutesAgo(10);
		await logEntry(page, kid.id, 'nursing', { started_at: local(started), side: 'left' });
		await page.goto(`/kids/${kid.id}`);
		const timer = running(page).getByRole('listitem');
		await expect(timer).toContainText(`Started ${clock(instant(started), 'UTC')}`);
		// The side being fed runs from its start: about ten minutes, so the clock reads 0:09 to 0:11 minutes.
		await expect(timer.getByText(/^0:(09|10|11):\d{2}$/)).toHaveCount(2);
		await expect(timer.getByText('Feeding now')).toHaveCount(1);
		await page.waitForLoadState('networkidle');
		await timer.getByRole('button', { name: 'Switch side' }).click();
		await expect(timer.getByText('Feeding now')).toHaveCount(1);
		await expect(timer.getByText('Last side')).toHaveCount(1);
		await expectAccessible(page);
	});

	test('Latest lists the newest entries and the tiles say how long ago the last one was', async ({
		page
	}) => {
		skipNearMidnight(100);
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at: local(minutesAgo(94)) });
		await logEntry(page, kid.id, 'diapers', { kind: 'dirty', at: local(minutesAgo(40)) });
		await logEntry(page, kid.id, 'bottles', {
			contents: ['formula'],
			volume: '120',
			volume_unit: 'ml',
			at: local(minutesAgo(20))
		});
		await logEntry(page, kid.id, 'meals', { what: 'Banana', at: local(minutesAgo(10)) });
		await page.goto(`/kids/${kid.id}`);

		const latest = page.getByRole('region', { name: 'Latest' });
		await expect(latest.getByRole('listitem')).toHaveCount(3);
		await expect(latest.getByRole('link', { name: 'See the Timeline' })).toHaveAttribute(
			'href',
			`/kids/${kid.id}/timeline`
		);
		await expect(quickLog(page).getByRole('listitem').filter({ hasText: 'Diaper' })).toContainText(
			/\d+ min ago/
		);
		await expect(
			quickLog(page).getByRole('listitem').filter({ hasText: 'Nursing' })
		).not.toContainText('ago');
		await expectAccessible(page);
	});

	test('every tile has a second line: when it was last logged, or None yet, or where it goes', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at: local(minutesAgo(5)) });
		await page.goto(`/kids/${kid.id}`);
		const items = quickLog(page).getByRole('listitem');
		await expect(items).toHaveText([
			/^\s*Bottle\s*None yet\s*$/,
			/^\s*Nursing\s*None yet\s*$/,
			/^\s*Diaper\s*\d+ min ago\s*$/,
			/^\s*Sleep\s*None yet\s*$/,
			/^\s*Tummy time\s*None yet\s*$/,
			/^\s*Pumping\s*None yet\s*$/,
			/^\s*Solids\s*None yet\s*$/,
			// The list that the Milestones page opens for this age.
			/^\s*Milestones\s*By 6 months\s*$/,
			/^\s*Growth\s*Add a measurement\s*$/,
			/^\s*Vaccines\s*Open Vaccines\s*$/,
			/^\s*Symptoms\s*Log a symptom\s*$/,
			/^\s*Medication\s*Log a dose\s*$/,
			/^\s*Medical visits\s*Add a visit\s*$/
		]);
		const heights = await items.evaluateAll((l) => l.map((e) => e.getBoundingClientRect().height));
		expect(new Set(heights.map(Math.round)).size).toBe(1);
		await quickLog(page).getByRole('link', { name: 'Milestones', exact: true }).click();
		await expect(page.locator('details[open] > summary').first()).toContainText('By 6 months');
	});

	test('a sleep in Latest has its start time at the right, as every row has', async ({ page }) => {
		skipNearMidnight(120);
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const [start, end] = [minutesAgo(90), minutesAgo(30)];
		await logEntry(page, kid.id, 'sleep', { started_at: local(start), ended_at: local(end) });
		await logEntry(page, kid.id, 'diapers', { kind: 'wet', at: local(minutesAgo(10)) });
		await page.goto(`/kids/${kid.id}`);
		const row = page.getByRole('region', { name: 'Latest' }).getByRole('link', { name: /Sleep/ });
		await expect(row).toHaveAccessibleName(
			`${hhmm(start)} Sleep ${hhmm(start)}–${hhmm(end)} (1 h)`
		);
		await expect(row).toContainText(`${hhmm(start)}–${hhmm(end)} (1 h)`);
		const time = row.getByText(hhmm(start), { exact: true });
		const [box, at] = [(await row.boundingBox())!, (await time.boundingBox())!];
		expect(at.x + at.width).toBeGreaterThan(box.x + box.width - 20);
		await expectAccessible(page);
	});

	test('an odd number of figures leaves no empty half in Today', async ({ page }) => {
		const kid = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) });
		// The right edge of each row's last figure is the card's.
		const empty = () =>
			page
				.getByRole('region', { name: 'Today' })
				.locator('dl')
				.evaluate((dl) => {
					const rows = new Map<number, number>();
					for (const e of dl.children) {
						const r = e.getBoundingClientRect();
						rows.set(Math.round(r.top), Math.max(rows.get(Math.round(r.top)) ?? 0, r.right));
					}
					const edge = dl.getBoundingClientRect().right;
					return [...rows.values()].filter((right) => right < edge - 2).length;
				});
		await setModules(page, kid.id, { Sleep: true });
		await page.goto(`/kids/${kid.id}`);
		expect(await empty()).toBe(0);
		await setModules(page, kid.id, { Bottle: true, Diaper: true, 'Tummy time': true });
		await page.goto(`/kids/${kid.id}`);
		expect(await empty()).toBe(0);
		await setModules(page, kid.id, { Nursing: true });
		await page.goto(`/kids/${kid.id}`);
		expect(await empty()).toBe(0);
	});

	test('the header’s bell leads to Notifications, on a child’s page and on the account’s', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const bell = page.locator('header').getByRole('link', { name: 'Notification settings' });
		for (const path of [`/kids/${kid.id}`, `/kids/${kid.id}/growth`, '/account']) {
			await page.goto(path);
			await expect(bell).toBeVisible();
			await expect(bell).not.toHaveAttribute('aria-current');
		}
		const box = (await bell.boundingBox())!;
		expect([box.width, box.height]).toEqual([48, 48]);
		await bell.click();
		await expect(page).toHaveURL('/account/notifications');
		await expect(bell).toHaveAttribute('aria-current', 'page');
		await expectAccessible(page);
	});

	test('the main navigation marks Home on the child’s Home, and Child profile on Access', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const current = mainNav(page).locator('[aria-current]');
		for (const [path, name] of [
			[`/kids/${kid.id}`, /^Home/],
			[`/kids/${kid.id}/log/bottles`, /^Home/],
			[`/kids/${kid.id}/access`, /^Child profile/],
			[`/kids/${kid.id}/settings`, /^Child profile/],
			[`/kids/${kid.id}/medication`, /^Medication/]
		] as const) {
			await page.goto(path);
			await expect(current).toHaveCount(1);
			await expect(current).toHaveText(new RegExp(`^\\s*${name.source.slice(1)}`));
		}
		await setModules(page, kid.id, { Medication: false });
		await page.goto(`/kids/${kid.id}/medication`);
		await expect(current).toHaveCount(0);
	});

	test('Latest says so when nothing is logged yet', async ({ page }) => {
		const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('region', { name: 'Latest' })).toContainText(
			'Nothing logged yet. Tap a tile above to add the first entry.'
		);
	});

	test('a timer that ran over 24 hours asks for an end time', async ({ page }) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await logEntry(page, kid.id, 'sleep', { started_at: local(minutesAgo(25 * 60)) });
		await page.goto(`/kids/${kid.id}`);
		const id = await running(page).locator('input[name="id"]').first().inputValue();
		await page.waitForLoadState('networkidle');
		await running(page).getByRole('button', { name: 'End sleep' }).click();
		const alert = running(page).getByRole('alert');
		await expect(alert).toHaveText('This timer ran over 24 hours: set the end time');
		await expect(alert.getByRole('link', { name: 'set the end time' })).toHaveAttribute(
			'href',
			`/kids/${kid.id}/log/sleep/${id}`
		);
		await expect(running(page).getByText(/^Asleep since/)).toBeVisible();
		await expectAccessible(page);
	});

	test('a guardian turns a module off and on; the data stays', async ({ page }) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await logEntry(page, kid.id, 'bottles', {
			contents: ['formula'],
			volume: '90',
			volume_unit: 'ml'
		});
		await page.goto(`/kids/${kid.id}`);
		await mainNav(page).getByRole('link', { name: 'Modules' }).click();
		await expect(page).toHaveURL(`/kids/${kid.id}/modules`);
		const box = (name: string) => page.getByRole('checkbox', { name, exact: true });
		await untilHydrated(box('Diaper'), 'checked');
		await expect(
			page.getByRole('heading', { name: `Modules for ${kid.name}`, level: 1 })
		).toBeVisible();
		await expect(page.getByRole('checkbox')).toHaveCount(13);
		await expect(box('Diaper')).toBeChecked();
		await expect(box('Diaper')).toHaveAccessibleDescription('On by default for this age');
		await expectAccessible(page);

		await box('Diaper').uncheck();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
		await expect(box('Diaper')).not.toBeChecked();
		await expect(box('Diaper')).toHaveAccessibleDescription('On by default for this age');
		await expectAccessible(page);

		await page.goto(`/kids/${kid.id}`);
		await expect(quickLog(page).getByRole('listitem')).toHaveText(
			tiles(BABY_TILES.filter((t) => t !== 'Diaper'))
		);
		// The entry stays in the data: only the default timeline view follows the modules.
		await setModules(page, kid.id, { Bottle: false });
		await page.goto(`/kids/${kid.id}/timeline?types=bottle`);
		await expect(page.getByRole('link', { name: /Bottle 90 ml, formula/ })).toBeVisible();
		await setModules(page, kid.id, { Bottle: true });

		await page.goto(`/kids/${kid.id}/modules`);
		await untilHydrated(box('Bottle'), 'checked');
		await box('Diaper').check();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
		await page.goto(`/kids/${kid.id}`);
		await expect(quickLog(page).getByRole('link', { name: 'Diaper' })).toBeVisible();
	});

	test('a caregiver sees no Modules link and the modules page is the 404 page', async ({
		page,
		browser,
		ana,
		cleo
	}) => {
		const { kid, guardian } = await caredKid(browser, cleo, ana);
		await guardian.context().close();
		const mine = await addKid(page);
		await page.goto(`/kids/${kid.id}`);
		await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
		await expect(page.getByRole('link', { name: /Modules/ })).toHaveCount(0);
		const forbidden = await expectNotFoundPage(page, `/kids/${kid.id}/modules`);
		const unknown = await expectNotFoundPage(page, '/kids/k-unknown/modules');
		expect(forbidden).toBe(unknown);
		await expectNotFoundPage(page, `/kids/${mine.id}/modules/x`);
	});

	test('a caregiver cannot change a module by posting to the page', async ({
		page,
		browser,
		ana,
		cleo
	}) => {
		const { kid, guardian } = await caredKid(browser, cleo, ana);
		const response = await page.request.post(`/kids/${kid.id}/modules?/save`, {
			form: { module: 'growth' },
			headers: { origin }
		});
		expect(response.status()).toBe(404);
		// Symptoms is on for a kid this age and was not posted: it must not have been switched off.
		await guardian.goto(`/kids/${kid.id}/modules`);
		await expect(guardian.getByRole('checkbox', { name: 'Symptoms', exact: true })).toBeChecked();
		await guardian.context().close();
	});

	test('Today shows the day in the parent’s units', async ({ page }) => {
		skipNearMidnight(40);
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await logEntry(page, kid.id, 'bottles', {
			contents: ['formula'],
			volume: '120',
			volume_unit: 'ml'
		});
		for (const kind of ['wet', 'wet', 'dirty']) await logEntry(page, kid.id, 'diapers', { kind });
		await logEntry(page, kid.id, 'nursing', {
			started_at: local(minutesAgo(30)),
			ended_at: local(minutesAgo(10)),
			left_minutes: '10',
			right_minutes: '10'
		});
		await logEntry(page, kid.id, 'sleep', {
			started_at: local(minutesAgo(25)),
			ended_at: local(minutesAgo(5))
		});

		await page.goto(`/kids/${kid.id}`);
		await expect(today(page).getByRole('term')).toHaveText([
			'Bottles',
			'Nursing',
			'Diapers',
			'Sleep',
			'Tummy time'
		]);
		await expect(today(page).getByRole('definition')).toHaveText([
			/^1 · 120 ml Last: (Just now|\d+ min ago)$/,
			/^1 · 20 min Last: (Just now|\d+ min ago)$/,
			/^3 \(2 wet, 1 dirty\) Last: (Just now|\d+ min ago)$/,
			/^20 min Last: (Just now|\d+ min ago)$/,
			'0 / 30 min',
			''
		]);
		await expectAccessible(page);
	});

	test('the child selector carries the age; Home keeps its name only as a hidden h1', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		const age = formatAge(kid.birthDate, todayIn('UTC'));
		// The separators are screen-reader text beside the visible parts: the name reads "Mia , 6 months . Switch child".
		const selector = page.getByRole('link', {
			name: new RegExp(`^Child: ${kid.name} ?, ${age} ?\\. Switch child$`)
		});
		await expect(selector).toBeVisible();
		await expect(selector).toContainText(age);
		const h1 = page.getByRole('heading', { name: kid.name, level: 1 });
		await expect(h1).toHaveCount(1);
		await expect(h1).toHaveClass(/sr-only/);
		// Once in main, in the selector: its text follows a screen-reader separator, so not an exact match.
		await expect(page.locator('main').getByText(age)).toHaveCount(1);
		await expectAccessible(page);
		await page.goto(`/kids/${kid.id}/timeline`);
		await expect(selector).toContainText(age);
	});

	test('the Medical visits tile opens the Add a visit form', async ({ page }) => {
		const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		await page.goto(`/kids/${kid.id}`);
		const tile = quickLog(page).getByRole('link', { name: 'Medical visits', exact: true });
		await expect(tile).toHaveAttribute('href', `/kids/${kid.id}/visits/new`);
		await expect(tile).toHaveAttribute('data-drawer', 'Add a visit');
		await expect(quickLog(page).getByText('Add a visit', { exact: true })).toBeVisible();
		await openSheet(
			page,
			`/kids/${kid.id}`,
			(p) => quickLog(p).getByRole('link', { name: 'Medical visits', exact: true }),
			'Add a visit'
		);
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long unbroken medication name does not overflow the page at phone width', async ({
			page
		}) => {
			skipNearDayEnd();
			const kid = await addKid(page, { name: 'Ivy', birthDate: daysAgo(THIRTEEN_MONTHS) });
			const name = 'w'.repeat(MEDICATION_TEXT_MAX_LEN);
			const at = inMinutes(10);
			await dailyCourse(page, kid.id, name, at);
			await page.goto(`/kids/${kid.id}`);
			await expect(due(page).getByRole('listitem')).toHaveText([`${name} · ${hhmm(at)}`]);
			expect(await overflows(page)).toBe(false);
			await expectAccessible(page);
		});

		test('a baby born early has the corrected age under the selector on every page', async ({
			page
		}) => {
			await page.goto('/kids/new');
			await page.getByRole('checkbox', { name: 'Born early?' }).check();
			await page.getByLabel('Name', { exact: true }).fill('Remy');
			await page.getByLabel('Birth date').fill(daysAgo(60));
			await page.getByRole('radio', { name: 'Male', exact: true }).check();
			await page.getByLabel('Weeks').fill('32');
			await page.getByLabel(/^Extra days/).fill('0');
			await page.getByRole('button', { name: 'Add child' }).click();
			await page.waitForURL(
				(u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new'
			);
			const id = new URL(page.url()).pathname.split('/')[2];
			await page.goto(`/kids/${id}/growth`);
			const selector = page.getByRole('link', {
				name: /^Child: Remy ?, .* ?, Corrected age .* · born 32w 0d ?\. Switch child$/
			});
			await expect(selector).toContainText('born 32w 0d');
			// The corrected line wraps, so the weeks at birth are read too, and the selector stays on screen.
			const line = selector.getByText('born 32w 0d');
			expect(await line.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
			await expect(line).toHaveCSS('white-space', 'normal');
			const width = page.viewportSize()!.width;
			const box = await selector.boundingBox();
			expect(box && box.x + box.width <= width).toBe(true);
			// The bell stays beside it: a second row would push every page down.
			const bell = await page.getByRole('link', { name: 'Notification settings' }).boundingBox();
			expect(bell && box && bell.y >= box.y && bell.y < box.y + box.height).toBe(true);
			expect(await overflows(page)).toBe(false);
			await expectAccessible(page);
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('Tummy time and End are plain form posts', async ({ page }) => {
			const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
			await page.goto(`/kids/${kid.id}`);
			await quickLog(page).getByRole('button', { name: 'Tummy time' }).click();
			await expect(running(page).getByText(/^Tummy time since \d{2}:\d{2}$/)).toBeVisible();
			await running(page).getByRole('button', { name: 'End tummy time' }).click();
			await expect(running(page)).toHaveCount(0);
		});

		test('Sleep and End are plain form posts', async ({ page }) => {
			const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
			await page.goto(`/kids/${kid.id}`);
			await quickLog(page).getByRole('button', { name: 'Sleep' }).click();
			await expect(running(page).getByText(/^Asleep since \d{2}:\d{2}$/)).toBeVisible();
			await running(page).getByRole('button', { name: 'End sleep' }).click();
			await expect(running(page)).toHaveCount(0);
			await expect(quickLog(page).getByRole('button', { name: 'Sleep' })).toBeVisible();
		});
	});
});

test.describe('as Cleo, without JavaScript', () => {
	test.use({ storageState: async ({ cleo }, use) => use(cleo.state) });
	test.use({ javaScriptEnabled: false });

	test('modules saves, and shows an off-by-default module as off', async ({ page }) => {
		const kid = await addKid(page, {
			name: 'Leo',
			birthDate: daysAgo(PAST_TWO),
			timeZone: MADRID
		});
		await page.goto(`/kids/${kid.id}/modules`);
		const bottle = page.getByRole('checkbox', { name: 'Bottle', exact: true });
		await expect(bottle).not.toBeChecked();
		await expect(bottle).toHaveAccessibleDescription('Off by default for this age');
		await expect(page.getByRole('checkbox', { name: 'Growth', exact: true })).toBeChecked();
		await bottle.check();
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toHaveText('Saved');
		await page.goto(`/kids/${kid.id}`);
		await expect(quickLog(page).getByRole('link', { name: 'Bottle' })).toHaveAttribute(
			'href',
			`/kids/${kid.id}/log/bottles`
		);
	});
});

// The end of legacy "/growth is a 303 …" and "/timeline is a 303 …": each tab is current on the child's page it sends
// on to, though its href is /growth or /timeline (kit v1.4.2's NavEntry.match, src/lib/nav.ts).
for (const [tab, section] of [
	['Growth', 'growth'],
	['Timeline', 'timeline']
] as const) {
	test(`the ${tab} entry is current on the child’s ${section} page`, async ({ page }) => {
		await signedInParent(page, 'Ana');
		const kid = await addKid(page);
		await page.goto(`/kids/${kid.id}/${section}`);
		await expect(mainNav(page).getByRole('link', { name: tab, exact: true })).toHaveAttribute(
			'aria-current',
			'page'
		);
	});
}

// ---- The landing redirects and the units: parents of their own, whose children, cookies and units the tests set ----

test('/ is a 303 to the remembered kid, else the first; no kids keeps the welcome', async ({
	page,
	context,
	browser
}) => {
	await signedInParent(page, 'Ana');
	const mia = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
	const leo = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) });
	await context.clearCookies({ name: 'hbt_kid' });
	const first = await page.request.get('/', { maxRedirects: 0 });
	expect(first.status()).toBe(303);
	expect(first.headers()['location']).toBe(`/kids/${mia.id}`);
	expect(first.headers()['cache-control']).toBe('no-store');

	await page.goto(`/kids/${leo.id}`);
	expect((await context.cookies()).find((c) => c.name === 'hbt_kid')?.value).toBe(leo.id);
	const second = await page.request.get('/', { maxRedirects: 0 });
	expect(second.status()).toBe(303);
	expect(second.headers()['location']).toBe(`/kids/${leo.id}`);

	const theirs = await browser.newContext();
	const dan = await theirs.newPage();
	await signedInParent(dan, 'Dan');
	await expect(dan.getByRole('link', { name: 'Add your first child' })).toBeVisible();
	await expect(dan.getByRole('heading', { name: 'Welcome, Dan' })).toBeVisible();
	expect((await dan.request.get('/', { maxRedirects: 0 })).status()).toBe(200);
	await expectAccessible(dan);
	await theirs.close();
});

test('/ with a remembered kid the parent cannot see is a 303 to the first kid', async ({
	page,
	context,
	browser,
	dan
}) => {
	await signedInParent(page, 'Cleo');
	const leo = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) });
	const theirs = await pageAs(browser, dan);
	const notMine = await addKid(theirs);
	await theirs.context().close();
	await context.addCookies([{ name: 'hbt_kid', value: notMine.id, url: origin }]);
	const response = await page.request.get('/', { maxRedirects: 0 });
	expect(response.status()).toBe(303);
	expect(response.headers()['location']).toBe(`/kids/${leo.id}`);
});

for (const [area, heading] of [
	['timeline', 'Timeline'],
	['growth', 'Growth']
] as const) {
	test(`/${area} is a 303 to the current kid’s ${area} page, or home without kids`, async ({
		page,
		browser
	}) => {
		await signedInParent(page, 'Ana');
		const mia = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
		const leo = await addKid(page, { name: 'Leo', birthDate: daysAgo(PAST_TWO) });
		await page.goto(`/kids/${mia.id}`);
		const entry = mainNav(page).getByRole('link', { name: heading, exact: true });
		await expect(entry).toHaveAttribute('href', `/${area}`);
		const first = await page.request.get(`/${area}`, { maxRedirects: 0 });
		expect(first.status()).toBe(303);
		expect(first.headers()['location']).toBe(`/kids/${mia.id}/${area}`);

		await page.goto(`/kids/${leo.id}`);
		const second = await page.request.get(`/${area}`, { maxRedirects: 0 });
		expect(second.headers()['location']).toBe(`/kids/${leo.id}/${area}`);
		await entry.click();
		await expect(page).toHaveURL(`/kids/${leo.id}/${area}`);
		await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();

		const theirs = await browser.newContext();
		const dan = await theirs.newPage();
		await signedInParent(dan, 'Dan');
		const none = await dan.request.get(`/${area}`, { maxRedirects: 0 });
		expect(none.status()).toBe(303);
		expect(none.headers()['location']).toBe('/');
		await theirs.close();
	});
}

test('the kid home is not reachable signed out and sets no-store', async ({
	request,
	browser,
	ana
}) => {
	const theirs = await pageAs(browser, ana);
	const kid = await addKid(theirs);
	const response = await theirs.request.get(`/kids/${kid.id}`);
	expect(response.headers()['cache-control']).toBe('no-store');
	await theirs.context().close();
	const signedOut = await request.get(`/kids/${kid.id}`, { maxRedirects: 0 });
	expect(signedOut.status()).toBe(303);
	expect(signedOut.headers()['location']).toContain('/login');
});

test('Today follows the parent’s volume unit', async ({ page }) => {
	// The end of legacy "Today shows the day in the parent’s units": a parent of its own, whose units it changes.
	skipNearMidnight(40);
	await signedInParent(page);
	const kid = await addKid(page, { name: 'Mia', birthDate: daysAgo(UNDER_A_YEAR) });
	await logEntry(page, kid.id, 'bottles', {
		contents: ['formula'],
		volume: '120',
		volume_unit: 'ml'
	});
	await setUnits(page, { Volume: 'fl oz' });
	await page.goto(`/kids/${kid.id}`);
	await expect(today(page).getByRole('definition').first()).toHaveText(/^1 · 4.06 fl oz Last: /);
});

// What the API's US schedule (api/internal/vaccines/data/us.csv) has due on the home of a child who has had no vaccine:
// at 13 months 22 doses, 14 of them overdue, and past two 23, all overdue. Overdue comes first, and Due shows three
// lines in all (HOME_DUE_MAX).
const overdue = (dose: string) =>
	new RegExp(`^\\s*${dose}\\s*Opens the Vaccines page\\s*Overdue\\s*$`);
const FIRST_DUE = ['Hepatitis B, dose 1', 'Hepatitis B, dose 2', 'DTaP, dose 1'].map(overdue);
const IVY_DUE = [...FIRST_DUE, '19 more on the Vaccines page'];
// Below one medication entry.
const IVY_DUE_AFTER_ONE = [...FIRST_DUE.slice(0, 2), '20 more on the Vaccines page'];
// Below three medication entries.
const IVY_MORE_VACCINES = '22 more on the Vaccines page';
const MANY_MORE = '20 more on the Vaccines page';
const MANY_DUE = [...FIRST_DUE, MANY_MORE];
