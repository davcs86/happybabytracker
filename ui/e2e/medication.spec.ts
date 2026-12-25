import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	KID_NAME_MAX_LEN,
	MAX_EVERY_HOURS,
	MAX_SCHEDULE_TIMES,
	MEDICATION_TEXT_MAX_LEN
} from '../src/lib/constants';
import { inSentence, when } from '../src/lib/dates';
import { dueTime } from '../src/lib/medication';
import { lastDoseLabel } from '../src/lib/medication';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectFieldError,
	expectNotFoundPage,
	newKid,
	openSheet,
	overflows,
	parentSession,
	PHONE,
	postForm,
	postRedirect,
	searchOf,
	seenAgain,
	setModules,
	share,
	sight,
	slowly,
	submit,
	tapTwice,
	untilHydrated,
	type ParentSession
} from './hbt';

// The medication page, the one-tap dose, the dose edit page and the course create, edit and delete pages (legacy
// medication.spec.ts) against the real API. Courses and doses are made through the app's own forms (postForm); the
// stub's request log is gone, so what a save sent is read back through the pages, and the exact bodies are
// ui/e2e/unit/server/medication-form.spec.ts's. The stub's clock is gone too: times are set relative to now.

type Kid = Awaited<ReturnType<typeof newKid>>;

const MS_PER_MINUTE = 60_000;
const H = 3_600_000;
const rfc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
// An instant on a whole minute, so a datetime-local input shows it exactly.
const minute = (offset: number) =>
	rfc(Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE + offset * MS_PER_MINUTE);
// What the page shows for an instant.
const shown = (instant: string, zone = 'UTC') => when(instant, new Date(), zone);
const due = (instant: string) => inSentence(dueTime(instant, new Date(), 'UTC'));
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);

// Mia's birth date, as the legacy stub's: a start before it is refused.
const MIA_BIRTH = '2026-07-08';
const LEO = { birthDate: '2024-08-20', timeZone: 'Europe/Madrid' };

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

/** Ana's own child, as Mia: Ana guards it alone. */
async function mia(page: Page, name = 'Mia') {
	await asParent(page, ana);
	return newKid(page, { name, birthDate: MIA_BIRTH });
}
/** Cleo's child in Madrid, as Leo, with Ana its caregiver; page is left signed in as who. */
async function leo(page: Page, who: ParentSession) {
	await asParent(page, cleo);
	const kid = await newKid(page, { name: 'Leo', ...LEO });
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, who);
	return kid;
}

const pageUrl = (kid: Kid) => `/kids/${kid.id}/medication`;
const doseUrl = (kid: Kid, id: string) => `${pageUrl(kid)}/doses/${id}`;
const newUrl = (kid: Kid) => `${pageUrl(kid)}/new`;
const courseUrl = (kid: Kid, id: string) => `${pageUrl(kid)}/${id}`;

type Course = {
	name: string;
	dose?: string;
	times?: string[];
	every?: number;
	start?: string;
	endOn?: string;
	active?: boolean;
	note?: string;
};

// A course made through the add form; its id is its Edit link's.
async function seedCourse(page: Page, kid: Kid, c: Course) {
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		name: c.name,
		dose: c.dose ?? '2.5 ml',
		kind: c.times ? 'times' : c.every ? 'every' : 'none',
		times: c.times,
		hours: c.every ? String(c.every) : undefined,
		start_at: c.start ? instantToLocalInput(c.start, kid.timeZone) : '',
		end_on: c.endOn ?? '',
		active: c.active === false ? undefined : 'on',
		note: c.note ?? ''
	});
	const html = await (await page.request.get(pageUrl(kid))).text();
	const name = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const id = new RegExp(
		`href="/kids/${kid.id}/medication/([A-Za-z0-9-]+)"[^>]*aria-label="Edit ${name}"`
	).exec(html)?.[1];
	if (!id) throw new Error(`no Edit link for ${c.name}`);
	return { ...c, id };
}

// A dose logged with the one-tap form, then given its time and note through its edit form.
async function seedDose(
	page: Page,
	kid: Kid,
	course: string,
	d: { at?: string; amount?: string; note?: string } = {}
) {
	await postRedirect(page, `${pageUrl(kid)}?/log`, { medication: course, amount: d.amount ?? '' });
	const html = await (await page.request.get(`${pageUrl(kid)}?medication=${course}`)).text();
	const id = new RegExp(`href="/kids/${kid.id}/medication/doses/([A-Za-z0-9-]+)"`).exec(html)?.[1];
	if (!id) throw new Error('no dose link');
	if (d.at || d.note) {
		await postRedirect(page, `${doseUrl(kid, id)}?/save`, {
			given_at: d.at ? instantToLocalInput(d.at, kid.timeZone) : '',
			given_at_original: '',
			amount: d.amount ?? '',
			amount_original: d.amount ?? '',
			note: d.note ?? '',
			note_original: ''
		});
	}
	return { id, at: d.at };
}

const card = (page: Page, name: string) =>
	page
		.getByRole('listitem')
		.filter({ has: page.getByRole('heading', { name, level: 3, exact: true }) });
const logNow = (where: Page | Locator) => where.getByRole('button', { name: /^Log dose now/ });
const amountOf = (where: Page | Locator) => where.getByLabel('Amount (optional)');
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const saveDose = (page: Page) => submit(page.getByRole('button', { name: 'Save', exact: true }));
const recent = (page: Page) => page.getByRole('region', { name: 'Recent doses' });
const doseLinks = (page: Page) => recent(page).getByRole('listitem');
async function onMedication(page: Page, kid: Kid) {
	await page.waitForURL((u) => u.pathname === pageUrl(kid) && searchOf(u) === '');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Medication', exact: true })
	).toBeVisible();
}

test('lists the active courses with their schedule, last dose and next due', async ({ page }) => {
	const kid = await mia(page);
	// Fixed times three and nine hours ahead, so the next due is the first of them whatever the hour.
	const hour = Math.floor(Date.now() / H) * H;
	const [soon, later] = [hour + 3 * H, hour + 9 * H];
	await seedCourse(page, kid, { name: 'Calpol', times: [clock(later), clock(soon)] });
	const start = minute(-60);
	await seedCourse(page, kid, { name: 'Amoxil', dose: '5 ml', every: 6, start });
	await seedCourse(page, kid, { name: 'Vitamin D', dose: '1 drop' });
	await page.goto(pageUrl(kid));
	await expect(
		page.getByRole('heading', { name: 'Medication', exact: true, level: 1 })
	).toBeVisible();

	const calpol = card(page, 'Calpol');
	await expect(calpol).toContainText('2.5 ml');
	await expect(calpol).toContainText([clock(soon), clock(later)].sort().join(', '));
	await expect(calpol).toContainText('No dose logged yet');
	await expect(calpol).toContainText(`Next due ${due(rfc(soon))}`);
	const amoxil = card(page, 'Amoxil');
	await expect(amoxil).toContainText(`Every 6 hours from ${clock(Date.parse(start))}`);
	await expect(amoxil).toContainText(`Next due ${due(rfc(Date.parse(start) + 6 * H))}`);
	const vitamin = card(page, 'Vitamin D');
	await expect(vitamin).toContainText('As needed');
	await expect(vitamin).toContainText('No dose logged yet');
	await expect(vitamin.getByText(/Next due/)).toHaveCount(0);
	await expectAccessible(page);
	// The legacy second half moved the stub's clock nine hours on: there is no clock to move against the real API;
	// the next occurrence after any instant is api/internal/schedule's TestNext.
});

test('the edit button of a course links to its edit page and the page offers a new course', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await expect(page.getByRole('link', { name: 'Edit Calpol', exact: true })).toHaveAttribute(
		'href',
		courseUrl(kid, calpol.id)
	);
	await expect(page.getByRole('link', { name: 'Add a course' })).toHaveAttribute(
		'href',
		newUrl(kid)
	);
});

test('a course with no doses and none at all says so', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(pageUrl(kid));
	const empty = page.locator('[data-slot=empty-state]');
	await expect(empty).toHaveText([/^No courses yet Add a medicine/, 'No doses logged yet']);
	await expect(empty.first()).toHaveCSS('border-style', 'dashed');
	await expect(page.getByRole('heading', { level: 2, name: 'Courses' })).toHaveCSS(
		'text-transform',
		'uppercase'
	);
	await expectAccessible(page);
});

test('the one-tap form logs a dose now and the page shows when it was', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	const before = Date.now();
	await submit(logNow(card(page, 'Calpol')));
	await onMedication(page, kid);
	// The dose is now: its label is this minute's or the next one's.
	const labels = [shown(rfc(before)), shown(rfc(Date.now()))];
	const last = card(page, 'Calpol');
	await expect(last).toContainText(/Last dose logged at \d{2}:\d{2}/);
	expect(labels).toContain(/Last dose logged at (\S+)/.exec(await last.innerText())?.[1]);
	await expect(last).not.toContainText('No dose logged yet');
	// No amount was sent: the dose's name is the course and the time alone.
	await expect(page.getByRole('link', { name: /^Calpol, \d{2}:\d{2}$/ })).toBeVisible();
	await expectAccessible(page);

	await amountOf(card(page, 'Calpol')).fill('  2.5 ml ');
	await submit(logNow(card(page, 'Calpol')));
	await onMedication(page, kid);
	await expect(doseLinks(page)).toHaveCount(2);
	await expect(amountOf(card(page, 'Calpol'))).toHaveValue('');
	// Trimmed.
	await expect(page.getByRole('link', { name: /^Calpol, \d{2}:\d{2} 2\.5 ml$/ })).toBeVisible();
});

test('a double tap on Log dose now logs one dose', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	const response = page.waitForResponse(
		(r) => r.request().method() === 'POST' && new URL(r.url()).search.startsWith('?/')
	);
	await logNow(card(page, 'Calpol')).dblclick();
	await (await response).finished();
	await onMedication(page, kid);
	await expect(logNow(card(page, 'Calpol'))).toBeEnabled();
	await page.waitForLoadState('networkidle');
	await page.reload();
	await expect(doseLinks(page)).toHaveCount(1);
});

// dblclick() is a few milliseconds: a person's second tap comes later, around the answer and the new list.
test('two taps on Log dose now, 200 to 700 ms apart, log one dose', async ({ page }) => {
	test.slow();
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await slowly(page, 60);
	const stored: number[] = [];
	for (const gap of [200, 300, 400, 500, 600, 700]) {
		await page.goto(pageUrl(kid));
		await page.waitForLoadState('networkidle');
		await tapTwice(page, logNow(card(page, 'Calpol')), gap);
		await expect(toast(page, 'Dose logged').first()).toBeVisible();
		await expect(logNow(card(page, 'Calpol'))).toBeEnabled();
		await page.waitForLoadState('networkidle');
		await page.reload();
		stored.push(await doseLinks(page).count());
	}
	expect(stored).toEqual([1, 2, 3, 4, 5, 6]);
});

// A course whose missed dose is given goes down in the list, and the next one comes where the finger is.
test('a second tap on a missed dose logs none of the medicine that comes in its place', async ({
	page
}) => {
	const now = new Date();
	const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
	test.skip(minutes < 30, 'too near midnight UTC');
	test.slow();
	const kid = await mia(page);
	const times = [clock(Date.parse(minute(-10)))];
	for (const name of ['Iron drops', 'Vitamin D', 'Zinc', 'Calpol'])
		await seedCourse(page, kid, { name, times, start: minute(-15) });
	await slowly(page, 40);
	for (const [n, gap] of [300, 500, 700].entries()) {
		await page.goto(pageUrl(kid));
		await page.waitForLoadState('networkidle');
		const first = page.getByRole('button', { name: /^Log dose now/ }).first();
		await tapTwice(page, first, gap);
		await expect(toast(page, 'Dose logged').first()).toBeVisible();
		await page.waitForTimeout(1500);
		await page.reload();
		await expect(doseLinks(page), `${gap} ms`).toHaveCount(n + 1);
	}
});

test('Log dose now stays busy until the list shows the dose, and comes free when the list does not come', async ({
	page
}) => {
	test.slow();
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	const log = logNow(card(page, 'Calpol'));
	for (const comes of [true, false]) {
		await page.goto(pageUrl(kid));
		await page.waitForLoadState('networkidle');
		const before = await doseLinks(page).count();
		let release = () => {};
		const released = new Promise<void>((done) => (release = done));
		await page.route(`**${pageUrl(kid)}/__data.json*`, async (route) => {
			await released;
			await route.continue().catch(() => {});
		});
		await log.click();
		await expect(toast(page, 'Dose logged')).toBeVisible();
		// Longer than the second that every such button waits.
		await page.waitForTimeout(1500);
		await expect(log).toHaveAttribute('aria-busy', 'true');
		if (comes) release();
		await expect(log).not.toHaveAttribute('aria-busy', { timeout: 7000 });
		await expect(doseLinks(page)).toHaveCount(before + (comes ? 1 : 0));
		release();
		await expect(doseLinks(page)).toHaveCount(before + 1);
		await page.unrouteAll({ behavior: 'wait' });
	}
});

test('a dose at midnight is due tonight, one at five in the morning tomorrow', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol', times: ['00:00'] });
	await seedCourse(page, kid, { name: 'Iron drops', times: ['05:00'] });
	const beforeFive = clock(Date.now()) < '05:00';
	await page.goto(pageUrl(kid));
	await expect(card(page, 'Calpol')).toContainText(
		`Next due ${beforeFive ? 'tomorrow' : 'tonight'} 00:00`
	);
	await expect(card(page, 'Iron drops')).toContainText(
		`Next due ${beforeFive ? '' : 'tomorrow '}05:00`
	);
});

test('a missed dose shows on its course as it does on Home, and that course comes first', async ({
	page
}) => {
	// Both times are on the child's today, and a missed one is in its hour.
	const now = new Date();
	const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
	test.skip(minutes < 30 || minutes > 24 * 60 - 30, 'too near midnight UTC');
	const kid = await mia(page);
	const missed = Date.parse(minute(-10));
	const later = Date.parse(minute(20));
	await seedCourse(page, kid, {
		name: 'Iron drops',
		times: [clock(missed)],
		start: minute(-15)
	});
	await seedCourse(page, kid, { name: 'Vitamin D', times: [clock(later)], start: minute(-1) });
	await page.goto(`/kids/${kid.id}`);
	const home = `Iron drops · ${clock(missed)} · overdue`;
	await expect(page.getByRole('link', { name: home, exact: true })).toBeVisible();

	await page.goto(pageUrl(kid));
	const courses = page.getByRole('region', { name: 'Courses' }).getByRole('heading', { level: 3 });
	await expect(courses).toHaveText(['Iron drops', 'Vitamin D']);
	const iron = card(page, 'Iron drops');
	await expect(iron.getByText(`${clock(missed)} · overdue`)).toBeVisible();
	await expect(iron.getByText('Overdue', { exact: true })).toBeVisible();
	await expect(card(page, 'Vitamin D')).not.toContainText(/overdue/i);
	await expect(card(page, 'Vitamin D')).toContainText(`Next due ${clock(later)}`);
	// The missed dose is read before the next one.
	const text = await iron.innerText();
	const next = text.indexOf('Next due');
	if (next !== -1) expect(text.indexOf('· overdue')).toBeLessThan(next);
	await expectAccessible(page);

	// Given: the line goes and the courses are back in their order.
	await submit(logNow(iron));
	await expect(iron).not.toContainText(/overdue/i);
	await expect(courses).toHaveText(['Vitamin D', 'Iron drops']);
	// Taken back: it is missed again.
	await toast(page, 'Dose logged').getByRole('button', { name: 'Undo' }).click();
	await expect(iron.getByText(`${clock(missed)} · overdue`)).toBeVisible();
});

test('a page left open past midnight names its days anew, also once a phone has stopped its timers', async ({
	page
}) => {
	test.skip(clock(Date.now()) > '23:57', 'the day would be over before the page has opened');
	const kid = await mia(page);
	const start = minute(0);
	const next = Date.parse(start) + 24 * H;
	const { id } = await seedCourse(page, kid, { name: 'Iron drops', every: 24, start });
	await seedDose(page, kid, id);
	await page.clock.install();
	// The test's clock is not the server's: the page has only its own.
	await page.route('**/__data.json*', (route) => route.abort());
	await page.goto(pageUrl(kid));
	const iron = card(page, 'Iron drops');
	await untilHydrated(amountOf(iron));
	await expect(iron).toContainText(`Next due ${due(rfc(next))}`);
	await expect(iron).toContainText(/Last dose logged at \d/);

	// Out of sight no timer runs; the page is looked at again the next day.
	await page.clock.pauseAt(Date.now() + MS_PER_MINUTE);
	await page.clock.setSystemTime(Date.parse(ymd(next)) + MS_PER_MINUTE / 2);
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	await expect(iron).toContainText(`Next due ${clock(next)}`);
	await expect(iron).toContainText(/Last dose logged yesterday \d/);

	// In sight its timer does it.
	await page.clock.fastForward(24 * H);
	await expect(iron).toContainText(/Last dose logged \d+ \w{3}/);
});

test('a page seen again after a while shows what was logged meanwhile, and keeps what was typed', async ({
	page
}) => {
	const kid = await mia(page);
	const { id } = await seedCourse(page, kid, { name: 'Calpol' });
	await page.clock.install();
	await page.goto(pageUrl(kid));
	const amount = amountOf(card(page, 'Calpol'));
	await untilHydrated(amount);
	await amount.fill('7 ml');

	// Out of sight the page asks for nothing, and for nothing after a short look elsewhere.
	await seedDose(page, kid, id);
	for (const [minutes, doses] of [
		[2, 0],
		[6, 1]
	]) {
		await sight(page, true);
		await page.clock.runFor(minutes * MS_PER_MINUTE);
		await expect(doseLinks(page)).toHaveCount(0);
		await sight(page, false);
		await page.waitForTimeout(1000);
		await expect(doseLinks(page)).toHaveCount(doses);
	}
	await expect(amount).toHaveValue('7 ml');

	// In sight the page asks for nothing by itself.
	await seedDose(page, kid, id);
	await page.clock.runFor(6 * MS_PER_MINUTE);
	await page.waitForTimeout(1000);
	await expect(doseLinks(page)).toHaveCount(1);

	// A phone asleep runs no timer. An open sheet stays, and the list under it is new once it closes.
	await page.getByRole('link', { name: 'Add a course' }).click();
	const sheet = page.getByRole('dialog', { name: 'Add a course' });
	const name = sheet.getByLabel('Name', { exact: true });
	await name.fill('Vitamin D');
	await seedDose(page, kid, id);
	await page.clock.fastForward(12 * H);
	await page.waitForTimeout(1000);
	await expect(name).toHaveValue('Vitamin D');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(doseLinks(page)).toHaveCount(3);
	await expect(amount).toHaveValue('7 ml');
});

test('the opened inactive courses stay open when the page loads its data again', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	const { id } = await seedCourse(page, kid, { name: 'Amoxil', active: false });
	await page.clock.install();
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	await page.getByText('Ended and inactive courses (1)').click();
	const amount = amountOf(card(page, 'Amoxil'));
	await amount.fill('5 ml');
	await seedDose(page, kid, id);
	await seenAgain(page);
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(amount).toBeVisible();
	await expect(amount).toBeFocused();
	await expect(amount).toHaveValue('5 ml');
});

test('a press on a button does nothing for half a second after the page has loaded its data again', async ({
	page
}) => {
	const kid = await mia(page);
	const iron = await seedCourse(page, kid, { name: 'Iron drops', every: 6, start: minute(-10) });
	const dose = await seedDose(page, kid, iron.id);
	await seedCourse(page, kid, { name: 'Calpol', start: minute(-5) });
	await page.clock.install();
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	const courses = page.getByRole('region', { name: 'Courses' }).getByRole('heading', { level: 3 });
	await expect(courses).toHaveText(['Calpol', 'Iron drops']);
	const posts: (string | null)[] = [];
	page.on('request', (r) => r.method() === 'POST' && posts.push(r.postData()));

	// Missed again, the second course comes to where the first one was.
	await postRedirect(page, `${doseUrl(kid, dose.id)}?/delete`, {});
	await sight(page, true);
	await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 6 * MS_PER_MINUTE);
	await sight(page, false);
	await expect(courses).toHaveText(['Iron drops', 'Calpol']);
	await logNow(page).first().click();
	await page.waitForTimeout(500);
	expect(posts).toEqual([]);
	await page.clock.runFor(500);
	await logNow(page).first().click();
	await expect.poll(() => posts).toEqual([expect.stringContaining(iron.id)]);
});

// A zone where it is that hour now, to stand near midnight at any time of the day.
const zoneAt = (hour: string) =>
	Intl.supportedValuesOf('timeZone').find(
		(z) => z.includes('/') && instantToLocalInput(minute(0), z).slice(11, 13) === hour
	)!;

for (const [name, off, hour] of [
	['a day ahead', 24 * H, '12'],
	['a day behind', -24 * H, '12'],
	['an hour ahead, late in the evening', H, '23'],
	['an hour behind, just past midnight', -H, '00']
] as const) {
	test(`a phone ${name} names today's dose as today's`, async ({ page }) => {
		const timeZone = zoneAt(hour);
		const left = 60 - Number(instantToLocalInput(minute(0), timeZone).slice(14));
		test.skip(hour === '23' && left < 6, 'the day would be over before the test is');
		await asParent(page, ana);
		const kid = await newKid(page, { name: 'Mia', birthDate: MIA_BIRTH, timeZone });
		const { id } = await seedCourse(page, kid, { name: 'Iron drops' });
		await seedDose(page, kid, id);
		await page.clock.install({ time: Date.now() + off });
		await page.goto(pageUrl(kid));
		const iron = card(page, 'Iron drops');
		await untilHydrated(amountOf(iron));
		await page.clock.runFor(2 * MS_PER_MINUTE);
		await expect(iron).toContainText(/Last dose logged at \d\d:\d\d/);
		await expect(doseLinks(page).first()).not.toContainText(/yesterday|tomorrow/i);

		// The phone puts its clock right while the page is open. One that was ahead needs no answer for it.
		const data = '**/__data.json*';
		if (off > 0) await page.route(data, (route) => route.abort());
		await amountOf(iron).fill('7 ml');
		await seedDose(page, kid, id);
		await page.clock.setSystemTime(Date.now());
		await page.clock.runFor(2 * MS_PER_MINUTE);
		await expect(iron).toContainText(/Last dose logged at \d\d:\d\d/);
		await expect(doseLinks(page).first()).not.toContainText(/yesterday|tomorrow/i);
		await expect(amountOf(iron)).toHaveValue('7 ml');
		await page.unroute(data);

		// Once the answer is there, half a second passes until a button answers.
		await page.clock.runFor(2 * MS_PER_MINUTE);
		await expect(doseLinks(page)).toHaveCount(2);
		await page.clock.runFor(500);

		// The load after a save takes the difference anew.
		await submit(logNow(iron));
		await expect(doseLinks(page)).toHaveCount(3);
		await page.clock.runFor(2 * MS_PER_MINUTE);
		await expect(iron).toContainText(/Last dose logged at \d\d:\d\d/);
	});
}

// A scroll that begins on a link touches it: an answer fetched then would still be shown hours later.
test('a link that was only touched before opens with what is true now', async ({ page }) => {
	const kid = await mia(page);
	const { id } = await seedCourse(page, kid, { name: 'Iron drops', every: 24 });
	await seedDose(page, kid, id);
	await page.goto(`/kids/${kid.id}`);
	const link = page.locator(`a[href="${pageUrl(kid)}"]`).first();
	await untilHydrated(link);
	const early = page
		.waitForResponse((r) => r.url().includes(`${pageUrl(kid)}/__data.json`), { timeout: 1000 })
		.catch(() => null);
	await link.dispatchEvent('touchstart');
	await early;
	// Another device logs a dose meanwhile.
	await seedDose(page, kid, id);
	await link.click();
	await onMedication(page, kid);
	await expect(doseLinks(page)).toHaveCount(2);
});

const toast = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });

/** Holds the answer to the next Log dose now: stored once arrived() is over, seen by the page after release(). */
async function holdDoseAnswer(page: Page) {
	let arrive = () => {};
	let release = () => {};
	const arrived = new Promise<void>((done) => (arrive = done));
	const released = new Promise<void>((done) => (release = done));
	await page.route(/\/medication\?\/log/, async (route) => {
		const response = await route.fetch();
		arrive();
		await released;
		await route.fulfill({ response });
	});
	return { arrived: () => arrived, release };
}

test('Log dose now pressed again after a lost answer logs one dose, and half an hour later the next', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	const log = logNow(card(page, 'Calpol'));
	const lost = async () => {
		await page.route(/\/medication\?\/log/, async (route) => {
			await route.fetch();
			await route.abort('connectionreset');
		});
		await log.click();
		await expect(card(page, 'Calpol').getByRole('alert')).toContainText('No answer.');
		await page.unroute(/\/medication\?\/log/);
	};
	await lost();
	await expect(doseLinks(page)).toHaveCount(1);
	await submit(log);
	await expect(toast(page, 'Dose logged')).toBeVisible();
	await expect(log).not.toHaveAttribute('aria-busy');
	await expect(doseLinks(page)).toHaveCount(1);
	// That one is stored: the next press is the next dose, and so is a press long after a lost answer.
	await lost();
	await expect(doseLinks(page)).toHaveCount(2);
	await page.clock.setSystemTime(Date.now() + 31 * MS_PER_MINUTE);
	await submit(log);
	await expect(doseLinks(page)).toHaveCount(3);
});

test('a logged dose is confirmed, and Undo takes it back', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await submit(logNow(card(page, 'Calpol')));
	await expect(toast(page, 'Dose logged')).toBeVisible();
	// The id of the dose is not left in the address.
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(page).toHaveURL(pageUrl(kid));
	await expect(page.getByRole('status').filter({ hasText: 'Dose logged' })).toHaveCount(0);

	await toast(page, 'Dose logged').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Undone')).toBeVisible();
	await expect(page.getByText('No doses logged yet')).toBeVisible();
	await expect(card(page, 'Calpol')).toContainText('No dose logged yet');
	await page.reload();
	await expect(page.getByText('No doses logged yet')).toBeVisible();
});

test('an Undo without a session does not say the dose is gone', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await submit(logNow(card(page, 'Calpol')));
	await expect(toast(page, 'Dose logged')).toBeVisible();
	// The page's reload is over: its answer would set the cookie again.
	await expect(doseLinks(page)).toHaveCount(1);
	await page.waitForLoadState('networkidle');
	await page.context().clearCookies();
	await toast(page, 'Dose logged').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Could not undo that')).toBeVisible();
	await expect(toast(page, 'Undone')).toHaveCount(0);
	await asParent(page, ana);
	await page.goto(pageUrl(kid));
	await expect(doseLinks(page)).toHaveCount(1);
});

test('a dose logged after the session has ended is not said to be, and the page stays', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	await amountOf(card(page, 'Calpol')).fill('2.5 ml');
	await page.context().clearCookies();
	await logNow(card(page, 'Calpol')).click();
	const alert = card(page, 'Calpol').getByRole('alert');
	await expect(alert).toContainText('Couldn’t save.');
	await expect(alert.getByRole('link', { name: 'Sign in' })).toHaveAttribute('target', '_blank');
	await expect(page).toHaveURL(pageUrl(kid));
	await expect(amountOf(card(page, 'Calpol'))).toHaveValue('2.5 ml');
	await expect(page.locator('[data-sonner-toast]')).toHaveCount(0);
	// Signed in again, the same button is the retry.
	await page.context().addCookies(ana.state.cookies);
	await submit(logNow(card(page, 'Calpol')));
	await expect(toast(page, 'Dose logged')).toBeVisible();
	await expect(alert).toHaveCount(0);
	await expect(doseLinks(page)).toHaveCount(1);
});

test('a dose whose answer was lost is not told as not saved, and the page shows it', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	await amountOf(card(page, 'Calpol')).fill('2.5 ml');
	// Stored, and then the connection drops.
	await page.route(/\/medication\?\/log/, async (route) => {
		await route.fetch();
		await route.abort('connectionreset');
	});
	await logNow(card(page, 'Calpol')).click();
	const alert = card(page, 'Calpol').getByRole('alert');
	await expect(alert).toHaveText(
		'No answer. We can’t tell whether it worked. Check before you try again.'
	);
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(amountOf(card(page, 'Calpol'))).toHaveValue('2.5 ml');
	await expect(page).toHaveURL(pageUrl(kid));
});

test('a late answer keeps the amount typed since', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	// A refused amount first: its answer is cleared with the page's reload and must not clear the field.
	await untilHydrated(amountOf(card(page, 'Calpol')));
	await amountOf(card(page, 'Calpol')).fill('x'.repeat(MEDICATION_TEXT_MAX_LEN + 1));
	await submit(logNow(card(page, 'Calpol')));
	await expect(amountOf(card(page, 'Calpol'))).toHaveAttribute('aria-invalid', 'true');
	const held = await holdDoseAnswer(page);
	await amountOf(card(page, 'Calpol')).fill('2.5 ml');
	await logNow(card(page, 'Calpol')).click();
	await held.arrived();
	await amountOf(card(page, 'Calpol')).fill('5 ml');
	held.release();
	await expect(toast(page, 'Dose logged')).toBeVisible();
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(amountOf(card(page, 'Calpol'))).toHaveValue('5 ml');
});

test('a late answer moves nobody and leaves an open sheet as it is', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	const held = await holdDoseAnswer(page);
	await logNow(card(page, 'Calpol')).click();
	await held.arrived();
	await page.getByRole('link', { name: 'Add a course' }).click();
	const name = page.getByRole('dialog').getByLabel('Name', { exact: true });
	await name.fill('Amoxil');
	held.release();
	await expect(toast(page, 'Dose logged')).toBeVisible();
	await expect(name).toHaveValue('Amoxil');
	// The page under the sheet loads when the sheet has closed: a load now would empty the sheet.
	await toast(page, 'Dose logged').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Undone')).toBeVisible();
	await expect(name).toHaveValue('Amoxil');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(page.getByText('No doses logged yet')).toBeVisible();
});

test('a dose whose answer comes on another page is confirmed there', async ({ page }) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Calpol')));
	const held = await holdDoseAnswer(page);
	await logNow(card(page, 'Calpol')).click();
	await held.arrived();
	await page.getByRole('link', { name: 'Timeline', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Timeline' })).toBeVisible();
	const address = page.url();
	held.release();
	await expect(toast(page, 'Dose logged')).toBeVisible();
	expect(page.url()).toBe(address);
	await toast(page, 'Dose logged').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Undone')).toBeVisible();
	expect(page.url()).toBe(address);
	await page.goto(pageUrl(kid));
	await expect(page.getByText('No doses logged yet')).toBeVisible();
});

test('a dose logged after one from before the script ran leaves only its own message', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const first = await seedDose(page, kid, calpol.id);
	await page.goto(`${pageUrl(kid)}?logged=${first.id}`);
	const line = page.getByRole('status').filter({ hasText: 'Dose logged' });
	await expect(line).toBeVisible();
	await expectAccessible(page);
	await submit(logNow(card(page, 'Calpol')));
	await expect(toast(page, 'Dose logged')).toBeVisible();
	await expect(line).toHaveCount(0);
	await expect(page).toHaveURL(pageUrl(kid));
	await expect(doseLinks(page)).toHaveCount(2);
});

test('a dose logged from the filtered list keeps the filter', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	await seedCourse(page, kid, { name: 'Amoxil' });
	await page.goto(`${pageUrl(kid)}?medication=${calpol.id}`);
	await expect(page.getByRole('heading', { name: 'Doses of Calpol' })).toBeVisible();
	await submit(logNow(card(page, 'Calpol')));
	// The new dose shows once the redirect's page has loaded.
	await expect(page.getByRole('link', { name: /^Calpol, / })).toBeVisible();
	expect(page.url()).toMatch(new RegExp(`${pageUrl(kid)}\\?medication=${calpol.id}$`));
	await expect(page.getByRole('heading', { name: 'Doses of Calpol' })).toBeVisible();
	await expect(
		page.getByRole('region', { name: 'Doses of Calpol' }).getByRole('listitem')
	).toHaveCount(1);
});

test('a dose logged a day ago says yesterday, never a bare time', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol', start: minute(-3 * 24 * 60) });
	const yesterday = minute(-24 * 60);
	await seedDose(page, kid, calpol.id, { at: yesterday });
	await page.goto(pageUrl(kid));
	await expect(card(page, 'Calpol')).toContainText(
		`Last dose logged yesterday ${instantToLocalInput(yesterday, 'UTC').slice(11)}`
	);
});

test('an inactive course shows no next due and an ended one waits behind the details', async ({
	page
}) => {
	const kid = await mia(page);
	const times = ['08:00', '20:00'];
	await seedCourse(page, kid, { name: 'Current', times });
	await seedCourse(page, kid, { name: 'Paused', times, active: false });
	await seedCourse(page, kid, {
		name: 'Finished',
		times,
		start: minute(-10 * 24 * 60),
		endOn: ymd(Date.now() - 5 * 24 * H)
	});
	await page.goto(pageUrl(kid));
	await expect(card(page, 'Current')).toContainText(/Next due/);
	const summary = page.getByText('Ended and inactive courses (2)');
	await expect(summary).toBeVisible();
	await expect(card(page, 'Paused')).toBeHidden();
	await expect(card(page, 'Finished')).toBeHidden();
	await summary.click();
	for (const name of ['Paused', 'Finished']) {
		await expect(card(page, name)).toBeVisible();
		await expect(card(page, name).getByText(/Next due/)).toHaveCount(0);
		await expect(logNow(card(page, name))).toBeVisible();
	}
	await expectAccessible(page);
});

test('with the medication module off the page says so and the course is kept and still accepts a dose', async ({
	page
}) => {
	const kid = await mia(page);
	const course = await seedCourse(page, kid, { name: 'Calpol' });
	await setModules(page, kid.id, { Medication: false });
	await page.goto(pageUrl(kid));
	await expect(
		page.getByRole('heading', { name: `Medication is switched off for ${kid.name}`, level: 2 })
	).toBeVisible();
	await expect(card(page, 'Calpol')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Add a course' })).toHaveCount(0);
	await expectAccessible(page);
	// The data is kept: the API still takes a dose for the course, listed once the module is back on.
	await postRedirect(page, `${pageUrl(kid)}?/log`, { medication: course.id, amount: '' });
	await setModules(page, kid.id, { Medication: true });
	await page.goto(pageUrl(kid));
	await expect(card(page, 'Calpol')).toContainText('Last dose logged at');
	await expect(doseLinks(page)).toHaveCount(1);
});

test('the recent doses name their course, link to the dose and filter by course', async ({
	page
}) => {
	const kid = await mia(page);
	const a = await seedCourse(page, kid, { name: 'Calpol' });
	const b = await seedCourse(page, kid, { name: 'Amoxil' });
	await seedDose(page, kid, a.id, { at: minute(-30), amount: '2.5 ml', note: 'with food' });
	const second = await seedDose(page, kid, b.id, { at: minute(-10), amount: '5 ml' });
	await page.goto(pageUrl(kid));
	await expect(doseLinks(page)).toHaveCount(2);
	await expect(doseLinks(page).first()).toContainText('Amoxil');
	await expect(recent(page).getByRole('link', { name: /^Amoxil, / })).toHaveAttribute(
		'href',
		doseUrl(kid, second.id)
	);
	await expect(recent(page)).toContainText('with food');

	await card(page, 'Calpol')
		.getByRole('link', { name: /Show doses/ })
		.click();
	await expect(page).toHaveURL(`${pageUrl(kid)}?medication=${a.id}#doses-heading`);
	const filtered = page.getByRole('region', { name: 'Doses of Calpol' });
	await expect(filtered.getByRole('listitem')).toHaveCount(1);
	await expect(filtered).not.toContainText('Amoxil');
	await expectAccessible(page);
	await page.getByRole('link', { name: 'Show all doses' }).click();
	await expect(page).toHaveURL(pageUrl(kid));
	await expect(doseLinks(page)).toHaveCount(2);
});

test('Show doses goes to the list on a phone and marks its course', async ({ page }) => {
	await page.setViewportSize(PHONE);
	const kid = await mia(page);
	const a = await seedCourse(page, kid, { name: 'Calpol' });
	await seedCourse(page, kid, { name: 'Amoxil' });
	await seedDose(page, kid, a.id, { at: minute(-30) });
	await page.goto(pageUrl(kid));
	const show = (name: string) => card(page, name).getByRole('link', { name: /Show doses/ });
	const heading = page.getByRole('heading', { name: 'Doses of Calpol' });
	await expect(show('Calpol')).not.toHaveAttribute('aria-current');
	await show('Calpol').click();
	await expect(heading).toBeInViewport();
	await expect(heading).toBeFocused();
	await expect(show('Calpol')).toHaveAttribute('aria-current', 'true');
	await expect(show('Amoxil')).not.toHaveAttribute('aria-current');
	// The filled look of a chosen chip.
	const look = (l: Locator) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
	expect(await look(show('Calpol'))).not.toBe(await look(show('Amoxil')));
	await expectAccessible(page);
	// Tapped again from the top, it goes to the list again.
	await page.evaluate(() => scrollTo(0, 0));
	await show('Calpol').click();
	await expect(heading).toBeInViewport();
});

test('an edit of the note alone keeps the rest, and the amount and time go the same way', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const given = minute(-60);
	const dose = await seedDose(page, kid, calpol.id, { at: given, amount: '2.5 ml', note: 'first' });
	await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: /^Calpol, / }),
		'Edit dose'
	);
	await untilHydrated(field(page, 'Note'));
	await expect(page).toHaveURL(doseUrl(kid, dose.id));
	await expect(page.getByText('Dose of Calpol')).toBeVisible();
	await expect(field(page, 'Given at')).toHaveValue(instantToLocalInput(given, 'UTC'));
	await expect(field(page, 'Amount')).toHaveValue('2.5 ml');
	await expect(field(page, 'Note')).toHaveValue('first');
	await expectAccessible(page);

	await field(page, 'Note').fill('after lunch');
	await saveDose(page);
	await onMedication(page, kid);
	// Only the note changed (the body sent is medication-form.spec.ts's "sends only the note …").
	await expect(
		page.getByRole('link', { name: `Calpol, ${shown(given)} 2.5 ml after lunch` })
	).toBeVisible();

	const earlier = minute(-90);
	await page.goto(doseUrl(kid, dose.id));
	await untilHydrated(field(page, 'Given at'));
	await field(page, 'Given at').fill(instantToLocalInput(earlier, 'UTC'));
	await field(page, 'Amount').fill('');
	await field(page, 'Note').fill('');
	await saveDose(page);
	await onMedication(page, kid);
	await expect(
		page.getByRole('link', { name: `Calpol, ${shown(earlier)}`, exact: true })
	).toBeVisible();
	await page.goto(doseUrl(kid, dose.id));
	await expect(field(page, 'Given at')).toHaveValue(instantToLocalInput(earlier, 'UTC'));
	await expect(field(page, 'Amount')).toHaveValue('');
	await expect(field(page, 'Note')).toHaveValue('');
});

test('a refused edit keeps what was typed and marks the field', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const given = minute(-30);
	const dose = await seedDose(page, kid, calpol.id, { at: given, amount: '2.5 ml' });
	await page.goto(doseUrl(kid, dose.id));
	await untilHydrated(field(page, 'Amount'));

	await field(page, 'Amount').fill('x'.repeat(MEDICATION_TEXT_MAX_LEN + 1));
	await field(page, 'Note').fill('typed note');
	await saveDose(page);
	await expectFieldError(
		field(page, 'Amount'),
		`Enter an amount of up to ${MEDICATION_TEXT_MAX_LEN} characters`
	);
	await expect(field(page, 'Amount')).toHaveValue('x'.repeat(MEDICATION_TEXT_MAX_LEN + 1));
	await expect(field(page, 'Note')).toHaveValue('typed note');
	// The sheet's own line above the form, and the field's message.
	await expect(page.getByRole('alert')).toHaveCount(2);
	await expect(page.getByRole('alert').first()).toHaveText('Check the fields with a message.');
	await expectAccessible(page);

	// The reader accepts it; the API refuses a time ahead of the clock.
	await field(page, 'Amount').fill('2.5 ml');
	await field(page, 'Given at').fill(instantToLocalInput(minute(24 * 60), 'UTC'));
	await saveDose(page);
	await expectFieldError(field(page, 'Given at'), 'Enter a time that is not in the future');
	await expect(field(page, 'Note')).toHaveValue('typed note');
	await expectAccessible(page);
	// Nothing was written by either refusal.
	const stored = await page.context().newPage();
	await stored.goto(doseUrl(kid, dose.id));
	await expect(field(stored, 'Note')).toHaveValue('');
	await expect(field(stored, 'Given at')).toHaveValue(instantToLocalInput(given, 'UTC'));
	await stored.close();
	// The originals are the loaded ones: fixing only the time saves the time and the note.
	const fixed = minute(-20);
	await field(page, 'Given at').fill(instantToLocalInput(fixed, 'UTC'));
	await saveDose(page);
	await onMedication(page, kid);
	await expect(
		page.getByRole('link', { name: `Calpol, ${shown(fixed)} 2.5 ml typed note` })
	).toBeVisible();
});

test('a refused amount on one course keeps its text and leaves the other courses alone', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await seedCourse(page, kid, { name: 'Amoxil' });
	await page.goto(pageUrl(kid));
	await untilHydrated(amountOf(card(page, 'Amoxil')));
	const long = 'x'.repeat(MEDICATION_TEXT_MAX_LEN + 1);
	await amountOf(card(page, 'Amoxil')).fill(long);
	await submit(logNow(card(page, 'Amoxil')));
	await expectFieldError(
		amountOf(card(page, 'Amoxil')),
		`Enter an amount of up to ${MEDICATION_TEXT_MAX_LEN} characters`
	);
	await expect(amountOf(card(page, 'Amoxil'))).toHaveValue(long);
	await expect(amountOf(card(page, 'Calpol'))).not.toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByRole('alert')).toHaveCount(1);
	await expectAccessible(page);
	await expect(page.getByText('No doses logged yet')).toBeVisible();

	await amountOf(card(page, 'Amoxil')).fill('5 ml');
	await submit(logNow(card(page, 'Amoxil')));
	await expect(card(page, 'Amoxil')).toContainText('Last dose logged at');
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(doseLinks(page)).toHaveCount(1);
});

test('a course deleted since the page loaded is said so on the page', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	await seedCourse(page, kid, { name: 'Amoxil' });
	await page.goto(pageUrl(kid));
	// Deleted on another phone.
	await postRedirect(page, `${courseUrl(kid, calpol.id)}?/delete`, {});
	await submit(logNow(card(page, 'Calpol')));
	await expect(page.getByRole('alert')).toHaveText('This course is no longer in the list');
	await expectAccessible(page);
	await expect(page.getByText('No doses logged yet')).toBeVisible();
});

for (const role of ['caregiver', 'guardian'] as const) {
	test(`a ${role} logs a dose and edits it on the kid clock`, async ({ page }) => {
		const kid = await leo(page, role === 'caregiver' ? ana : cleo);
		await seedCourse(page, kid, { name: 'Calpol' });
		await page.goto(pageUrl(kid));
		await expect(page.getByText('Times are in Europe/Madrid')).toBeVisible();
		const before = Date.now();
		await submit(logNow(card(page, 'Calpol')));
		await onMedication(page, kid);
		await expect(card(page, 'Calpol')).toContainText('Last dose logged at');
		const labels = [rfc(before), rfc(Date.now())].map((t) => shown(t, LEO.timeZone));
		expect(labels).toContain(
			/Last dose logged at (\S+)/.exec(await card(page, 'Calpol').innerText())?.[1]
		);
		await page.getByRole('link', { name: /^Calpol, / }).click();
		await untilHydrated(field(page, 'Note'));
		const local = [rfc(before), rfc(Date.now())].map((t) => instantToLocalInput(t, LEO.timeZone));
		expect(local).toContain(await field(page, 'Given at').inputValue());
		await field(page, 'Note').fill('by the book');
		await saveDose(page);
		await onMedication(page, kid);
		await expect(page.getByRole('link', { name: /^Calpol, .* by the book$/ })).toBeVisible();
	});
}

test('a parent without a grant, an unknown kid, a dose or course that is not theirs get the same 404 page', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const mine = await seedDose(page, kid, calpol.id);
	const theirs = await leo(page, cleo);
	const other = await seedCourse(page, theirs, { name: 'Elsewhere' });
	const others = await seedDose(page, theirs, other.id);
	const unknownKid = { ...kid, id: 'k-unknown' };

	await asParent(page, dan);
	const unknown = await expectNotFoundPage(page, pageUrl(unknownKid));
	expect(await expectNotFoundPage(page, pageUrl(kid))).toBe(unknown);
	expect(await expectNotFoundPage(page, doseUrl(kid, mine.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, doseUrl(unknownKid, mine.id))).toBe(unknown);

	await asParent(page, ana);
	expect(await expectNotFoundPage(page, doseUrl(kid, 'd-000000009999'))).toBe(unknown);
	expect(await expectNotFoundPage(page, doseUrl(kid, others.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, doseUrl(kid, calpol.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, doseUrl(kid, 'a b'))).toBe(unknown);
	expect(await expectNotFoundPage(page, `${pageUrl(kid)}?medication=m-000000009999`)).toBe(unknown);
	expect(await expectNotFoundPage(page, `${pageUrl(kid)}?medication=${other.id}`)).toBe(unknown);
	expect(await expectNotFoundPage(page, `${pageUrl(kid)}?medication=a%20b`)).toBe(unknown);
	expect(await expectNotFoundPage(page, `${pageUrl(kid)}?medication=`)).toBe(unknown);
});

test('a dose gone under an open edit form is the 404 page', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const dose = await seedDose(page, kid, calpol.id);
	await page.goto(doseUrl(kid, dose.id));
	await untilHydrated(field(page, 'Note'));
	await postRedirect(page, `${doseUrl(kid, dose.id)}?/delete`, {});
	await field(page, 'Note').fill('too late');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

// Hydration can close a confirm opened just before it: open it again until it stays open.
const openDoseDelete = (page: Page) =>
	expect(async () => {
		const confirm = page.getByRole('button', { name: 'Yes, delete this dose' });
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this dose', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
const deleteDose = (page: Page) =>
	submit(page.getByRole('button', { name: 'Yes, delete this dose' }));

test('a dose is deleted from its edit page behind the confirm, and the last dose follows', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const older = await seedDose(page, kid, calpol.id, { at: minute(-60) });
	const newer = await seedDose(page, kid, calpol.id, { at: minute(-10) });
	await page.goto(doseUrl(kid, newer.id));
	await expect(page.getByRole('button', { name: 'Yes, delete this dose' })).toBeHidden();
	await openDoseDelete(page);
	await expect(
		page.getByText(`This removes the dose for everyone with access to ${kid.name}.`)
	).toBeVisible();
	await expectAccessible(page);
	await deleteDose(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol')).toContainText(lastDoseLabel(older.at!, new Date(), 'UTC'));
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(recent(page).getByRole('link')).toHaveAttribute('href', doseUrl(kid, older.id));

	await page.goto(doseUrl(kid, older.id));
	await openDoseDelete(page);
	await deleteDose(page);
	await onMedication(page, kid);
	await expect(page.getByText('No doses logged yet')).toBeVisible();
	await expect(card(page, 'Calpol')).toContainText('No dose logged yet');
});

for (const role of ['caregiver', 'guardian'] as const) {
	test(`a ${role} deletes a dose`, async ({ page }) => {
		const kid = await leo(page, role === 'caregiver' ? ana : cleo);
		const course = await seedCourse(page, kid, { name: 'Calpol' });
		const dose = await seedDose(page, kid, course.id);
		await page.goto(doseUrl(kid, dose.id));
		await openDoseDelete(page);
		await deleteDose(page);
		await onMedication(page, kid);
		await expect(page.getByText('No doses logged yet')).toBeVisible();
		expect((await page.goto(doseUrl(kid, dose.id)))?.status()).toBe(404);
	});
}

test('a dose deleted under an open delete confirm is the 404 page', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	const dose = await seedDose(page, kid, calpol.id);
	await page.goto(doseUrl(kid, dose.id));
	await openDoseDelete(page);
	await postRedirect(page, `${doseUrl(kid, dose.id)}?/delete`, {});
	await page.getByRole('button', { name: 'Yes, delete this dose' }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

test('the kid page links to the medication page for every role', async ({ page }) => {
	const theirs = await leo(page, ana);
	const kid = await mia(page);
	for (const k of [kid, theirs]) {
		await page.goto(`/kids/${k.id}`);
		await page
			.getByRole('navigation', { name: 'Primary' })
			.getByRole('link', { name: /^\s*Medication/ })
			.click();
		await expect(page).toHaveURL(pageUrl(k));
		await expect(
			page.getByRole('heading', { name: 'Medication', exact: true, level: 1 })
		).toBeVisible();
	}
});

test.describe('at phone width', () => {
	test.use({ viewport: PHONE });

	test('long unbroken texts do not overflow the page at phone width', async ({ page }) => {
		const kid = await mia(page);
		const name = 'w'.repeat(MEDICATION_TEXT_MAX_LEN);
		const text = 'd'.repeat(MEDICATION_TEXT_MAX_LEN);
		const note = 'n'.repeat(200);
		const course = await seedCourse(page, kid, {
			name,
			dose: text,
			times: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
		});
		const dose = await seedDose(page, kid, course.id, { amount: text, note });
		await page.goto(pageUrl(kid));
		await untilHydrated(amountOf(page));
		await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
		expect(await overflows(page)).toBe(false);
		await amountOf(page).fill(text);
		expect(await overflows(page)).toBe(false);
		await submit(logNow(page));
		await onMedication(page, kid);
		expect(await overflows(page)).toBe(false);
		await expectAccessible(page);

		await page.goto(doseUrl(kid, dose.id));
		await expect(field(page, 'Note')).toHaveValue(note);
		expect(await overflows(page)).toBe(false);
		await expectAccessible(page);
	});

	test('the switched-off card wraps a long kid name at phone width', async ({ page }) => {
		const name = 'w'.repeat(KID_NAME_MAX_LEN);
		const kid = await mia(page, name);
		await setModules(page, kid.id, { Medication: false });
		await page.goto(pageUrl(kid));
		await expect(page.getByText(`Medication is switched off for ${name}`)).toBeVisible();
		// Only the card's sentence is measured.
		const box = await page.getByText(`Medication is switched off for ${name}`).boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	});

	test('long unbroken texts and twelve time fields do not overflow the course pages at phone width', async ({
		page
	}) => {
		const kid = await mia(page);
		const name = 'w'.repeat(MEDICATION_TEXT_MAX_LEN);
		const text = 'd'.repeat(MEDICATION_TEXT_MAX_LEN);
		const note = 'n'.repeat(200);
		await page.goto(newUrl(kid));
		await untilHydrated(field(page, 'Name'));
		await field(page, 'Name').fill(name);
		await field(page, 'Dose').fill(text);
		await field(page, 'Note').fill(note);
		expect(await overflows(page)).toBe(false);
		await kindRadio(page, FIXED).check();
		await expect(time(page, MAX_SCHEDULE_TIMES)).toBeVisible();
		expect(await overflows(page)).toBe(false);
		await kindRadio(page, EVERY).check();
		await hoursInput(page).fill('999');
		await saveCourse(page);
		await expect(field(page, 'Name')).toHaveValue(name);
		expect(await overflows(page)).toBe(false);
		await expectAccessible(page);

		const course = await seedCourse(page, kid, {
			name,
			dose: text,
			note,
			times: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00']
		});
		await page.goto(courseUrl(kid, course.id));
		await expect(field(page, 'Name')).toHaveValue(name);
		expect(await overflows(page)).toBe(false);
		await openDelete(page);
		expect(await overflows(page)).toBe(false);
		await expectAccessible(page);
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a logged dose is confirmed by a status line with Undo', async ({ page }) => {
		const kid = await mia(page);
		const calpol = await seedCourse(page, kid, { name: 'Calpol' });
		const other = await seedCourse(page, kid, { name: 'Amoxil' });
		await seedDose(page, kid, other.id);
		await page.goto(`${pageUrl(kid)}?medication=${calpol.id}`);
		await logNow(card(page, 'Calpol')).click();
		const line = page.getByRole('status').filter({ hasText: 'Dose logged' });
		await expect(line).toBeVisible();
		expect(new URL(page.url()).searchParams.get('medication')).toBe(calpol.id);
		const id = new URL(page.url()).searchParams.get('logged')!;
		// A reload logs nothing again.
		await page.reload();
		await expect(page.getByRole('link', { name: /^Calpol, / })).toHaveCount(1);
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(line).toHaveCount(0);
		await expect(page.getByRole('link', { name: /^Calpol, / })).toHaveCount(0);
		await expect(page.getByRole('link', { name: /^Amoxil, / })).toHaveCount(1);

		// A dose that is gone, one that never was, no id at all and another child's dose say nothing.
		const sibling = await newKid(page, { name: 'Nell', birthDate: MIA_BIRTH });
		const theirs = await seedDose(
			page,
			sibling,
			(await seedCourse(page, sibling, { name: 'Iron' })).id
		);
		for (const unknown of [id, '00000000-0000-4000-8000-000000000000', 'x', theirs.id]) {
			await page.goto(`${pageUrl(kid)}?logged=${unknown}`);
			await expect(page.getByRole('heading', { level: 1, name: 'Medication' })).toBeVisible();
			await expect(line).toHaveCount(0);
			await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
		}
	});

	test('log a dose with and without an amount, fail on a long amount and fix it', async ({
		page
	}) => {
		const kid = await mia(page);
		await seedCourse(page, kid, { name: 'Calpol' });
		await page.goto(pageUrl(kid));
		await expect(logNow(page)).toBeVisible();
		// The redirect's address carries the new dose's id, for the line that confirms it.
		const onLogged = () => page.waitForURL(new RegExp(`${pageUrl(kid)}\\?logged=[A-Za-z0-9-]+$`));
		await submit(logNow(page));
		await onLogged();
		await expect(card(page, 'Calpol')).toContainText('Last dose logged at');
		await expect(page.getByRole('link', { name: /^Calpol, \d{2}:\d{2}$/ })).toBeVisible();

		const long = 'x'.repeat(MEDICATION_TEXT_MAX_LEN + 1);
		await amountOf(page).fill(long);
		await submit(logNow(page));
		await expectFieldError(
			amountOf(page),
			`Enter an amount of up to ${MEDICATION_TEXT_MAX_LEN} characters`
		);
		await expect(amountOf(page)).toHaveValue(long);
		await expect(doseLinks(page)).toHaveCount(1);

		await amountOf(page).fill('2.5 ml');
		await submit(logNow(page));
		await onLogged();
		await expect(amountOf(page)).toHaveValue('');
		await expect(doseLinks(page)).toHaveCount(2);
		await expect(page.getByRole('link', { name: /^Calpol, \d{2}:\d{2} 2\.5 ml$/ })).toBeVisible();
	});

	test('edit a dose: the note alone, then a refused amount that keeps its text', async ({
		page
	}) => {
		const kid = await mia(page);
		const calpol = await seedCourse(page, kid, { name: 'Calpol' });
		const at = minute(-30);
		const dose = await seedDose(page, kid, calpol.id, { at, amount: '2.5 ml' });
		await page.goto(pageUrl(kid));
		await page.getByRole('link', { name: /^Calpol, / }).click();
		await expect(page).toHaveURL(doseUrl(kid, dose.id));
		await field(page, 'Note').fill('no script');
		await saveDose(page);
		await onMedication(page, kid);
		await expect(
			page.getByRole('link', { name: `Calpol, ${shown(at)} 2.5 ml no script` })
		).toBeVisible();

		await page.goto(doseUrl(kid, dose.id));
		await field(page, 'Amount').fill('x'.repeat(MEDICATION_TEXT_MAX_LEN + 1));
		await saveDose(page);
		await expectFieldError(
			field(page, 'Amount'),
			`Enter an amount of up to ${MEDICATION_TEXT_MAX_LEN} characters`
		);
		await expect(field(page, 'Note')).toHaveValue('no script');
		await field(page, 'Amount').fill('5 ml');
		await saveDose(page);
		await onMedication(page, kid);
		await expect(
			page.getByRole('link', { name: `Calpol, ${shown(at)} 5 ml no script` })
		).toBeVisible();
	});

	test('delete a dose in two steps: the button exists only inside the opened details', async ({
		page
	}) => {
		const kid = await mia(page);
		const calpol = await seedCourse(page, kid, { name: 'Calpol' });
		const dose = await seedDose(page, kid, calpol.id);
		await page.goto(doseUrl(kid, dose.id));
		await expect(page.getByRole('button', { name: 'Yes, delete this dose' })).toBeHidden();
		await openDoseDelete(page);
		await deleteDose(page);
		await onMedication(page, kid);
		await expect(page.getByText('No doses logged yet')).toBeVisible();
		await expect(card(page, 'Calpol')).toContainText('No dose logged yet');
	});

	test('the ended and inactive courses open and close without a script', async ({ page }) => {
		const kid = await mia(page);
		await seedCourse(page, kid, { name: 'Paused', active: false });
		await page.goto(pageUrl(kid));
		await expect(card(page, 'Paused')).toBeHidden();
		await page.getByText('Ended and inactive courses (1)').click();
		await expect(card(page, 'Paused')).toBeVisible();
	});
});

// Course create, edit and delete.
const saveCourse = (page: Page) => submit(page.getByRole('button', { name: 'Save', exact: true }));
const kindRadio = (page: Page, label: string) => page.getByRole('radio', { name: label });
const deleteCourse = (page: Page) =>
	submit(page.getByRole('button', { name: 'Yes, delete this course' }));
// Hydration can close a confirm opened just before it: open it again until it stays open.
const openDelete = (page: Page) =>
	expect(async () => {
		const confirm = page.getByRole('button', { name: 'Yes, delete this course' });
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this course', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
const hoursInput = (page: Page) => field(page, 'Hours between doses');
const time = (page: Page, n: number) => field(page, `Time ${n}`);
const AS_NEEDED = 'As needed';
const FIXED = 'At fixed times';
const EVERY = 'Every few hours';

/** The course's edit page, as stored. */
async function expectCourse(
	page: Page,
	kid: Kid,
	id: string,
	c: {
		kind: string;
		times?: string[];
		hours?: string;
		endOn?: string;
		active?: boolean;
		note?: string;
	}
) {
	await page.goto(courseUrl(kid, id));
	await expect(kindRadio(page, c.kind)).toBeChecked();
	for (const [i, t] of (c.times ?? []).entries()) await expect(time(page, i + 1)).toHaveValue(t);
	if (c.times) await expect(time(page, c.times.length + 1)).toHaveValue('');
	if (c.hours !== undefined) await expect(hoursInput(page)).toHaveValue(c.hours);
	if (c.endOn !== undefined) await expect(field(page, 'Last day (optional)')).toHaveValue(c.endOn);
	if (c.active !== undefined) {
		await expect(field(page, 'Active')).toBeChecked({ checked: c.active });
	}
	if (c.note !== undefined) await expect(field(page, 'Note')).toHaveValue(c.note);
}

test('a fixed-times course is created through the form and listed with its times in order', async ({
	page
}) => {
	const kid = await mia(page);
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Add a course' }),
		'Add a course'
	);
	await expect(page).toHaveURL(newUrl(kid));
	await expect(sheet.getByText('Times are in UTC')).toBeVisible();
	await expect(kindRadio(page, AS_NEEDED)).toBeChecked();
	await expect(field(page, 'Active')).toBeChecked();
	await expectAccessible(page);

	await field(page, 'Name').fill('  Calpol ');
	await field(page, 'Dose').fill('2.5 ml');
	await kindRadio(page, FIXED).check();
	await expect(time(page, 1)).toBeVisible();
	await expect(time(page, MAX_SCHEDULE_TIMES)).toBeVisible();
	await expect(hoursInput(page)).toBeHidden();
	await time(page, 1).fill('20:00');
	await time(page, 2).fill('08:00');
	await time(page, 3).fill('12:30');
	await expectAccessible(page);
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol')).toHaveCount(1);
	await expect(card(page, 'Calpol')).toContainText('2.5 ml');
	await expect(card(page, 'Calpol')).toContainText('08:00, 12:30, 20:00');
	await expect(card(page, 'Calpol')).toContainText('No dose logged yet');
	await expect(card(page, 'Calpol')).toContainText(/Next due/);
});

test('an every-N-hours course is created with a start on the kid clock, a last day, a note and unticked', async ({
	page
}) => {
	const kid = await mia(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	const start = minute(-90);
	const last = ymd(Date.now() + 3 * 24 * H);
	await field(page, 'Name').fill('Amoxil');
	await field(page, 'Dose').fill('5 ml');
	await kindRadio(page, EVERY).check();
	await expect(hoursInput(page)).toBeVisible();
	await expect(time(page, 1)).toBeHidden();
	await hoursInput(page).fill('6');
	await field(page, 'Start').fill(instantToLocalInput(start, 'UTC'));
	await field(page, 'Last day (optional)').fill(last);
	await field(page, 'Note').fill('finish the bottle');
	await field(page, 'Active').uncheck();
	await expectAccessible(page);
	await saveCourse(page);
	await onMedication(page, kid);
	// Inactive: behind the details, with no next due.
	await expect(card(page, 'Amoxil')).toBeHidden();
	await page.getByText('Ended and inactive courses (1)').click();
	await expect(card(page, 'Amoxil')).toContainText(
		`Every 6 hours from ${instantToLocalInput(start, 'UTC').slice(-5)}`
	);
	await expect(card(page, 'Amoxil')).toContainText('5 ml');
	await expect(card(page, 'Amoxil').getByText(/Next due/)).toHaveCount(0);
	const id = (await page.getByRole('link', { name: 'Edit Amoxil' }).getAttribute('href'))!
		.split('/')
		.at(-1)!;
	await expectCourse(page, kid, id, {
		kind: EVERY,
		hours: '6',
		endOn: last,
		active: false,
		note: 'finish the bottle'
	});
	await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(start, 'UTC'));

	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await field(page, 'Name').fill('Vitamin D');
	await field(page, 'Dose').fill('1 drop');
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Vitamin D')).toContainText('As needed');
});

test('the schedule fields follow the chosen kind and keep what was typed in the other', async ({
	page
}) => {
	const kid = await mia(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await expect(time(page, 1)).toBeHidden();
	await expect(hoursInput(page)).toBeHidden();
	await kindRadio(page, FIXED).check();
	await time(page, 1).fill('09:00');
	await kindRadio(page, EVERY).check();
	await expect(time(page, 1)).toBeHidden();
	await hoursInput(page).fill('4');
	await kindRadio(page, FIXED).check();
	await expect(time(page, 1)).toHaveValue('09:00');
	await kindRadio(page, AS_NEEDED).check();
	await expect(time(page, 1)).toBeHidden();
	await expect(hoursInput(page)).toBeHidden();
});

test('a refused new course keeps every typed value and marks the field', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await field(page, 'Name').fill('Calpol');
	await field(page, 'Dose').fill('');
	await kindRadio(page, FIXED).check();
	await time(page, 1).fill('08:00');
	await field(page, 'Note').fill('typed note');
	await saveCourse(page);
	await expectFieldError(
		field(page, 'Dose'),
		`Enter a dose of up to ${MEDICATION_TEXT_MAX_LEN} characters`
	);
	await expect(field(page, 'Name')).toHaveValue('Calpol');
	await expect(kindRadio(page, FIXED)).toBeChecked();
	await expect(time(page, 1)).toHaveValue('08:00');
	await expect(field(page, 'Note')).toHaveValue('typed note');
	// The sheet's own line above the form, and the field's message.
	await expect(page.getByRole('alert')).toHaveCount(2);
	await expect(page.getByRole('alert').first()).toHaveText('Check the fields with a message.');
	await expectAccessible(page);

	await field(page, 'Dose').fill('2.5 ml');
	await time(page, 2).fill('08:00');
	await saveCourse(page);
	await expect(page.getByRole('alert').last()).toContainText('Choose as needed');
	await expect(page.getByRole('radiogroup')).toHaveAttribute('aria-invalid', 'true');
	await expect(time(page, 2)).toHaveValue('08:00');
	await expectAccessible(page);

	await time(page, 1).fill('23:50');
	await time(page, 2).fill('00:10');
	await saveCourse(page);
	await expectFieldError(time(page, 2), 'Leave at least 30 minutes between two times.');
	await expect(time(page, 1)).toHaveValue('23:50');
	await expect(time(page, 2)).toHaveValue('00:10');

	await kindRadio(page, EVERY).check();
	await hoursInput(page).fill(String(MAX_EVERY_HOURS + 1));
	await saveCourse(page);
	await expectFieldError(hoursInput(page), 'Choose as needed');
	await expect(hoursInput(page)).toHaveValue(String(MAX_EVERY_HOURS + 1));
	// None of the refusals made a course.
	const other = await page.context().newPage();
	await other.goto(pageUrl(kid));
	await expect(other.getByText('No courses yet')).toBeVisible();
	await other.close();

	await hoursInput(page).fill('8');
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol')).toContainText('Every 8 hours from');
	await expect(card(page, 'Calpol')).toContainText('2.5 ml');
	const id = (await page.getByRole('link', { name: 'Edit Calpol' }).getAttribute('href'))!
		.split('/')
		.at(-1)!;
	await expectCourse(page, kid, id, { kind: EVERY, hours: '8', note: 'typed note' });
});

test('the API refusals of the start and the last day land on their inputs, values kept', async ({
	page
}) => {
	const kid = await mia(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await field(page, 'Name').fill('Calpol');
	await field(page, 'Dose').fill('2.5 ml');
	// The day before the birth date.
	await field(page, 'Start').fill('2026-07-07T10:00');
	await saveCourse(page);
	await expectFieldError(field(page, 'Start'), 'Enter a start that is not before the birth date');
	await expect(field(page, 'Start')).toHaveValue('2026-07-07T10:00');
	await expect(field(page, 'Name')).toHaveValue('Calpol');

	const past = ymd(Date.now() - 3 * 24 * H);
	await field(page, 'Start').fill(instantToLocalInput(minute(-60), 'UTC'));
	await field(page, 'Last day (optional)').fill(past);
	await saveCourse(page);
	await expectFieldError(
		field(page, 'Last day (optional)'),
		'Enter a last day that is a real date'
	);
	await expect(field(page, 'Last day (optional)')).toHaveValue(past);
	await expectAccessible(page);

	await field(page, 'Last day (optional)').fill('');
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol')).toHaveCount(1);
});

test('the course cap is said on the form, values kept', async ({ page }) => {
	const kid = await mia(page);
	for (let i = 0; ; i++) {
		const r = await postForm(page, `${newUrl(kid)}?/save`, {
			name: `C${i}`,
			dose: '1',
			kind: 'none',
			active: 'on'
		});
		if (r.status() !== 303) {
			expect(i).toBeGreaterThan(0);
			break;
		}
	}
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await field(page, 'Name').fill('One too many');
	await field(page, 'Dose').fill('1 ml');
	await saveCourse(page);
	await expect(page.getByRole('alert')).toHaveText(
		'This child has the maximum number of medication courses'
	);
	await expect(field(page, 'Name')).toHaveValue('One too many');
	await expectAccessible(page);
});

test('the edit page shows the stored course and an edit of the note alone keeps the rest', async ({
	page
}) => {
	const kid = await mia(page);
	const start = minute(-60);
	const last = ymd(Date.now() + 5 * 24 * H);
	const calpol = await seedCourse(page, kid, {
		name: 'Calpol',
		dose: '2.5 ml',
		times: ['20:00', '08:00'],
		start,
		endOn: last,
		note: 'first'
	});
	await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Edit Calpol', exact: true }),
		'Edit course'
	);
	await untilHydrated(field(page, 'Note'));
	await expect(page).toHaveURL(courseUrl(kid, calpol.id));
	await expect(field(page, 'Name')).toHaveValue('Calpol');
	await expect(field(page, 'Dose')).toHaveValue('2.5 ml');
	await expect(kindRadio(page, FIXED)).toBeChecked();
	await expect(time(page, 1)).toHaveValue('08:00');
	await expect(time(page, 2)).toHaveValue('20:00');
	await expect(time(page, 3)).toHaveValue('');
	await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(start, 'UTC'));
	await expect(field(page, 'Last day (optional)')).toHaveValue(last);
	await expect(field(page, 'Active')).toBeChecked();
	await expect(field(page, 'Note')).toHaveValue('first');
	await expectAccessible(page);

	await field(page, 'Note').fill('after lunch');
	await saveCourse(page);
	await onMedication(page, kid);
	await expectCourse(page, kid, calpol.id, {
		kind: FIXED,
		times: ['08:00', '20:00'],
		endOn: last,
		note: 'after lunch'
	});
	await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(start, 'UTC'));

	// Saving the form untouched still succeeds (it sends nothing: medication-form.spec.ts).
	await saveCourse(page);
	await onMedication(page, kid);
	await expectCourse(page, kid, calpol.id, { kind: FIXED, note: 'after lunch' });
});

test('an edit saves the whole schedule when it changed, a cleared last day and the flag when toggled', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, {
		name: 'Calpol',
		times: ['08:00', '20:00'],
		endOn: ymd(Date.now() + 5 * 24 * H)
	});
	await page.goto(courseUrl(kid, calpol.id));
	await untilHydrated(field(page, 'Name'));

	await time(page, 3).fill('13:00');
	await field(page, 'Name').fill('Calpol Plus');
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol Plus')).toContainText('08:00, 13:00, 20:00');

	await page.goto(courseUrl(kid, calpol.id));
	await untilHydrated(field(page, 'Name'));
	await kindRadio(page, EVERY).check();
	await hoursInput(page).fill('8');
	await field(page, 'Last day (optional)').fill('');
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol Plus')).toContainText('Every 8 hours from');

	await page.goto(courseUrl(kid, calpol.id));
	await untilHydrated(field(page, 'Name'));
	await expect(kindRadio(page, EVERY)).toBeChecked();
	await expect(hoursInput(page)).toHaveValue('8');
	await expect(field(page, 'Last day (optional)')).toHaveValue('');
	await field(page, 'Active').uncheck();
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol Plus')).toBeHidden();

	await page.goto(courseUrl(kid, calpol.id));
	await untilHydrated(field(page, 'Name'));
	await expect(field(page, 'Active')).not.toBeChecked();
	await kindRadio(page, AS_NEEDED).check();
	await field(page, 'Active').check();
	await saveCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Calpol Plus')).toContainText('As needed');
});

test('a refused edit keeps what was typed and the originals stay the loaded ones', async ({
	page
}) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol', note: 'first' });
	await page.goto(courseUrl(kid, calpol.id));
	await untilHydrated(field(page, 'Name'));

	await field(page, 'Name').fill('');
	await field(page, 'Note').fill('typed note');
	await saveCourse(page);
	await expectFieldError(
		field(page, 'Name'),
		`Enter a name of up to ${MEDICATION_TEXT_MAX_LEN} characters`
	);
	await expect(field(page, 'Note')).toHaveValue('typed note');
	// The sheet's own line above the form, and the field's message.
	await expect(page.getByRole('alert')).toHaveCount(2);
	await expect(page.getByRole('alert').first()).toHaveText('Check the fields with a message.');
	await expectAccessible(page);

	// The reader accepts it; the API refuses a last day before the start.
	await field(page, 'Name').fill('Calpol');
	await field(page, 'Last day (optional)').fill(MIA_BIRTH);
	await saveCourse(page);
	await expectFieldError(
		field(page, 'Last day (optional)'),
		'Enter a last day that is a real date'
	);
	await expect(field(page, 'Note')).toHaveValue('typed note');
	const stored = await page.context().newPage();
	await expectCourse(stored, kid, calpol.id, { kind: AS_NEEDED, note: 'first' });
	await stored.close();
	// Fixing only the last day saves the note alone.
	await field(page, 'Last day (optional)').fill('');
	await saveCourse(page);
	await onMedication(page, kid);
	await expectCourse(page, kid, calpol.id, { kind: AS_NEEDED, endOn: '', note: 'typed note' });
	await expect(field(page, 'Name')).toHaveValue('Calpol');
});

test('the delete confirm names how many doses go with the course, and they go', async ({
	page
}) => {
	const kid = await mia(page);
	const doomed = await seedCourse(page, kid, { name: 'Doomed' });
	const kept = await seedCourse(page, kid, { name: 'Kept' });
	for (let i = 0; i < 12; i++) await seedDose(page, kid, doomed.id, { at: minute(-60 - i) });
	await seedDose(page, kid, kept.id);
	await page.goto(courseUrl(kid, doomed.id));
	await expect(page.getByRole('button', { name: 'Yes, delete this course' })).toBeHidden();
	await openDelete(page);
	await expect(
		page.getByText('This also deletes the 12 doses logged for this course')
	).toBeVisible();
	await expectAccessible(page);
	await deleteCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'Doomed')).toHaveCount(0);
	await expect(card(page, 'Kept')).toBeVisible();
	await expect(doseLinks(page)).toHaveCount(1);
	await expect(doseLinks(page)).toContainText('Kept');
	expect((await page.goto(courseUrl(kid, doomed.id)))?.status()).toBe(404);
});

test('the delete confirm says one dose and no doses correctly', async ({ page }) => {
	const kid = await mia(page);
	const one = await seedCourse(page, kid, { name: 'One' });
	const none = await seedCourse(page, kid, { name: 'None' });
	await seedDose(page, kid, one.id);
	await page.goto(courseUrl(kid, one.id));
	await openDelete(page);
	await expect(page.getByText('This also deletes the 1 dose logged for this course')).toBeVisible();
	await page.goto(courseUrl(kid, none.id));
	await openDelete(page);
	await expect(
		page.getByText('This also deletes the 0 doses logged for this course')
	).toBeVisible();
	await deleteCourse(page);
	await onMedication(page, kid);
	await expect(card(page, 'None')).toHaveCount(0);
	await expect(card(page, 'One')).toHaveCount(1);
});

for (const role of ['caregiver', 'guardian'] as const) {
	test(`a ${role} creates, edits and deletes a course on the kid clock`, async ({ page }) => {
		const kid = await leo(page, role === 'caregiver' ? ana : cleo);
		await page.goto(newUrl(kid));
		await untilHydrated(field(page, 'Name'));
		await expect(page.getByText('Times are in Europe/Madrid')).toBeVisible();
		const start = minute(-120);
		await field(page, 'Name').fill('Calpol');
		await field(page, 'Dose').fill('2.5 ml');
		await kindRadio(page, EVERY).check();
		await hoursInput(page).fill('6');
		await field(page, 'Start').fill(instantToLocalInput(start, 'Europe/Madrid'));
		await saveCourse(page);
		await onMedication(page, kid);
		await expect(card(page, 'Calpol')).toContainText(
			`Every 6 hours from ${instantToLocalInput(start, 'Europe/Madrid').slice(-5)}`
		);

		await page.getByRole('link', { name: 'Edit Calpol', exact: true }).click();
		await untilHydrated(field(page, 'Note'));
		await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(start, 'Europe/Madrid'));
		const path = new URL(page.url()).pathname;
		await field(page, 'Note').fill('by the book');
		await saveCourse(page);
		await onMedication(page, kid);
		await page.goto(path);
		await expect(field(page, 'Note')).toHaveValue('by the book');
		await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(start, 'Europe/Madrid'));

		await openDelete(page);
		await deleteCourse(page);
		await onMedication(page, kid);
		await expect(page.getByText('No courses yet')).toBeVisible();
	});
}

test('the course pages answer the same 404 page for no grant, an unknown kid and a course that is not theirs', async ({
	page
}) => {
	const kid = await mia(page);
	const mine = await seedCourse(page, kid, { name: 'Calpol' });
	const theirs = await leo(page, cleo);
	const other = await seedCourse(page, theirs, { name: 'Elsewhere' });
	const unknownKid = { ...kid, id: 'k-unknown' };
	await asParent(page, dan);
	const unknown = await expectNotFoundPage(page, pageUrl(unknownKid));
	expect(await expectNotFoundPage(page, newUrl(kid))).toBe(unknown);
	expect(await expectNotFoundPage(page, newUrl(unknownKid))).toBe(unknown);
	expect(await expectNotFoundPage(page, courseUrl(kid, mine.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, courseUrl(unknownKid, mine.id))).toBe(unknown);

	await asParent(page, ana);
	expect(await expectNotFoundPage(page, courseUrl(kid, 'm-000000009999'))).toBe(unknown);
	expect(await expectNotFoundPage(page, courseUrl(kid, other.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, courseUrl(kid, 'a b'))).toBe(unknown);
	expect(await expectNotFoundPage(page, newUrl(unknownKid))).toBe(unknown);
});

test('a course gone under an open edit form or an open delete confirm is the 404 page', async ({
	page
}) => {
	const kid = await mia(page);
	const first = await seedCourse(page, kid, { name: 'First' });
	const second = await seedCourse(page, kid, { name: 'Second' });
	await page.goto(courseUrl(kid, first.id));
	await untilHydrated(field(page, 'Note'));
	await postRedirect(page, `${courseUrl(kid, first.id)}?/delete`, {});
	await field(page, 'Note').fill('too late');
	await saveCourse(page);
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();

	await page.goto(courseUrl(kid, second.id));
	await openDelete(page);
	await postRedirect(page, `${courseUrl(kid, second.id)}?/delete`, {});
	await deleteCourse(page);
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

test('the course pages work with the medication module off', async ({ page }) => {
	const kid = await mia(page);
	const calpol = await seedCourse(page, kid, { name: 'Calpol' });
	await setModules(page, kid.id, { Medication: false });
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Name'));
	await field(page, 'Name').fill('Amoxil');
	await field(page, 'Dose').fill('5 ml');
	await saveCourse(page);
	await onMedication(page, kid);
	await page.goto(courseUrl(kid, calpol.id));
	await expect(field(page, 'Name')).toHaveValue('Calpol');
	// Both courses are kept: they list again once the module is back on.
	await setModules(page, kid.id, { Medication: true });
	await page.goto(pageUrl(kid));
	await expect(card(page, 'Amoxil')).toHaveCount(1);
	await expect(card(page, 'Calpol')).toHaveCount(1);
});

const pausedNote = (name: string) => `Medication is switched off for ${name}`;
const turnOnLink = (page: Page) => page.getByRole('link', { name: 'Open modules' });

test('the medication page has no switched-off card while the module is on', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(pageUrl(kid));
	await onMedication(page, kid);
	await expect(page.getByText('is switched off for')).toHaveCount(0);
	await expect(turnOnLink(page)).toHaveCount(0);
	await expectAccessible(page);
});

test('a guardian sees the switched-off card with a link to the modules page, and no courses or add link', async ({
	page
}) => {
	const kid = await mia(page);
	await seedCourse(page, kid, { name: 'Calpol' });
	await setModules(page, kid.id, { Medication: false });
	await page.goto(pageUrl(kid));
	await onMedication(page, kid);
	await expect(page.getByText(pausedNote(kid.name))).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
	await expect(card(page, 'Calpol')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Add a course' })).toHaveCount(0);
	await expectAccessible(page);
	await turnOnLink(page).click();
	await expect(page).toHaveURL(`/kids/${kid.id}/modules`);
});

for (const [role, expected] of [
	['caregiver', false],
	['guardian', true]
] as const) {
	test(`a ${role} of Leo sees the switched-off card ${expected ? 'with' : 'without'} the modules link`, async ({
		page
	}) => {
		const kid = await leo(page, cleo);
		await setModules(page, kid.id, { Medication: false });
		await asParent(page, expected ? cleo : ana);
		await page.goto(pageUrl(kid));
		await onMedication(page, kid);
		await expect(page.getByText(pausedNote('Leo'))).toBeVisible();
		await expect(turnOnLink(page)).toHaveCount(expected ? 1 : 0);
		await expect(page.getByText('A guardian can switch it on.')).toHaveCount(expected ? 0 : 1);
		await expectAccessible(page);
	});
}

test.describe('the switched-off card without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the server renders the card and the link', async ({ page }) => {
		const kid = await mia(page);
		await setModules(page, kid.id, { Medication: false });
		await page.goto(pageUrl(kid));
		await expect(page.getByText(pausedNote(kid.name))).toBeVisible();
		await turnOnLink(page).click();
		await expect(page).toHaveURL(`/kids/${kid.id}/modules`);
	});
});

test.describe('the course pages without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('create a fixed-times course: the radio shows its fields, a refusal keeps them', async ({
		page
	}) => {
		const kid = await mia(page);
		await page.goto(newUrl(kid));
		await expect(time(page, 1)).toBeHidden();
		await kindRadio(page, FIXED).check();
		await expect(time(page, 1)).toBeVisible();
		await field(page, 'Name').fill('Calpol');
		await time(page, 1).fill('20:00');
		await time(page, 2).fill('08:00');
		await saveCourse(page);
		await expectFieldError(
			field(page, 'Dose'),
			`Enter a dose of up to ${MEDICATION_TEXT_MAX_LEN} characters`
		);
		await expect(field(page, 'Name')).toHaveValue('Calpol');
		await expect(kindRadio(page, FIXED)).toBeChecked();
		await expect(time(page, 1)).toHaveValue('20:00');
		await field(page, 'Dose').fill('2.5 ml');
		await saveCourse(page);
		await onMedication(page, kid);
		await expect(card(page, 'Calpol')).toHaveCount(1);
		await expect(card(page, 'Calpol')).toContainText('08:00, 20:00');
		await expect(card(page, 'Calpol')).toContainText('2.5 ml');
	});

	test('create an every-N-hours course and leave the box unticked', async ({ page }) => {
		const kid = await mia(page);
		await page.goto(newUrl(kid));
		await field(page, 'Name').fill('Amoxil');
		await field(page, 'Dose').fill('5 ml');
		await kindRadio(page, EVERY).check();
		await hoursInput(page).fill('12');
		await field(page, 'Active').uncheck();
		await saveCourse(page);
		await onMedication(page, kid);
		await page.getByText('Ended and inactive courses (1)').click();
		await expect(card(page, 'Amoxil')).toContainText('Every 12 hours from');
		const id = (await page.getByRole('link', { name: 'Edit Amoxil' }).getAttribute('href'))!
			.split('/')
			.at(-1)!;
		await expectCourse(page, kid, id, { kind: EVERY, hours: '12', active: false });
	});

	test('edit the note alone, then change the schedule and clear the last day', async ({ page }) => {
		const kid = await mia(page);
		const calpol = await seedCourse(page, kid, {
			name: 'Calpol',
			times: ['08:00'],
			endOn: ymd(Date.now() + 4 * 24 * H)
		});
		await page.goto(pageUrl(kid));
		await page.getByRole('link', { name: 'Edit Calpol', exact: true }).click();
		await expect(page).toHaveURL(courseUrl(kid, calpol.id));
		await field(page, 'Note').fill('no script');
		await saveCourse(page);
		await onMedication(page, kid);
		await expectCourse(page, kid, calpol.id, { kind: FIXED, times: ['08:00'], note: 'no script' });

		await time(page, 2).fill('20:00');
		await field(page, 'Last day (optional)').fill('');
		await saveCourse(page);
		await onMedication(page, kid);
		await expectCourse(page, kid, calpol.id, {
			kind: FIXED,
			times: ['08:00', '20:00'],
			endOn: '',
			note: 'no script'
		});
	});

	test('delete a course in two steps: the button exists only inside the opened details', async ({
		page
	}) => {
		const kid = await mia(page);
		const calpol = await seedCourse(page, kid, { name: 'Calpol' });
		await seedDose(page, kid, calpol.id);
		await seedDose(page, kid, calpol.id);
		await page.goto(courseUrl(kid, calpol.id));
		await expect(page.getByRole('button', { name: 'Yes, delete this course' })).toBeHidden();
		await openDelete(page);
		await expect(
			page.getByText('This also deletes the 2 doses logged for this course')
		).toBeVisible();
		await deleteCourse(page);
		await onMedication(page, kid);
		await expect(page.getByText('No courses yet')).toBeVisible();
		await expect(page.getByText('No doses logged yet')).toBeVisible();
	});
});
