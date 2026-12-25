import { expect, test, type Locator, type Page } from '@playwright/test';
import { MILESTONE_TEXT_MAX, NOTE_MAX_LEN } from '../src/lib/constants';
import { dayLabel } from '../src/lib/dates';
import { todayIn } from '../src/lib/format';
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
	postRedirect,
	searchOf,
	setModules,
	share,
	submit,
	untilHydrated,
	type NewKid,
	type ParentSession
} from './hbt';

// The Milestones page, its one-tap Reached form, the create and edit pages (legacy milestones.spec.ts) against the real
// API and its CDC catalog (api/internal/milestones/data/cdc.csv): the stub's one made-up item per age and domain is a
// real item here. Children are born the right time ago for their age, as the stub's were; what a save sent is read
// back through the pages, and the exact bodies are ui/e2e/unit/server/milestone-form.spec.ts's.

type Kid = Awaited<ReturnType<typeof newKid>>;

const MS_PER_DAY = 86_400_000;
const TODAY = todayIn('UTC');
const reachedLabel = (date: string) => `Reached on ${dayLabel(date, new Date(), 'UTC')}`;
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10);
// The date months (and days) before today.
function ago(months: number, days = 0) {
	const d = new Date(`${TODAY}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() - months);
	return addDays(d.toISOString().slice(0, 10), -days);
}
const TITLES = [
	'By 2 months',
	'By 4 months',
	'By 6 months',
	'By 9 months',
	'By 1 year',
	'By 15 months',
	'By 18 months',
	'By 2 years',
	'By 30 months',
	'By 3 years',
	'By 4 years',
	'By 5 years'
];
const CURRENT = 'Current list for this age';
const NOTE_OFF = (name: string) => `Milestones is switched off for ${name}`;
const DENYLIST = [
	'late',
	'behind',
	'delayed',
	'delay',
	'normal',
	'abnormal',
	'typical',
	'atypical',
	'on track',
	'ahead',
	'missed',
	'missing',
	'concern',
	'worry',
	'should',
	'red flag',
	'warning'
];

// CDC items, one per list and domain a test reads (the stub's "Stub item 9m-se-1" and so on).
const ITEM = {
	se9: { id: '9m-se-looks-when-you', text: 'Looks when you call her name' },
	lc9: { id: '9m-lc-lifts-arms-up', text: 'Lifts arms up to be picked up' },
	cg9: { id: '9m-cg-bangs-two-things', text: 'Bangs two things together' },
	mp9: { id: '9m-mp-sits-without-support', text: 'Sits without support' },
	mp36: { id: '36m-mp-uses-a-fork', text: 'Uses a fork' },
	mp2: { id: '2m-mp-holds-head-up', text: 'Holds head up when on tummy' },
	se60: {
		id: '60m-se-follows-rules-or',
		text: 'Follows rules or takes turns when playing games with other children'
	},
	lc60: {
		id: '60m-lc-answers-simple-questions',
		text: 'Answers simple questions about a book or story after you read or tell it to him'
	},
	mp30: { id: '30m-mp-jumps-off-the', text: 'Jumps off the ground with both feet' }
};
type Item = (typeof ITEM)[keyof typeof ITEM];

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

// Cleo's children, as the stub's: Nell is 9 months, Otto 4 years 11 months, Pia 5 today, Remy 3 months born at 32
// weeks, Sami 30 months.
const AGES: Record<string, NewKid> = {
	Nell: { birthDate: ago(9, 15) },
	Otto: { birthDate: ago(59, 15) },
	Pia: { birthDate: ago(60) },
	Remy: { birthDate: ago(3, 5), gestation: { weeks: 32, days: 0 } },
	Sami: { birthDate: ago(30, 10) }
};
async function kidOf(page: Page, name: keyof typeof AGES, extra: NewKid = {}) {
	await asParent(page, cleo);
	return newKid(page, { name, ...AGES[name], ...extra });
}
/** Ana is the child's caregiver; page is left signed in as Ana. */
async function caregiverOf(page: Page, kid: Kid) {
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, ana);
}

const pageUrl = (kid: Kid) => `/kids/${kid.id}/milestones`;
const newUrl = (kid: Kid, item?: Item) => `${pageUrl(kid)}/new${item ? `?item=${item.id}` : ''}`;
const editUrl = (kid: Kid, id: string) => `${pageUrl(kid)}/${id}`;

const summaries = (page: Page) => page.locator('main details > summary');
const list = (page: Page, title: string) =>
	page.locator('main details').filter({
		has: page.locator(':scope > summary', { hasText: new RegExp(`^${title}( ·|\\s*$)`) })
	});
const item = (scope: Page | Locator, i: Item) =>
	scope.getByRole('listitem').filter({ hasText: i.text });
const reachButton = (scope: Page | Locator, i: Item) =>
	scope.getByRole('button', { name: `Reached ${i.text}`, exact: true });
const editLink = (scope: Page | Locator, text: string) =>
	scope.getByRole('link', { name: `Edit ${text}`, exact: true });
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const save = (page: Page) => submit(page.getByRole('button', { name: 'Save', exact: true }));
const custom = (page: Page) => page.getByRole('region', { name: 'Your milestones' });
const quickLog = (page: Page) => page.getByRole('region', { name: 'Quick log' });

// A mark or a custom row made through the add form; its id from its Edit link on the page.
async function seed(
	page: Page,
	kid: Kid,
	body: { item?: Item; text?: string; reached_on?: string; note?: string }
) {
	await postRedirect(page, `${pageUrl(kid)}/new?/save`, {
		...(body.item ? { item: body.item.id } : { text: body.text ?? '' }),
		reached_on: body.reached_on ?? TODAY,
		note: body.note ?? ''
	});
	const name = body.item?.text ?? body.text!;
	const probe = await page.context().newPage();
	await probe.goto(pageUrl(kid));
	// A row in a closed list is hidden, so hidden links count.
	const href = await probe
		.getByRole('link', { name: `Edit ${name}`, exact: true, includeHidden: true })
		.getAttribute('href');
	await probe.close();
	return { id: href!.split('/').at(-1)! };
}

// Hydration can close a list opened just before it: click again until it stays open.
async function open(page: Page, title: string) {
	const details = list(page, title);
	await expect(async () => {
		if ((await details.getAttribute('open')) === null) {
			await details.locator(':scope > summary').click();
		}
		await expect(details).toHaveAttribute('open', '', { timeout: 1000 });
	}).toPass();
	return details;
}
async function onPage(page: Page, kid: Kid) {
	await page.waitForURL((u) => u.pathname === pageUrl(kid) && searchOf(u) === '');
	await expect(
		page.getByRole('heading', { name: 'Milestones', level: 1, exact: true })
	).toBeVisible();
}
// A saved sheet closes onto the page it opened from, whatever its query.
async function onSheetClosed(page: Page) {
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(
		page.getByRole('heading', { name: 'Milestones', level: 1, exact: true })
	).toBeVisible();
}
// A one-tap mark returns to the item: its list named in the query, the row in the fragment.
async function onItem(page: Page, kid: Kid, i: Item) {
	await page.waitForURL(
		(u) => u.pathname === pageUrl(kid) && u.search === `?open=${i.id}` && u.hash === `#item-${i.id}`
	);
	await expect(
		page.getByRole('heading', { name: 'Milestones', level: 1, exact: true })
	).toBeVisible();
}
// Opens Undo reached or Delete this milestone (hydration can close it, so until it stays) and confirms.
async function confirm(page: Page, summary: string, button: string) {
	await expect(async () => {
		if (!(await page.getByRole('button', { name: button }).isVisible())) {
			await page.getByText(summary, { exact: true }).click();
		}
		await expect(page.getByRole('button', { name: button })).toBeVisible({ timeout: 1000 });
	}).toPass();
	await submit(page.getByRole('button', { name: button }));
}
// The page's own words: the CDC catalog's texts (each row's first span) are left out.
const ownWords = (page: Page) =>
	page.locator('main').evaluate((main) => {
		const copy = main.cloneNode(true) as HTMLElement;
		copy.querySelectorAll('li > span:first-child').forEach((s) => s.remove());
		return copy.textContent ?? '';
	});

test('a 9-month kid sees all twelve lists in age order, the current one open and marked', async ({
	page
}) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	await onPage(page, nell);
	await expect(summaries(page)).toHaveText(
		TITLES.map((t) => (t === 'By 9 months' ? `${t} · ${CURRENT}` : t))
	);
	await expect(list(page, 'By 9 months')).toHaveAttribute('open', '');
	await expect(page.locator('main details[open]')).toHaveCount(1);
	await expect(page.getByText(CURRENT)).toHaveCount(1);
	await expect(page.getByText('Next list')).toHaveCount(0);
	// Grouped by domain, each item with its text and the two ways to mark it.
	const nine = list(page, 'By 9 months');
	await expect(nine.getByRole('heading', { level: 3 })).toHaveText([
		'Social/Emotional',
		'Language/Communication',
		'Cognitive (learning, thinking, problem-solving)',
		'Movement/Physical Development'
	]);
	await expect(reachButton(nine, ITEM.se9)).toBeVisible();
	await expect(
		nine.getByRole('link', { name: `Choose a date for ${ITEM.lc9.text}` })
	).toHaveAttribute('href', newUrl(nell, ITEM.lc9));
	await expect(nine).not.toContainText('Reached on');
	// No colour, icon, count or progress: nothing but the absence of a date marks an unreached item.
	// The chevrons and the Edit and Choose a date buttons are controls, marked data-chrome; the child switcher's
	// chevron is the shell's (B9), not the page's.
	await expect(
		page
			.locator('main')
			.locator('svg:not([data-chrome]):not(a[href^="/kids?"] svg), img, progress, meter')
	).toHaveCount(0);
	await expectAccessible(page);

	await expect(reachButton(page, ITEM.mp30)).toBeHidden();
	await open(page, 'By 30 months');
	await expect(reachButton(page, ITEM.mp30)).toBeVisible();

	const jump = page.getByRole('link', { name: 'Go to the current list' });
	await expect(jump).toHaveAttribute('href', '#list-9');
	await page.mouse.wheel(0, 10_000);
	await jump.click();
	await expect(page).toHaveURL(new RegExp(`${pageUrl(nell)}#list-9$`));
	await expect(list(page, 'By 9 months').locator(':scope > summary')).toBeInViewport();
});

test('the CDC sentence and attribution from the API sit under the lists', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	const note = page.getByText(
		'Learn the Signs. Act Early. materials are not a substitute for standardized, validated developmental screening tools.',
		{ exact: true }
	);
	const attribution = page.getByText(
		/^Source: CDC, Learn the Signs\. Act Early\. milestone checklists\./
	);
	await expect(note).toBeVisible();
	await expect(attribution).toBeVisible();
	// Beside the lists from 1280 px: after them in the document, so also in the reading order.
	const last = (await summaries(page).last().elementHandle())!;
	for (const text of [note, attribution]) {
		expect(
			await text.evaluate(
				(el, ref) => !!(ref.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
				last
			)
		).toBe(true);
	}
	await expect(page.locator('main')).not.toContainText('omitted');
});

test('an item in a later and one in an earlier list are each marked reached', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	for (const [title, i] of [
		['By 3 years', ITEM.mp36],
		['By 2 months', ITEM.mp2]
	] as const) {
		await submit(reachButton(await open(page, title), i));
		await onItem(page, nell, i);
		await expect(list(page, title)).toHaveAttribute('open', '');
		const row = item(list(page, title), i);
		await expect(row).toBeInViewport();
		await expect(row).toContainText(reachedLabel(TODAY));
		await expect(reachButton(row, i)).toHaveCount(0);
	}
	// The lists the reader opened stay open across both marks, and the marks are stored.
	for (const title of ['By 3 years', 'By 2 months', 'By 9 months']) {
		await expect(list(page, title)).toHaveAttribute('open', '');
	}
	await page.goto(pageUrl(nell));
	for (const [title, i] of [
		['By 3 years', ITEM.mp36],
		['By 2 months', ITEM.mp2]
	] as const) {
		await expect(item(await open(page, title), i)).toContainText(reachedLabel(TODAY));
	}
});

test('the one-tap Reached form records today and shows the date', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	await submit(reachButton(page, ITEM.se9));
	await onItem(page, nell, ITEM.se9);
	const row = item(page, ITEM.se9);
	await expect(row).toContainText(reachedLabel(TODAY));
	await expect(editLink(row, ITEM.se9.text)).toHaveAttribute(
		'href',
		new RegExp(`^${pageUrl(nell)}/[A-Za-z0-9-]+$`)
	);
	await expect(reachButton(page, ITEM.lc9)).toBeVisible();
	await expectAccessible(page);
	// Today, and nothing else (milestone-form.spec.ts has the body).
	await page.goto((await editLink(row, ITEM.se9.text).getAttribute('href'))!);
	await expect(field(page, 'Date reached')).toHaveValue(TODAY);
	await expect(field(page, 'Note')).toHaveValue('');
});

test('a refused one-tap mark shows its message in the item’s row', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	// Marked meanwhile on another phone.
	await seed(page, nell, { item: ITEM.mp9 });
	await submit(reachButton(page, ITEM.mp9));
	await expect(item(page, ITEM.mp9).getByRole('alert')).toHaveText('Already marked as reached');
	await expect(page.getByRole('alert')).toHaveCount(1);
	await expectAccessible(page);
});

test('a kid at 4 years 11 months: 4 years current, 5 years reachable', async ({ page }) => {
	const otto = await kidOf(page, 'Otto');
	// Past two years the module starts switched off.
	await setModules(page, otto.id, { Milestones: true });
	await page.goto(pageUrl(otto));
	await expect(summaries(page)).toHaveCount(12);
	await expect(list(page, 'By 4 years')).toHaveAttribute('open', '');
	await expect(list(page, 'By 4 years').locator(':scope > summary')).toHaveText(
		`By 4 years · ${CURRENT}`
	);
	await expect(list(page, 'By 5 years').locator(':scope > summary')).toHaveText('By 5 years');
	await submit(reachButton(await open(page, 'By 5 years'), ITEM.se60));
	await onItem(page, otto, ITEM.se60);
	await expect(item(await open(page, 'By 5 years'), ITEM.se60)).toContainText(reachedLabel(TODAY));
	// The legacy half with a retired row ("Reached, no longer in the lists") needs an item the CDC data retired:
	// the shipped catalog retires none, so no such row can be made through the app. The API lists one
	// (api/internal/service/kidapi/milestones_test.go TestRetiredRowListed).
	await expect(page.getByRole('region', { name: 'Reached, no longer in the lists' })).toHaveCount(
		0
	);
	await expectAccessible(page);
});

test('on the 5th birthday there are no lists: the reached items and the custom rows are listed', async ({
	page
}) => {
	const pia = await kidOf(page, 'Pia');
	await seed(page, pia, { item: ITEM.lc60 });
	await seed(page, pia, { text: 'Rides a bike' });
	await page.goto(pageUrl(pia));
	await onPage(page, pia);
	await expect(summaries(page)).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Go to the current list' })).toHaveCount(0);
	const reached = page.getByRole('region', { name: 'Reached', exact: true });
	await expect(reached.getByRole('listitem')).toHaveCount(1);
	for (const text of [
		ITEM.lc60.text,
		'By 5 years',
		'Language/Communication',
		reachedLabel(TODAY)
	]) {
		await expect(reached).toContainText(text);
	}
	await expect(custom(page).getByRole('listitem')).toHaveCount(1);
	await expect(custom(page)).toContainText('Rides a bike');
	await expect(custom(page)).toContainText(reachedLabel(TODAY));
	await expect(page.getByText(/^Source: CDC, Learn the Signs/)).toBeVisible();
	await expectAccessible(page);
});

test('a 32-week kid at 3 months shows both ages and the 2-month list as the next one', async ({
	page
}) => {
	const remy = await kidOf(page, 'Remy');
	await page.goto(pageUrl(remy));
	await onPage(page, remy);
	const selector = page.getByRole('link', { name: /Switch child$/ });
	await expect(selector).toContainText('3 months');
	await expect(selector).toContainText(/Corrected age 1 month/);
	await expect(list(page, 'By 2 months')).toHaveAttribute('open', '');
	await expect(list(page, 'By 2 months').locator(':scope > summary')).toHaveText(
		'By 2 months · Next list'
	);
	await expect(page.locator('main details[open]')).toHaveCount(1);
	await expect(page.getByText(CURRENT)).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Go to the next list' })).toHaveAttribute(
		'href',
		'#list-2'
	);
	await expectAccessible(page);
});

test('the 32-week kid at 5 months has the 2-month list current by corrected age', async ({
	page
}) => {
	// The legacy test moved the stub's clock 62 days on; here the child is born 62 days earlier.
	const remy = await kidOf(page, 'Remy', { birthDate: addDays(AGES.Remy.birthDate!, -62) });
	await page.goto(pageUrl(remy));
	await expect(list(page, 'By 2 months').locator(':scope > summary')).toHaveText(
		`By 2 months · ${CURRENT}`
	);
	await expect(list(page, 'By 4 months').locator(':scope > summary')).toHaveText('By 4 months');
	await expect(page.getByRole('link', { name: 'Go to the current list' })).toHaveAttribute(
		'href',
		'#list-2'
	);
});

test('a 30-month kid with the module off: the page has no lists, and the tile and the lists follow the first mark', async ({
	page
}) => {
	const sami = await kidOf(page, 'Sami');
	await setModules(page, sami.id, { Milestones: false });
	await page.goto(`/kids/${sami.id}`);
	await expect(page.getByRole('heading', { name: sami.name, level: 1 })).toBeVisible();
	await expect(quickLog(page).getByRole('link', { name: 'Milestones', exact: true })).toHaveCount(
		0
	);
	// A switched-off module has no navigation entry; its page is still reachable.
	await expect(
		page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /^\s*Milestones/ })
	).toHaveCount(0);
	await page.goto(pageUrl(sami));
	await onPage(page, sami);
	await expect(page.getByText(NOTE_OFF(sami.name))).toBeVisible();
	await expect(page.getByText('Milestones are kept. Nothing is deleted.')).toBeVisible();
	await expect(summaries(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: /^Reached/ })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Add a milestone' })).toHaveCount(0);
	await page.goto(`/kids/${sami.id}/modules`);
	await expect(page.getByLabel('Milestones', { exact: true })).not.toBeChecked();

	await seed(page, sami, { item: ITEM.mp30 });
	await page.goto(pageUrl(sami));
	await expect(summaries(page)).toHaveCount(12);
	await expect(list(page, 'By 30 months')).toHaveAttribute('open', '');
	await expect(item(page, ITEM.mp30)).toContainText(reachedLabel(TODAY));
	await expect(page.getByText(NOTE_OFF(sami.name))).toHaveCount(0);
	await page.goto(`/kids/${sami.id}`);
	await expect(
		quickLog(page).getByRole('link', { name: 'Milestones', exact: true })
	).toHaveAttribute('href', pageUrl(sami));
});

for (const [role, guardian] of [
	['guardian', true],
	['caregiver', false]
] as const) {
	test(`with the module off a ${role} sees the card ${guardian ? 'with' : 'without'} the Modules link`, async ({
		page
	}) => {
		const sami = await kidOf(page, 'Sami');
		await setModules(page, sami.id, { Milestones: false });
		if (!guardian) await caregiverOf(page, sami);
		await page.goto(pageUrl(sami));
		await onPage(page, sami);
		await expect(page.getByText(NOTE_OFF(sami.name))).toBeVisible();
		const link = page.getByRole('link', { name: 'Open modules' });
		await expect(link).toHaveCount(guardian ? 1 : 0);
		await expect(page.getByText('A guardian can switch it on.')).toHaveCount(guardian ? 0 : 1);
		await expect(page.locator('main')).not.toContainText(/remind/i);
		await expectAccessible(page);
		if (guardian) {
			await link.click();
			await expect(page).toHaveURL(`/kids/${sami.id}/modules`);
		}
	});
}

test('the page has no switched-off card while the module is on', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	await onPage(page, nell);
	await expect(page.getByText('is switched off for')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Open modules' })).toHaveCount(0);
});

test('a chosen past date is stored, read back and edited; the edit keeps the rest', async ({
	page
}) => {
	const nell = await kidOf(page, 'Nell');
	const i = ITEM.lc9;
	const [past, earlier] = [addDays(TODAY, -3), addDays(TODAY, -5)];
	const sheet = await openSheet(
		page,
		pageUrl(nell),
		(p) => item(p, i).getByRole('link', { name: `Choose a date for ${i.text}` }),
		'Mark as reached'
	);
	await expect(sheet.getByText(i.text, { exact: true })).toBeVisible();
	await expect(field(page, 'Date reached')).toHaveValue(TODAY);
	await expectAccessible(page);
	await untilHydrated(field(page, 'Date reached'));
	await field(page, 'Date reached').fill(past);
	await field(page, 'Note').fill('  at the park ');
	await save(page);
	await onPage(page, nell);
	const row = item(page, i);
	await expect(row).toContainText(reachedLabel(past));

	await editLink(row, i.text).click();
	const editing = page.getByRole('dialog', { name: 'Edit milestone' });
	await expect(editing).toBeVisible();
	await expect(editing.getByText(i.text, { exact: true })).toBeVisible();
	await expect(field(page, 'Milestone')).toHaveCount(0);
	await expect(field(page, 'Date reached')).toHaveValue(past);
	// Trimmed.
	await expect(field(page, 'Note')).toHaveValue('at the park');
	await expectAccessible(page);
	await untilHydrated(field(page, 'Date reached'));
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Date reached').fill(earlier);
	await save(page);
	await onPage(page, nell);
	await expect(item(page, i)).toContainText(reachedLabel(earlier));
	await page.goto((await editLink(item(page, i), i.text).getAttribute('href'))!);
	await expect(field(page, 'Note')).toHaveValue('at the park');
});

test('a future date shows the field message and keeps the values', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	const i = ITEM.cg9;
	await page.goto(newUrl(nell, i));
	await untilHydrated(field(page, 'Date reached'));
	await field(page, 'Date reached').fill(addDays(TODAY, 1));
	await field(page, 'Note').fill('kept');
	await save(page);
	await expectFieldError(
		field(page, 'Date reached'),
		'Enter a date that is not in the future and not before the birth date'
	);
	await expect(field(page, 'Date reached')).toHaveValue(addDays(TODAY, 1));
	await expect(field(page, 'Note')).toHaveValue('kept');
	await expect(page.getByText(i.text, { exact: true })).toBeVisible();
	await expectAccessible(page);
	// Correcting the date saves the same item.
	await field(page, 'Date reached').fill(TODAY);
	await save(page);
	await onPage(page, nell);
	await expect(item(page, i)).toContainText(reachedLabel(TODAY));
});

test('an item marked meanwhile says it is already reached', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(newUrl(nell, ITEM.mp9));
	await untilHydrated(field(page, 'Date reached'));
	await seed(page, nell, { item: ITEM.mp9 });
	await save(page);
	await expect(page.getByRole('alert')).toHaveText('Already marked as reached');
	await expect(field(page, 'Date reached')).toHaveValue(TODAY);
});

test('undo deletes the mark and returns the item to its list', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	const row = await seed(page, nell, { item: ITEM.se9, reached_on: addDays(TODAY, -1) });
	await page.goto(editUrl(nell, row.id));
	await confirm(page, 'Undo reached', 'Yes, undo reached');
	await onSheetClosed(page);
	await expect(reachButton(page, ITEM.se9)).toBeVisible();
	await expect(item(page, ITEM.se9)).not.toContainText('Reached on');
	expect((await page.goto(editUrl(nell, row.id)))?.status()).toBe(404);
});

test('a custom milestone is added, edited and deleted; 201 characters are refused', async ({
	page
}) => {
	const nell = await kidOf(page, 'Nell');
	await page.goto(pageUrl(nell));
	await expect(custom(page)).toContainText('No milestones added');
	await openSheet(
		page,
		pageUrl(nell),
		(p) => custom(p).getByRole('link', { name: 'Add a milestone' }),
		'Add a milestone'
	);
	await expect(field(page, 'Date reached')).toHaveValue(TODAY);
	await expectAccessible(page);
	await untilHydrated(field(page, 'Date reached'));
	const long = 'a'.repeat(MILESTONE_TEXT_MAX + 1);
	await field(page, 'Milestone').fill(long);
	await save(page);
	await expectFieldError(field(page, 'Milestone'), 'Enter a milestone of up to 200 characters');
	await expect(field(page, 'Milestone')).toHaveValue(long);

	await field(page, 'Milestone').fill('Waves bye');
	await save(page);
	await onPage(page, nell);
	await expect(custom(page).getByRole('listitem')).toHaveCount(1);
	await expect(custom(page)).toContainText('Waves bye');
	await expect(custom(page)).toContainText(reachedLabel(TODAY));

	await editLink(custom(page), 'Waves bye').click();
	await expect(field(page, 'Milestone')).toHaveValue('Waves bye');
	await untilHydrated(field(page, 'Milestone'));
	await field(page, 'Milestone').fill('Waves bye-bye');
	await save(page);
	await onPage(page, nell);
	await expect(custom(page)).toContainText('Waves bye-bye');
	await expect(custom(page).getByRole('listitem')).toHaveCount(1);

	await editLink(custom(page), 'Waves bye-bye').click();
	await confirm(page, 'Delete this milestone', 'Yes, delete this milestone');
	await onPage(page, nell);
	await expect(custom(page).getByRole('listitem')).toHaveCount(0);
	await expect(custom(page)).toContainText('No milestones added');
});

test('a caregiver marks, edits, undoes and adds milestones', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	await caregiverOf(page, nell);
	await page.goto(pageUrl(nell));
	await onPage(page, nell);
	await submit(reachButton(page, ITEM.se9));
	await onItem(page, nell, ITEM.se9);
	await editLink(item(page, ITEM.se9), ITEM.se9.text).click();
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Note').fill('with Ana');
	await save(page);
	await onSheetClosed(page);
	await editLink(item(page, ITEM.se9), ITEM.se9.text).click();
	await expect(field(page, 'Note')).toHaveValue('with Ana');
	await confirm(page, 'Undo reached', 'Yes, undo reached');
	await onSheetClosed(page);
	await expect(reachButton(page, ITEM.se9)).toBeVisible();

	await page.goto(newUrl(nell));
	await untilHydrated(field(page, 'Date reached'));
	await field(page, 'Milestone').fill('Claps');
	await save(page);
	await onPage(page, nell);
	await expect(custom(page)).toContainText('Claps');

	await editLink(custom(page), 'Claps').click();
	await confirm(page, 'Delete this milestone', 'Yes, delete this milestone');
	await onPage(page, nell);
	await expect(custom(page).getByRole('listitem')).toHaveCount(0);
});

test('no grant, an unknown kid and another kid’s entry get the same 404 page', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	const otto = await kidOf(page, 'Otto');
	const nells = await seed(page, nell, { text: 'Nell row' });
	const ottos = await seed(page, otto, { text: 'Otto row' });
	const unknownKid = { ...nell, id: 'k-unknown' };
	const unknown = await expectNotFoundPage(page, editUrl(nell, 'ms-000000000999'));
	// Otto's row, asked for under Nell.
	expect(await expectNotFoundPage(page, editUrl(nell, ottos.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, pageUrl(unknownKid))).toBe(unknown);
	expect(await expectNotFoundPage(page, newUrl(unknownKid))).toBe(unknown);

	await asParent(page, dan);
	for (const path of [pageUrl(nell), newUrl(nell), editUrl(nell, nells.id)]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}
});

test('a milestone gone under an open edit form or an open undo confirm is the 404 page', async ({
	page
}) => {
	const nell = await kidOf(page, 'Nell');
	const first = await seed(page, nell, { text: 'First' });
	const second = await seed(page, nell, { item: ITEM.se9 });
	await page.goto(editUrl(nell, first.id));
	await untilHydrated(field(page, 'Note'));
	// Deleted on another phone.
	await postRedirect(page, `${editUrl(nell, first.id)}?/delete`, {});
	await field(page, 'Note').fill('too late');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();

	await page.goto(editUrl(nell, second.id));
	await expect(async () => {
		if (!(await page.getByRole('button', { name: 'Yes, undo reached' }).isVisible())) {
			await page.getByText('Undo reached', { exact: true }).click();
		}
		await expect(page.getByRole('button', { name: 'Yes, undo reached' })).toBeVisible({
			timeout: 1000
		});
	}).toPass();
	await postRedirect(page, `${editUrl(nell, second.id)}?/delete`, {});
	await page.getByRole('button', { name: 'Yes, undo reached' }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

test('the pages are sent with Cache-Control: no-store', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	const row = await seed(page, nell, { text: 'x' });
	for (const path of [pageUrl(nell), newUrl(nell), editUrl(nell, row.id)]) {
		const response = await page.request.get(path);
		expect(response.status()).toBe(200);
		expect(response.headers()['cache-control']).toBe('no-store');
	}
});

test('the page’s own words avoid every judgement word', async ({ page }) => {
	test.slow();
	const nell = await kidOf(page, 'Nell');
	const otto = await kidOf(page, 'Otto');
	const pia = await kidOf(page, 'Pia');
	const sami = await kidOf(page, 'Sami');
	const remy = await kidOf(page, 'Remy');
	await setModules(page, sami.id, { Milestones: false });
	const nells = await seed(page, nell, { item: ITEM.se9, note: 'n' });
	await seed(page, nell, { text: 'Custom one' });
	await seed(page, pia, { item: ITEM.lc60 });
	for (const path of [
		pageUrl(nell),
		pageUrl(otto),
		pageUrl(pia),
		pageUrl(sami),
		pageUrl(remy),
		newUrl(nell),
		newUrl(nell, ITEM.lc9),
		editUrl(nell, nells.id)
	]) {
		await page.goto(path);
		await expect(page.locator('main h1')).toBeVisible();
		const words = await ownWords(page);
		for (const w of DENYLIST)
			expect(words, `${path}: ${w}`).not.toMatch(new RegExp(`\\b${w}\\b`, 'i'));
	}
});

test.describe('at phone width', () => {
	test.use({ viewport: PHONE });

	test('a 200-character unbroken custom text does not overflow at phone width', async ({
		page
	}) => {
		const nell = await kidOf(page, 'Nell');
		const pia = await kidOf(page, 'Pia');
		const text = 'w'.repeat(MILESTONE_TEXT_MAX);
		const row = await seed(page, nell, { text, note: 'n'.repeat(NOTE_MAX_LEN) });
		await page.goto(pageUrl(nell));
		await expect(custom(page).getByRole('listitem')).toContainText(text);
		expect(await overflows(page)).toBe(false);
		await page.goto(editUrl(nell, row.id));
		await expect(field(page, 'Milestone')).toHaveValue(text);
		expect(await overflows(page)).toBe(false);
		await seed(page, pia, { text });
		await page.goto(pageUrl(pia));
		await expect(custom(page).getByRole('listitem')).toContainText(text);
		expect(await overflows(page)).toBe(false);
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('lists open natively, and Reached, create, edit and undo work as plain forms', async ({
		page
	}) => {
		const nell = await kidOf(page, 'Nell');
		await page.goto(pageUrl(nell));
		await expect(list(page, 'By 9 months')).toHaveAttribute('open', '');
		await expect(list(page, 'By 3 years')).not.toHaveAttribute('open', '');
		await list(page, 'By 3 years').locator(':scope > summary').click();
		await expect(list(page, 'By 3 years')).toHaveAttribute('open', '');
		await page.getByRole('link', { name: 'Go to the current list' }).click();
		await expect(page).toHaveURL(/#list-9$/);

		await submit(reachButton(page, ITEM.se9));
		await onItem(page, nell, ITEM.se9);
		await expect(item(page, ITEM.se9)).toContainText(reachedLabel(TODAY));

		// A mark in a list the server rendered closed comes back with that list open at the row.
		await expect(list(page, 'By 3 years')).not.toHaveAttribute('open', '');
		await list(page, 'By 3 years').locator(':scope > summary').click();
		await submit(reachButton(list(page, 'By 3 years'), ITEM.mp36));
		await onItem(page, nell, ITEM.mp36);
		await expect(list(page, 'By 3 years')).toHaveAttribute('open', '');
		await expect(item(page, ITEM.mp36)).toBeInViewport();
		await expect(item(page, ITEM.mp36)).toContainText(reachedLabel(TODAY));

		await page.goto(newUrl(nell, ITEM.lc9));
		await field(page, 'Date reached').fill(addDays(TODAY, 1));
		await save(page);
		await expectFieldError(
			field(page, 'Date reached'),
			'Enter a date that is not in the future and not before the birth date'
		);
		await expect(page.getByText(ITEM.lc9.text, { exact: true })).toBeVisible();
		await field(page, 'Date reached').fill(addDays(TODAY, -2));
		await save(page);
		await onPage(page, nell);
		await expect(item(page, ITEM.lc9)).toContainText(reachedLabel(addDays(TODAY, -2)));

		await editLink(item(page, ITEM.lc9), ITEM.lc9.text).click();
		await expect(field(page, 'Date reached')).toHaveValue(addDays(TODAY, -2));
		await field(page, 'Date reached').fill(addDays(TODAY, -3));
		await save(page);
		await onPage(page, nell);
		await expect(item(page, ITEM.lc9)).toContainText(reachedLabel(addDays(TODAY, -3)));

		await custom(page).getByRole('link', { name: 'Add a milestone' }).click();
		await field(page, 'Milestone').fill('Stacks blocks');
		await save(page);
		await onPage(page, nell);
		await expect(custom(page)).toContainText('Stacks blocks');

		await editLink(custom(page), 'Stacks blocks').click();
		await field(page, 'Note').fill('two blocks');
		await save(page);
		await onPage(page, nell);
		await editLink(custom(page), 'Stacks blocks').click();
		await expect(field(page, 'Milestone')).toHaveValue('Stacks blocks');
		await expect(field(page, 'Note')).toHaveValue('two blocks');

		await page.goto(pageUrl(nell));
		await editLink(item(page, ITEM.se9), ITEM.se9.text).click();
		await page.getByText('Undo reached', { exact: true }).click();
		await submit(page.getByRole('button', { name: 'Yes, undo reached' }));
		await onPage(page, nell);
		await expect(reachButton(page, ITEM.se9)).toBeVisible();
	});

	test('a refused Reached opens its list and shows the message in the item’s row', async ({
		page
	}) => {
		const nell = await kidOf(page, 'Nell');
		await page.goto(pageUrl(nell));
		await list(page, 'By 3 years').locator(':scope > summary').click();
		await seed(page, nell, { item: ITEM.mp36 });
		await submit(reachButton(list(page, 'By 3 years'), ITEM.mp36));
		await expect(list(page, 'By 3 years')).toHaveAttribute('open', '');
		await expect(item(page, ITEM.mp36).getByRole('alert')).toHaveText('Already marked as reached');
		await expect(item(page, ITEM.mp36).getByRole('alert')).toBeInViewport();
	});

	test('the switched-off card and its link are rendered by the server', async ({ page }) => {
		const sami = await kidOf(page, 'Sami');
		await setModules(page, sami.id, { Milestones: false });
		await page.goto(pageUrl(sami));
		await expect(page.getByText(NOTE_OFF(sami.name))).toBeVisible();
		await page.getByRole('link', { name: 'Open modules' }).click();
		await expect(page).toHaveURL(`/kids/${sami.id}/modules`);
	});
});

test('Undo takes back a mark and an unmark', async ({ page }) => {
	const nell = await kidOf(page, 'Nell');
	const i = ITEM.lc9;
	const sheet = await openSheet(
		page,
		pageUrl(nell),
		(p) => item(p, i).getByRole('link', { name: `Choose a date for ${i.text}` }),
		'Mark as reached'
	);
	await untilHydrated(field(page, 'Date reached'));
	await save(page);
	await expect(sheet).toBeHidden();
	await onPage(page, nell);
	await expect(item(page, i)).toContainText(reachedLabel(TODAY));

	const toast = page.locator('[data-sonner-toast]');
	await toast.filter({ hasText: 'Milestone saved' }).getByRole('button', { name: 'Undo' }).click();
	await expect(toast.filter({ hasText: 'Milestone removed' })).toBeVisible();
	await expect(item(page, i)).not.toContainText(reachedLabel(TODAY));

	await item(page, i)
		.getByRole('link', { name: `Choose a date for ${i.text}` })
		.click();
	await untilHydrated(field(page, 'Date reached'));
	await save(page);
	await expect(item(page, i)).toContainText(reachedLabel(TODAY));
	await editLink(item(page, i), i.text).click();
	await confirm(page, 'Undo reached', 'Yes, undo reached');
	await expect(item(page, i)).not.toContainText(reachedLabel(TODAY));
	await toast
		.filter({ hasText: 'Milestone removed' })
		.getByRole('button', { name: 'Undo' })
		.click();
	await expect(toast.filter({ hasText: 'Milestone restored' })).toBeVisible();
	await expect(item(page, i)).toContainText(reachedLabel(TODAY));
	// Stored: the page reloaded shows the restored mark.
	await page.reload();
	await expect(item(page, i)).toContainText(reachedLabel(TODAY));
});
