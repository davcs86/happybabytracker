import { expect, test, type Locator, type Page } from '@playwright/test';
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
	postForm,
	postRedirect,
	searchOf,
	setModules,
	share,
	submit,
	untilHydrated,
	type ParentSession
} from './hbt';
import { origin } from './env';

// The vaccines page, the record and edit pages, dismissals (legacy vaccines.spec.ts) against the real API and its
// schedules (api/internal/vaccines/data): the stub's made-up schedule ("Stub authority", 8-, 12- and 18-month visits)
// is the CDC's United States schedule here, read for a child of 13 months as the stub's Ivy was. What a save sent is
// read back through the pages; the exact bodies are ui/e2e/unit/server/vaccine-form.spec.ts's.

type Kid = Awaited<ReturnType<typeof newKid>>;

const MS_PER_DAY = 86_400_000;
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10);
const TODAY = todayIn('UTC');
const IVY_BIRTH = (() => {
	const d = new Date(`${TODAY}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() - 13);
	return d.toISOString().slice(0, 10);
})();
const shortDate = (date: string) => dayLabel(date, new Date(), 'UTC');
const SHORT_DATE = '\\d{1,2} [A-Z][a-z]{2}( \\d{4})?';
const WINDOW = new RegExp(`Usual window ${SHORT_DATE} – ${SHORT_DATE}`);
const AT_TWO_MONTHS = addDays(IVY_BIRTH, 60);

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

/** Ana's 13-month child, on the United States schedule unless schema says otherwise. */
async function ivy(page: Page, vaccineSchema = 'us') {
	await asParent(page, ana);
	return newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH, vaccineSchema });
}
/** Cleo's child in Madrid, with Ana its caregiver; page is left signed in as who. */
async function leo(page: Page, who: ParentSession, vaccineSchema = '') {
	await asParent(page, cleo);
	const kid = await newKid(page, {
		name: 'Leo',
		birthDate: '2024-08-20',
		timeZone: 'Europe/Madrid',
		vaccineSchema
	});
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, who);
	return kid;
}

const pageUrl = (kid: Kid) => `/kids/${kid.id}/vaccines`;
const newUrl = (kid: Kid) => `${pageUrl(kid)}/new`;
const editUrl = (kid: Kid, id: string) => `${pageUrl(kid)}/${id}`;
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
// A row of the record form: "Hib · dose 1", then its visit and its vaccines.
const shot = (page: Page | Locator, title: string) =>
	page.getByRole('checkbox', { name: new RegExp(`^${literal(title)} `) });
const save = (page: Page) => submit(page.getByRole('button', { name: 'Save', exact: true }));
const groups = (page: Page) =>
	page.getByRole('region', { name: /^(Birth|\d+-(week|month|year)).* vaccines/ });
// Every RegExp special character escaped, backslash included, so a name always matches literally.
const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const group = (page: Page | Locator, title: string) =>
	page.getByRole('region', { name: new RegExp(`^${literal(title)}`) });
const line = (scope: Page | Locator, name: string) =>
	scope.getByRole('listitem', { name: new RegExp(`^${literal(name)}`) });
const completedGroups = (page: Page) => page.getByRole('region', { name: /^Completed \(\d+\)$/ });
const href = (link: Locator) => link.evaluate((a) => (a as HTMLAnchorElement).href);

// A visit is a disclosure card: only the current ones are open, so a test opens the one it reads.
async function openGroup(region: Locator) {
	const details = region.locator('details').first();
	await expect(async () => {
		if (!(await details.evaluate((d) => (d as HTMLDetailsElement).open))) {
			await region.locator('summary').first().click();
		}
		await expect(details).toHaveAttribute('open', '', { timeout: 1000 });
	}).toPass();
}

// Beside an open dose, what is given waits in one row: "6 given".
const givenRow = (region: Locator, n: number) => region.getByText(`${n} given`, { exact: true });

// Rendered as the page alert, not only in the serialised form data.
const SHOWN_REFUSAL = /role="alert"[^>]*>Only a guardian can dismiss vaccines</;
const HIB = 'Haemophilus influenzae type b (Hib)';
const SIX_IN_ONE = '6-in-1 (DTaP-IPV-Hib-HepB)';

// The administrations the page links to: from its schedule lines and its Other list.
const administrations = async (page: Page, kid: Kid) =>
	new Set(
		[
			...(await (await page.request.get(pageUrl(kid))).text()).matchAll(
				// The lines' links are relative (../../kids/…), the Other list's absolute.
				new RegExp(`href="(?:/|(?:\\.\\./)+)kids/${kid.id}/vaccines/([A-Za-z0-9-]+)"`, 'g')
			)
		]
			.map((m) => m[1])
			.filter((id) => id !== 'new')
	);
// A vaccination recorded through the record form; its id is the one administration the page gained.
async function seed(
	page: Page,
	kid: Kid,
	body: { given_on: string; antigens: string[]; lot?: string; product?: string; note?: string }
) {
	const before = await administrations(page, kid);
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		given_on: body.given_on,
		antigens: body.antigens,
		lot: body.lot ?? '',
		product: body.product ?? '',
		note: body.note ?? ''
	});
	const made = [...(await administrations(page, kid))].filter((id) => !before.has(id));
	expect(made).toHaveLength(1);
	return { id: made[0] };
}

async function onPage(page: Page, kid: Kid) {
	await page.waitForURL((u) => u.pathname === pageUrl(kid) && searchOf(u) === '');
	await expect(
		page.getByRole('heading', { name: 'Vaccines', level: 1, exact: true })
	).toBeVisible();
}

test('a kid on a schedule sees the visits in age order with status texts', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await expect(
		page.getByRole('heading', { name: 'Vaccines', level: 1, exact: true })
	).toBeVisible();
	await expect(
		page.getByText(
			/^Schedule: Centers for Disease Control and Prevention \(CDC\), CDC Child and Adolescent Immunization Schedule by Age/
		)
	).toBeVisible();
	await expect(page.getByText('(retrieved 22 Nov 2026)', { exact: true })).toBeVisible();
	await page.getByText('About this schedule', { exact: true }).click();
	await expect(
		page.getByText(/Public domain \(a work of the United States government\)/)
	).toBeVisible();
	await expect(
		page.getByText(/^Source: CDC, Recommended Child and Adolescent Immunization Schedule/)
	).toBeVisible();
	await page.getByText('What is not included', { exact: true }).click();
	await expect(page.getByText(/COVID-19: the routine dose at age 18 years/)).toBeVisible();

	await expect(groups(page)).toHaveCount(12);
	await expect(groups(page).getByRole('heading', { level: 2 })).toHaveText([
		/Birth vaccines.*Overdue/,
		/1-month vaccines.*Overdue/,
		/2-month vaccines.*Overdue/,
		/4-month vaccines.*Overdue/,
		/6-month vaccines.*Overdue/,
		/1-year vaccines.*Due/,
		/15-month vaccines.*Upcoming/,
		/18-month vaccines.*Upcoming/,
		/4-year vaccines.*Upcoming/,
		/11-year vaccines.*Upcoming/,
		/11-year 6-month vaccines.*Upcoming/,
		/16-year vaccines.*Upcoming/
	]);
	const two = group(page, '2-month vaccines');
	await expect(line(two, 'DTaP · dose 1')).toHaveAccessibleName(/Overdue/);
	await expect(line(two, 'DTaP · dose 1')).toContainText(WINDOW);
	await expect(line(two, 'Hib · dose 1')).toHaveAccessibleName(/Overdue/);
	const rsv = line(group(page, 'Birth'), 'RSV · dose 1');
	await expect(rsv).toHaveAccessibleName(/Available/);
	await expect(rsv).toContainText('May not be needed, depending on the product. Usual window');
	await expect(line(group(page, '1-year vaccines'), 'MMR · dose 1')).toHaveAccessibleName(/Due/);
	await expect(line(group(page, '15-month vaccines'), 'DTaP · dose 4')).toHaveAccessibleName(
		/Upcoming/
	);
	// Dates are the short ones; the code form is nowhere on the page.
	await expect(groups(page).filter({ hasText: /\d{4}-\d{2}-\d{2}/ })).toHaveCount(0);

	const also = page.getByRole('region', { name: 'Also available' });
	await expect(line(also, 'Respiratory syncytial virus (RSV), dose 2')).toContainText(
		new RegExp(`Available from ${SHORT_DATE}`)
	);
	await expect(also.getByRole('link', { name: /Dismiss/ })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Every season' })).toContainText('Influenza');
	await expect(page.getByRole('region', { name: 'Other recorded vaccinations' })).toBeVisible();
	await expect(page.getByText(/^Completed/)).toHaveCount(0);
	await expectAccessible(page);
});

const recordVisit = (visit: string) => (p: Page) =>
	group(p, `${visit} vaccines`).getByRole('link', { name: `Record ${visit} vaccines` });
const NOTHING_OPEN = 'Nothing is open right now.';

test('a Record link opens the form of its visit with that visit’s open shots ticked', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	expect(await href(recordVisit('1-year')(page))).toBe(`${origin}${newUrl(kid)}?visit=12m`);
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		recordVisit('1-year'),
		'Record 1-year vaccines'
	);
	await expect(page).toHaveURL(`${newUrl(kid)}?visit=12m`);
	await expect(
		sheet.getByText('Vaccines given · one row per shot, ticked when open', { exact: true })
	).toBeVisible();
	await expect(shot(sheet, 'MMR · dose 1')).toBeChecked();
	await expect(shot(sheet, 'Varicella · dose 1')).toBeChecked();
	await expect(shot(sheet, 'Hepatitis A · dose 1')).toBeChecked();
	// Hib dose 4 and PCV dose 4 are this visit's, but a dose recorded now fills dose 1: it is offered, not ticked.
	await expect(shot(sheet, 'Hib · dose 1')).not.toBeChecked();
	await expect(shot(sheet, 'PCV · dose 1')).not.toBeChecked();
	await expect(sheet.getByRole('checkbox')).toHaveCount(5);
	await expectAccessible(page);
	// A refused form is still that visit's sheet, with its ticks.
	await untilHydrated(field(page, 'Date given'));
	await shot(sheet, 'MMR · dose 1').uncheck();
	await field(page, 'Date given').fill(addDays(TODAY, 1));
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByText('Check the fields with a message.')).toBeVisible();
	await expect(shot(sheet, 'MMR · dose 1')).not.toBeChecked();
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2);

	// As a page: its own heading, and nothing ticked for an address that names no visit.
	await page.goto(`${newUrl(kid)}?visit=12m`);
	await expect(
		page.getByRole('heading', { name: 'Record 1-year vaccines', level: 1 })
	).toBeVisible();
	await expect(page).toHaveTitle(/^Record 1-year vaccines · Ivy · /);
	for (const other of ['?visit=5m', '?visit=../x', '?antigens=measles', '']) {
		await page.goto(`${newUrl(kid)}${other}`);
		await expect(
			page.getByRole('heading', { name: 'Record a vaccination', level: 1 })
		).toBeVisible();
		await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
	}
});

test('the birth visit offers RSV without ticking it', async ({ page }) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Noa', birthDate: TODAY, vaccineSchema: 'us' });
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Record birth vaccines' }),
		'Record birth vaccines'
	);
	await expect(shot(sheet, 'Hepatitis B · dose 1')).toBeChecked();
	await expect(shot(sheet, 'RSV · dose 1')).not.toBeChecked();
});

test('a shot of the visit with a vaccine that waits for an earlier dose is listed, not ticked', async ({
	page
}) => {
	const kid = await ivy(page);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['tetanus', 'rotavirus'] });
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		recordVisit('4-month'),
		'Record 4-month vaccines'
	);
	await expect(shot(sheet, 'DTaP · dose 1')).not.toBeChecked();
	await expect(shot(sheet, 'DTaP · dose 2')).not.toBeChecked();
	await expect(shot(sheet, 'Rotavirus · dose 2')).toBeChecked();
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(1);
});

test('a visit recorded on another phone meanwhile has nothing ticked under its Record link', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await page.waitForLoadState('networkidle');
	// The other parent records the visit's five shots while this page is open.
	const shots = ['diphtheria,tetanus,pertussis', 'hib', 'pneumococcus', 'polio', 'rotavirus'];
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		given_on: AT_TWO_MONTHS,
		shots,
		lot: '',
		product: '',
		note: ''
	});
	await recordVisit('2-month')(page).click();
	const sheet = page.getByRole('dialog', { name: 'Record 2-month vaccines' });
	await expect(sheet.getByText(NOTHING_OPEN)).toBeVisible();
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(0);
	await expect(sheet.getByRole('checkbox')).toHaveCount(0);
});

const STALE =
	'Some of these vaccines were recorded or dismissed after you opened this form, so this wasn’t saved. Open it again to see what’s still open.';
// Recorded on the other parent's phone, whose form listed the same vaccines.
const recordElsewhere = (page: Page, kid: Kid, shots: string[]) =>
	postRedirect(page, `${newUrl(kid)}?/save`, {
		given_on: AT_TWO_MONTHS,
		shots,
		lot: '',
		product: '',
		note: ''
	});

test('vaccines recorded on another phone while their sheet is open are not recorded twice', async ({
	page
}) => {
	const kid = await ivy(page);
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		recordVisit('2-month'),
		'Record 2-month vaccines'
	);
	await untilHydrated(field(page, 'Date given'));
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(5);
	await shot(sheet, 'IPV · dose 1').uncheck();
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await field(page, 'Note').fill('left thigh');
	await recordElsewhere(page, kid, ['diphtheria,tetanus,pertussis', 'hib', 'polio']);
	expect((await administrations(page, kid)).size).toBe(1);

	// Refused for good: the form still lists what it was opened with.
	for (let i = 0; i < 2; i++) {
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(sheet.getByRole('alert')).toHaveText(STALE);
		await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
		await expect(shot(sheet, 'IPV · dose 1')).not.toBeChecked();
		await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(4);
		await expect(field(page, 'Date given')).toHaveValue(AT_TWO_MONTHS);
		await expect(field(page, 'Note')).toHaveValue('left thigh');
		expect((await administrations(page, kid)).size).toBe(1);
	}
	await expectAccessible(page);

	// The page under the sheet shows the other phone's save; the form opened again lists the rest.
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toBeHidden();
	await givenRow(group(page, '2-month vaccines'), 3).click();
	await expect(line(page, 'Hib · dose 1')).toHaveAccessibleName(/Given/);
	await recordVisit('2-month')(page).click();
	await expect(sheet.getByRole('checkbox')).toHaveCount(2);
	await untilHydrated(field(page, 'Date given'));
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet).toBeHidden();
	expect((await administrations(page, kid)).size).toBe(2);
});

test('a vaccine that is recorded for that date already is not recorded twice', async ({ page }) => {
	const kid = await ivy(page);
	await postRedirect(page, `${pageUrl(kid)}/dismiss?/dismiss`, {
		line: 'polio-1',
		reason: 'given_unknown'
	});
	// Given before dose 2 was due, so it counts for dose 1 and dose 2 stays open.
	await recordElsewhere(page, kid, ['polio']);
	const record = (p: Page) => p.getByRole('link', { name: 'Record a vaccination' });
	const sheet = await openSheet(page, pageUrl(kid), record, 'Record a vaccination');
	await untilHydrated(field(page, 'Date given'));
	await shot(sheet, 'IPV · dose 2').check();
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await field(page, 'Lot number').fill('P-17');
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('alert')).toHaveText(
		'This vaccine is already recorded for this date, so this wasn’t saved.'
	);
	await expect(shot(sheet, 'IPV · dose 2')).toBeChecked();
	await expect(field(page, 'Date given')).toHaveValue(AT_TWO_MONTHS);
	await expect(field(page, 'Lot number')).toHaveValue('P-17');

	// With Hib, one of the two is.
	await shot(sheet, 'Hib · dose 1').check();
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('alert')).toHaveText(
		'One of these vaccines is already recorded for this date, so this wasn’t saved.'
	);
	await expectAccessible(page);
	expect((await administrations(page, kid)).size).toBe(1);

	// Hib alone is another injection of that day.
	await shot(sheet, 'IPV · dose 2').uncheck();
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet).toBeHidden();
	expect((await administrations(page, kid)).size).toBe(2);
});

test('Back to a visit’s form after its save has nothing ticked', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(`${newUrl(kid)}?visit=2m`);
	await untilHydrated(field(page, 'Date given'));
	await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(5);
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await save(page);
	await onPage(page, kid);
	await page.goBack();
	await expect(
		page.getByRole('heading', { name: 'Record 2-month vaccines', level: 1 })
	).toBeVisible();
	await expect(page.getByText(NOTHING_OPEN)).toBeVisible();
	await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
});

test('a visit that is coming up has no Record button, and its address ticks nothing', async ({
	page
}) => {
	await asParent(page, ana);
	const born = addDays(TODAY, -65);
	const kid = await newKid(page, { name: 'Noa', birthDate: born, vaccineSchema: 'us' });
	await page.goto(pageUrl(kid));
	await expect(recordVisit('2-month')(page)).toHaveCount(1);
	const next = group(page, '4-month vaccines');
	await openGroup(next);
	await expect(line(next, 'DTaP · dose 2')).toHaveAccessibleName('DTaP · dose 2 Upcoming');
	await expect(next.getByRole('link', { name: /^Record/ })).toHaveCount(0);
	await page.goto(`${newUrl(kid)}?visit=4m`);
	await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0);
});

test('the Record sheet lists only the open shots, and links the full form for the rest', async ({
	page
}) => {
	const kid = await ivy(page);
	const record = (p: Page) => p.getByRole('link', { name: 'Record a vaccination' });
	await page.goto(pageUrl(kid));
	await openSheet(page, pageUrl(kid), record, 'Record a vaccination');
	const sheet = page.getByRole('dialog');
	// Ten next doses are open for a child of 13 months; the later ones wait for them.
	await expect(sheet.getByRole('checkbox')).toHaveCount(10);
	await expect(shot(sheet, 'DTaP · dose 1')).toHaveAccessibleName(
		/2 months · Diphtheria, Tetanus, Pertussis/
	);
	// Nothing is ticked for a dose that nobody named.
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(0);
	await expect(sheet).toContainText('Need a vaccine that is not listed?');
	await expectAccessible(page);

	// What a product covers is ticked: a shot, or a vaccine that is not in the list yet.
	await untilHydrated(field(page, 'Product shortcut'));
	await field(page, 'Product shortcut').selectOption({ label: 'DTaP-IPV (4-in-1)' });
	await expect(shot(sheet, 'DTaP · dose 1')).toBeChecked();
	await expect(shot(sheet, 'IPV · dose 1')).toBeChecked();
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2);

	// A refused form keeps the ticks.
	await field(page, 'Date given').fill(addDays(TODAY, 1));
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByText('Check the fields with a message.')).toBeVisible();
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2);

	await sheet.getByRole('link', { name: 'Open “Other vaccines” on the full form' }).click();
	await expect(page.getByRole('heading', { name: 'Record a vaccination', level: 1 })).toBeVisible();
	await expect(sheet).toHaveCount(0);
	const others = page.getByRole('group', { name: 'Other vaccines' });
	await expect(others.getByRole('checkbox', { name: 'Cholera' })).toBeVisible();
	await expect(shot(page, 'DTaP · dose 1')).toBeVisible();
	await untilHydrated(field(page, 'Date given'));
	await shot(page, 'MMR · dose 1').check();
	await others.getByRole('checkbox', { name: 'Cholera' }).check();
	await field(page, 'Date given').fill(TODAY);
	await save(page);
	await onPage(page, kid);
	await givenRow(group(page, '1-year vaccines'), 1).click();
	await expect(line(group(page, '1-year vaccines'), 'MMR · dose 1')).toHaveAccessibleName(/Given/);
	await expect(page.getByRole('region', { name: 'Other recorded vaccinations' })).toContainText(
		'Cholera'
	);
});

test('another product takes back only what the first one ticked', async ({ page }) => {
	const kid = await ivy(page);
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		recordVisit('1-year'),
		'Record 1-year vaccines'
	);
	const product = field(page, 'Product shortcut');
	await untilHydrated(product);
	const ticked = () =>
		sheet
			.getByRole('checkbox', { checked: true })
			.evaluateAll((boxes) => boxes.map((b) => (b as HTMLInputElement).value));
	const visit = ['hepatitis_a', 'measles,mumps,rubella', 'varicella'];
	await expect.poll(ticked).toEqual(visit);
	// Hib is a shot of the list; the other five are not in it until the product names them.
	await product.selectOption({ label: SIX_IN_ONE });
	await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(3 + 6);
	// Hepatitis B is the person's from here on.
	await sheet.getByRole('checkbox', { name: 'Hepatitis B' }).uncheck();
	await sheet.getByRole('checkbox', { name: 'Hepatitis B' }).check();
	await product.selectOption({ label: 'Rotavirus' });
	await expect
		.poll(async () => (await ticked()).sort())
		.toEqual([...visit, 'hepatitis_b', 'rotavirus'].sort());
	// A product of what the server ticked, then none: those stay ticked.
	await product.selectOption({ label: 'MMR' });
	await product.selectOption({ label: 'Choose a product' });
	await expect.poll(async () => (await ticked()).sort()).toEqual([...visit, 'hepatitis_b'].sort());
	await expectAccessible(page);
});

test('the Record sheet of a child with no schedule lists every vaccine', async ({ page }) => {
	const kid = await ivy(page, '');
	await page.goto(pageUrl(kid));
	await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Record a vaccination' }),
		'Record a vaccination'
	);
	const sheet = page.getByRole('dialog');
	await expect(sheet.getByRole('checkbox', { name: 'Cholera' })).toBeVisible();
	await expect(sheet.getByText('Vaccines given', { exact: true })).toBeVisible();
	await expect(sheet).not.toContainText('Need a vaccine that is not listed?');
});

test('a visit has one card for each group and dose, with its antigens and its window', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	const two = group(page, '2-month vaccines');
	await expect(two.getByRole('listitem')).toHaveCount(5);
	await expect(two.getByRole('listitem').locator('span:first-child').first()).toHaveText(
		'DTaP · dose 1'
	);
	const dtap = line(two, 'DTaP · dose 1');
	await expect(dtap).toContainText('Diphtheria, Tetanus, Pertussis (whooping cough)');
	await expect(dtap.getByRole('link', { name: 'Dismiss DTaP · dose 1' })).toBeVisible();
	// The reason is asked after the tap.
	await expect(two.getByRole('combobox')).toHaveCount(0);
	await expect(two.getByRole('radio')).toHaveCount(0);
	await expect(group(page, '1-year vaccines').getByRole('listitem')).toHaveCount(5);
	await expectAccessible(page);
});

test('a dose with some antigens given and some open is two cards, each with its own', async ({
	page
}) => {
	const kid = await ivy(page);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['diphtheria', 'pertussis'] });
	await page.goto(pageUrl(kid));
	const cards = line(group(page, '2-month vaccines'), 'DTaP · dose 1');
	await givenRow(group(page, '2-month vaccines'), 1).click();
	await expect(cards).toHaveCount(2);
	const given = cards.filter({ hasText: `Given ${shortDate(AT_TWO_MONTHS)}` });
	await expect(given).toHaveAccessibleName('DTaP · dose 1 Given');
	await expect(given).not.toContainText('Tetanus');
	await expect(
		given.getByRole('link', { name: `Edit DTaP · dose 1, Given ${shortDate(AT_TWO_MONTHS)}` })
	).toBeVisible();
	const open = cards.filter({ hasText: 'Tetanus' });
	await expect(open).toHaveAccessibleName('DTaP · dose 1 Overdue');
	await expect(open).not.toContainText('Diphtheria');
});

test('a visit starts with its open doses, names them in its header and folds the given ones', async ({
	page
}) => {
	const kid = await ivy(page);
	await seed(page, kid, {
		given_on: AT_TWO_MONTHS,
		antigens: ['diphtheria', 'tetanus', 'pertussis', 'hib', 'polio']
	});
	await postRedirect(page, `${pageUrl(kid)}/dismiss?/dismiss`, {
		line: 'pneumococcus-1',
		reason: 'not_needed'
	});
	await page.goto(pageUrl(kid));
	const two = group(page, '2-month vaccines');
	const header = two.locator('summary').first();
	await expect(header).toHaveText(/^\s*2-month vaccines\s*Overdue\s*Rotavirus · dose 1\s*$/);
	const names = () =>
		two
			.getByRole('listitem')
			.evaluateAll((rows) => rows.map((r) => r.querySelector('span')?.textContent));
	expect(await names()).toEqual(['Rotavirus · dose 1', 'PCV · dose 1']);
	const row = givenRow(two, 3);
	expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await row.click();
	expect(await names()).toEqual([
		'Rotavirus · dose 1',
		'PCV · dose 1',
		'DTaP · dose 1',
		'Hib · dose 1',
		'IPV · dose 1'
	]);
	await expectAccessible(page);
	// Several open doses are all named; a visit with nothing open names none and folds none.
	await expect(group(page, '4-month vaccines').locator('summary').first()).toContainText(
		'DTaP · dose 2, Hib · dose 2, '
	);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['rotavirus'] });
	await page.goto(pageUrl(kid));
	await openGroup(two);
	await expect(header).toHaveText(/^\s*2-month vaccines\s*Dismissed\s*$/);
	await expect(two.getByRole('listitem')).toHaveCount(5);
	await expect(two.getByText(/^\d+ given$/)).toHaveCount(0);
});

test('Dismiss asks the reason in a sheet and takes the whole card; Undo brings it all back', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	const dtap = line(group(page, '2-month vaccines'), 'DTaP · dose 1');
	const open = () =>
		openSheet(
			page,
			pageUrl(kid),
			(p) => p.getByRole('link', { name: 'Dismiss DTaP · dose 1' }),
			'Dismiss vaccine'
		);
	await open();
	const sheet = page.getByRole('dialog');
	await expect(sheet).toContainText(
		'DTaP · dose 1 stays on the page as Dismissed and can be restored.'
	);
	await expect(sheet.getByRole('radio', { name: 'Not needed' })).toBeChecked();
	await sheet.getByRole('radio', { name: 'Given, date unknown' }).check();
	await expectAccessible(page);
	await sheet.getByRole('button', { name: 'Dismiss', exact: true }).click();
	await expect(sheet).toHaveCount(0);
	await expect(dtap).toHaveCount(1);
	await expect(dtap).toHaveAccessibleName('DTaP · dose 1 Dismissed');
	await expect(dtap).toContainText('Diphtheria, Tetanus, Pertussis (whooping cough)');
	await expect(dtap).toContainText('Dismissed: given, date unknown');

	// The toast's Undo, then the card's own.
	await expect(page.getByText('Dismissed', { exact: true }).last()).toBeVisible();
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(dtap).toHaveAccessibleName('DTaP · dose 1 Overdue');
	await expect(dtap).toContainText('Diphtheria, Tetanus, Pertussis (whooping cough)');
	await open();
	await sheet.getByRole('button', { name: 'Dismiss', exact: true }).click();
	await expect(dtap).toContainText('Dismissed: not needed');
	await dtap.getByRole('button', { name: 'Undo dismissal of DTaP · dose 1' }).click();
	// Said once, by the toast: the status line is for a page without JavaScript.
	await expect(page.getByText('Dismissal undone')).toHaveCount(1);
	await expect(page).toHaveURL(pageUrl(kid));
	await expect(dtap).toHaveAccessibleName('DTaP · dose 1 Overdue');
	await expect(dtap).toContainText('Diphtheria, Tetanus, Pertussis (whooping cough)');
});

test('the Dismiss page of a line that is not open, or of no line, is the Not found page', async ({
	page
}) => {
	const kid = await ivy(page);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['hib'] });
	for (const query of ['?line=hib-1', '?line=nope-1', '?line=../x', '']) {
		await expectNotFoundPage(page, `${pageUrl(kid)}/dismiss${query}`);
	}
});

test('"Note" on a card opens with the chevron that turns', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	const dtap = line(group(page, '2-month vaccines'), 'DTaP · dose 1');
	const summary = dtap.locator('summary');
	await expect(summary).toContainText('Note');
	await expect(summary.locator('svg')).toBeVisible();
	await expect(summary).toHaveCSS('list-style-type', 'none');
	await summary.click();
	await expect(dtap.locator('details')).toHaveAttribute('open', '');
	await expect(summary.locator('svg')).toHaveCSS('rotate', '180deg');
});

test('a visit whose remaining lines are all available folds under Completed', async ({ page }) => {
	const kid = await ivy(page);
	// The birth visit: hepatitis B given, RSV (may not be needed) left available.
	await seed(page, kid, { given_on: IVY_BIRTH, antigens: ['hepatitis_b'] });
	await page.goto(pageUrl(kid));
	await expect(groups(page)).toHaveCount(12);
	const completed = completedGroups(page);
	await expect(completed).toHaveCount(1);
	await expect(completed.getByRole('region')).toHaveCount(1);
	const birth = group(completed, 'Birth');
	await expect(birth.getByRole('heading', { level: 2 })).toHaveText(/Available/);
	await openGroup(birth);
	await givenRow(birth, 1).click();
	const hepB = line(birth, 'Hepatitis B · dose 1');
	await expect(hepB).toContainText(`Given ${shortDate(IVY_BIRTH)}`);
	await expect(hepB).not.toContainText('Usual window');
	await expect(hepB.getByRole('link', { name: /Dismiss/ })).toHaveCount(0);
	const rsv = line(birth, 'RSV · dose 1');
	await expect(rsv).toHaveAccessibleName(/Available/);
	await expect(rsv.getByRole('link', { name: 'Dismiss RSV · dose 1' })).toBeVisible();
	await expectAccessible(page);
});

test('dismissing a visit’s last open line folds it under Completed; undo unfolds it', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await untilHydrated(page.getByLabel('Due before'));
	// The 1-month visit has one line, hepatitis B dose 2.
	const one = group(page, '1-month vaccines');
	await expect(one.getByRole('heading', { level: 2 })).toHaveText(/Overdue/);
	await line(one, 'Hepatitis B · dose 2')
		.getByRole('link', { name: 'Dismiss Hepatitis B · dose 2' })
		.click();
	await page.getByRole('dialog').getByRole('button', { name: 'Dismiss', exact: true }).click();
	const completed = completedGroups(page);
	await expect(completed).toHaveCount(1);
	await expect(groups(page)).toHaveCount(12);
	await expect(completed.getByRole('region')).toHaveCount(1);
	const folded = group(completed, '1-month vaccines');
	await expect(folded.getByRole('heading', { level: 2 })).toHaveText(/Dismissed/);
	await openGroup(folded);
	await expect(line(folded, 'Hepatitis B · dose 2')).toContainText('Dismissed: not needed');
	await expectAccessible(page);

	await line(folded, 'Hepatitis B · dose 2')
		.getByRole('button', { name: 'Undo dismissal of Hepatitis B · dose 2' })
		.click();
	await expect(completedGroups(page)).toHaveCount(0);
	await expect(group(page, '1-month vaccines').getByRole('heading', { level: 2 })).toHaveText(
		/Overdue/
	);
});

test('dismiss-before dismisses the older lines and says how many', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await untilHydrated(page.getByLabel('Due before'));
	const form = page.getByRole('region', { name: 'Dismiss older vaccines' });
	await form.getByRole('button', { name: 'Dismiss older vaccines' }).click();
	const DATE = 'Enter a date that is not in the future and not before the birth date';
	await expectFieldError(form.getByLabel('Due before'), DATE);
	await form.getByLabel('Due before').fill(addDays(TODAY, 1));
	await form.getByRole('button', { name: 'Dismiss older vaccines' }).click();
	await expectFieldError(form.getByLabel('Due before'), DATE);
	await expect(form.getByLabel('Due before')).toHaveValue(addDays(TODAY, 1));

	await form.getByLabel('Due before').fill(TODAY);
	await form.getByLabel('Reason', { exact: true }).selectOption('given_unknown');
	await form.getByRole('button', { name: 'Dismiss older vaccines' }).click();
	const status = page.locator('[data-sonner-toast]');
	await expect(status).toHaveText(/^\s*Dismissed \d+ vaccines?\s*$/);
	const dismissed = Number(/\d+/.exec((await status.textContent())!)![0]);
	expect(dismissed).toBeGreaterThan(1);
	// The page shows as many cards dismissed, folded or not.
	await page.reload();
	await expect(page.getByText('Dismissed: given, date unknown')).toHaveCount(dismissed);
	await expectAccessible(page);
});

test('dismiss-before counts a card that joins one dismissed before', async ({ page }) => {
	const kid = await ivy(page);
	const before = { before: TODAY, reason: 'not_needed' };
	await postForm(page, `${pageUrl(kid)}?/dismissBefore`, before);
	await postRedirect(page, `${pageUrl(kid)}?/undoDismiss`, { line: 'tetanus-1' });
	await page.goto(pageUrl(kid));
	await expect(line(page, 'DTaP · dose 1')).toHaveCount(2);
	await untilHydrated(page.getByLabel('Due before'));
	await page.getByLabel('Due before').fill(TODAY);
	await page.getByRole('button', { name: 'Dismiss older vaccines' }).click();
	await expect(page.locator('[data-sonner-toast]')).toHaveText('Dismissed 1 vaccine');
	// The toast does not wait for the list, which folds the group.
	await expect(line(page, 'DTaP · dose 1')).toHaveCount(0);
	await openGroup(group(page, '2-month vaccines'));
	await expect(line(page, 'DTaP · dose 1')).toHaveCount(1);
});

test('the Dismiss sheet names the vaccines of its card, not those given already', async ({
	page
}) => {
	const kid = await ivy(page);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['diphtheria', 'tetanus'] });
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Dismiss DTaP · dose 1' }),
		'Dismiss vaccine'
	);
	await expect(sheet.getByText('Pertussis (whooping cough)', { exact: true })).toBeVisible();
	await expect(sheet).not.toContainText('Tetanus');
	await expectAccessible(page);
});

test('a vaccine recorded on another phone meanwhile is not dismissed, nor said to be', async ({
	page
}) => {
	const kid = await ivy(page);
	const sheet = await openSheet(
		page,
		pageUrl(kid),
		(p) => p.getByRole('link', { name: 'Dismiss DTaP · dose 1' }),
		'Dismiss vaccine'
	);
	const { id } = await seed(page, kid, {
		given_on: AT_TWO_MONTHS,
		antigens: ['diphtheria', 'tetanus', 'pertussis']
	});
	await sheet.getByRole('button', { name: 'Dismiss', exact: true }).click();
	await expect(
		page.getByRole('heading', { name: 'We can’t find that page', level: 1 })
	).toBeVisible();
	await expect(page.getByText('Dismissed', { exact: true })).toHaveCount(0);
	// No dismissal waits under the dose.
	await postRedirect(page, `${editUrl(kid, id)}?/delete`, {});
	await page.goto(pageUrl(kid));
	await expect(line(page, 'DTaP · dose 1')).toHaveAccessibleName('DTaP · dose 1 Overdue');
});

test('no schedule: a guardian gets a settings link, a caregiver a sentence; doses still list', async ({
	page
}) => {
	const theirs = await leo(page, ana);
	await seed(page, theirs, { given_on: '2025-01-10', antigens: ['typhoid'] });
	const kid = await ivy(page, '');
	await page.goto(pageUrl(kid));
	await expect(page.getByText('No vaccination schedule chosen yet.')).toBeVisible();
	const settings = page.getByRole('link', { name: /Choose a schedule/ });
	expect(await href(settings)).toBe(`${origin}/kids/${kid.id}/settings`);
	await expect(groups(page)).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Dismiss older vaccines' })).toHaveCount(0);
	await expectAccessible(page);

	await page.goto(pageUrl(theirs));
	await expect(page.getByText('No vaccination schedule chosen yet.')).toBeVisible();
	await expect(page.getByText('Ask a guardian to choose one.')).toBeVisible();
	await expect(page.getByRole('link', { name: /Choose a schedule/ })).toHaveCount(0);
	const other = page.getByRole('region', { name: 'Other recorded vaccinations' });
	await expect(other.getByRole('listitem')).toHaveCount(1);
	await expect(other.getByRole('listitem')).toContainText('Typhoid');
	await expect(other.getByRole('listitem')).toContainText('10 Jan 2025');
	await expectAccessible(page);
});

test('a 6-in-1 recorded through the product shortcut fills its lines', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await expect(field(page, 'Date given')).toHaveValue(TODAY);
	await expectAccessible(page);
	await untilHydrated(field(page, 'Date given'));
	await field(page, 'Product shortcut').selectOption({ label: SIX_IN_ONE });
	for (const title of ['DTaP', 'IPV', 'Hib', 'Hepatitis B']) {
		await expect(shot(page, `${title} · dose 1`)).toBeChecked();
	}
	await expect(field(page, 'Measles')).not.toBeChecked();
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await save(page);
	await onPage(page, kid);
	const two = group(page, '2-month vaccines');
	await openGroup(two);
	await givenRow(two, 3).click();
	await expect(line(two, 'DTaP · dose 1')).toHaveAccessibleName(/Given/);
	await expect(line(two, 'Hib · dose 1')).toContainText(`Given ${shortDate(AT_TWO_MONTHS)}`);
	await expect(line(two, 'IPV · dose 1')).toContainText(`Given ${shortDate(AT_TWO_MONTHS)}`);
	await expect(line(two, 'PCV · dose 1')).toHaveAccessibleName(/Overdue/);
});

test('lot and product are stored and read back on the edit page', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Date given'));
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await field(page, 'Measles').check();
	await field(page, 'Lot number').fill('AB123');
	await field(page, 'Product name').fill('Generic MMR');
	await save(page);
	await onPage(page, kid);
	const [id] = await administrations(page, kid);

	await page.goto(editUrl(kid, id));
	await expect(page.getByRole('heading', { name: 'Edit vaccination', level: 1 })).toBeVisible();
	await expect(field(page, 'Date given')).toHaveValue(AT_TWO_MONTHS);
	await expect(field(page, 'Measles')).toBeChecked();
	await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(1);
	await expect(field(page, 'Lot number')).toHaveValue('AB123');
	await expect(field(page, 'Product name')).toHaveValue('Generic MMR');
	await expect(page.locator('input[type="hidden"][name$="_original"]')).toHaveCount(5);
	await expectAccessible(page);
});

test('editing only the note keeps the rest; clearing the lot clears it', async ({ page }) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, {
		given_on: AT_TWO_MONTHS,
		antigens: ['hib'],
		lot: 'L-9',
		note: 'seeded'
	});
	await page.goto(editUrl(kid, row.id));
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Note').fill('left arm');
	await save(page);
	await onPage(page, kid);

	await page.goto(editUrl(kid, row.id));
	await untilHydrated(field(page, 'Lot number'));
	await expect(field(page, 'Note')).toHaveValue('left arm');
	await expect(field(page, 'Lot number')).toHaveValue('L-9');
	await expect(field(page, 'Date given')).toHaveValue(AT_TWO_MONTHS);
	await field(page, 'Lot number').fill('');
	await save(page);
	await onPage(page, kid);
	await page.goto(editUrl(kid, row.id));
	await expect(field(page, 'Lot number')).toHaveValue('');
	await expect(field(page, 'Note')).toHaveValue('left arm');
});

test('a date is not edited onto another record of the same vaccine', async ({ page }) => {
	const kid = await ivy(page);
	await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['polio'] });
	const other = await seed(page, kid, {
		given_on: addDays(AT_TWO_MONTHS, 1),
		antigens: ['polio', 'hib']
	});
	await page.goto(editUrl(kid, other.id));
	await untilHydrated(field(page, 'Date given'));
	await field(page, 'Date given').fill(AT_TWO_MONTHS);
	await field(page, 'Lot number').fill('P-17');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'One of these vaccines is already recorded for this date, so this wasn’t saved.'
	);
	await expect(field(page, 'Date given')).toHaveValue(AT_TWO_MONTHS);
	await expect(field(page, 'Lot number')).toHaveValue('P-17');
	await page.goto(editUrl(kid, other.id));
	await expect(field(page, 'Date given')).toHaveValue(addDays(AT_TWO_MONTHS, 1));
});

test('a vaccination is deleted after the confirm step', async ({ page }) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['hib'] });
	await page.goto(editUrl(kid, row.id));
	const confirm = page.getByRole('button', { name: 'Yes, delete this vaccination' });
	await expect(confirm).toBeHidden();
	await expect(async () => {
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this vaccination', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
	await confirm.click();
	await onPage(page, kid);
	expect(await administrations(page, kid)).toEqual(new Set());
});

test('a vaccination gone under an open edit form or an open delete confirm is the 404 page', async ({
	page
}) => {
	const kid = await ivy(page);
	const first = await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['hib'] });
	const second = await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['measles'] });
	await page.goto(editUrl(kid, first.id));
	await untilHydrated(field(page, 'Note'));
	// Deleted on another phone.
	await postRedirect(page, `${editUrl(kid, first.id)}?/delete`, {});
	await field(page, 'Note').fill('too late');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();

	await page.goto(editUrl(kid, second.id));
	const confirm = page.getByRole('button', { name: 'Yes, delete this vaccination' });
	await expect(async () => {
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this vaccination', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
	await postRedirect(page, `${editUrl(kid, second.id)}?/delete`, {});
	await confirm.click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

test('refused fields show their messages and keep the values', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Date given'));
	const dateMessage = 'Enter a date that is not in the future and not before the birth date';

	await field(page, 'Date given').fill(addDays(TODAY, 1));
	await field(page, 'Measles').check();
	await field(page, 'Lot number').fill('KEEP-1');
	await save(page);
	await expectFieldError(field(page, 'Date given'), dateMessage);
	await expect(field(page, 'Date given')).toHaveValue(addDays(TODAY, 1));
	await expect(field(page, 'Measles')).toBeChecked();
	await expect(field(page, 'Lot number')).toHaveValue('KEEP-1');
	await expectAccessible(page);

	await field(page, 'Date given').fill(addDays(IVY_BIRTH, -1));
	await save(page);
	await expectFieldError(field(page, 'Date given'), dateMessage);
	await expect(field(page, 'Date given')).toHaveValue(addDays(IVY_BIRTH, -1));

	await field(page, 'Date given').fill(TODAY);
	await field(page, 'Measles').uncheck();
	await save(page);
	await expectFieldError(field(page, 'Measles'), 'Choose at least one vaccine from the list');
	await expect(field(page, 'Lot number')).toHaveValue('KEEP-1');

	await field(page, 'Other (product name required)').check();
	await save(page);
	await expectFieldError(field(page, 'Product name'), 'Other needs one');
	await expect(field(page, 'Other (product name required)')).toBeChecked();
	await expectAccessible(page);
	// None was recorded.
	expect(await administrations(page, kid)).toEqual(new Set());
});

test('a caregiver records a dose but gets no dismiss controls, and a posted dismiss is refused', async ({
	page
}) => {
	const kid = await leo(page, ana, 'us');
	await page.goto(pageUrl(kid));
	await expect(groups(page).first()).toBeVisible();
	await expect(page.getByRole('link', { name: /^Dismiss/ })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Dismiss older vaccines' })).toHaveCount(0);
	await expectAccessible(page);

	await page.getByRole('link', { name: 'Record a vaccination' }).click();
	await page.waitForURL((u) => u.pathname === newUrl(kid));
	await untilHydrated(field(page, 'Date given'));
	await shot(page, 'DTaP · dose 1').check();
	await save(page);
	await onPage(page, kid);
	await givenRow(group(page, '2-month vaccines'), 1).click();
	await expect(line(page, 'DTaP · dose 1')).toHaveAccessibleName(/Given/);

	const response = await postForm(page, `${pageUrl(kid)}/dismiss?/dismiss&line=hib-1`, {
		line: 'hib-1',
		reason: 'not_needed'
	});
	expect(response.status()).toBe(403);
	expect(await response.text()).toMatch(
		/role="alert"(?:(?!<\/form>)[^])*Only a guardian can dismiss vaccines</
	);
	const before = await postForm(page, `${pageUrl(kid)}?/dismissBefore`, {
		before: TODAY,
		reason: 'not_needed'
	});
	expect(before.status()).toBe(403);
	expect(await before.text()).toMatch(SHOWN_REFUSAL);
	// Nothing was dismissed: the guardian sees no dismissed line.
	await asParent(page, cleo);
	await page.goto(pageUrl(kid));
	await expect(page.getByText(/^Dismissed: /)).toHaveCount(0);
});

test('no grant, an unknown and another kid’s administration are the same 404 page', async ({
	page
}) => {
	const mia = await ivy(page);
	const mias = await seed(page, mia, { given_on: IVY_BIRTH, antigens: ['hib'] });
	const kid = await ivy(page);
	const ivys = await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['hib'] });
	const unknown = await expectNotFoundPage(page, editUrl(kid, 'v-000000000999'));
	expect(await expectNotFoundPage(page, editUrl(kid, mias.id))).toBe(unknown);
	expect(await expectNotFoundPage(page, editUrl(kid, 'bad%20id'))).toBe(unknown);

	await asParent(page, dan);
	for (const path of [pageUrl(kid), newUrl(kid), editUrl(kid, ivys.id)]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}
});

test('an extra dose is listed under Other with its product and opens its edit page', async ({
	page
}) => {
	const kid = await ivy(page);
	const typhoid = await seed(page, kid, {
		given_on: AT_TWO_MONTHS,
		antigens: ['typhoid'],
		product: 'Travel jab'
	});
	await page.goto(pageUrl(kid));
	const other = page.getByRole('region', { name: 'Other recorded vaccinations' });
	await expect(other.getByRole('listitem')).toHaveCount(1);
	await expect(other.getByRole('listitem')).toContainText('Typhoid');
	await expect(other.getByRole('listitem')).toContainText('Travel jab');
	const link = other.getByRole('link');
	expect(await href(link)).toBe(`${origin}${editUrl(kid, typhoid.id)}`);
});

test.describe('at phone width', () => {
	test.use({ viewport: PHONE });

	test('no horizontal overflow with an 80-character product on the page and a 200-character note on the edit page', async ({
		page
	}) => {
		const kid = await ivy(page);
		const row = await seed(page, kid, {
			given_on: AT_TWO_MONTHS,
			antigens: ['typhoid'],
			product: 'p'.repeat(80),
			note: 'n'.repeat(200)
		});
		await page.goto(pageUrl(kid));
		const other = page.getByRole('region', { name: 'Other recorded vaccinations' });
		await expect(other.getByText('p'.repeat(80))).toBeVisible();
		expect(await overflows(page)).toBe(false);
		await page.goto(editUrl(kid, row.id));
		await expect(field(page, 'Note')).toHaveValue('n'.repeat(200));
		expect(await overflows(page)).toBe(false);
	});
});

test('an Also available line carries its status in its name and links a given dose', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	const also = page.getByRole('region', { name: 'Also available' });
	const covid = 'COVID-19, dose 1';
	await expect(line(also, covid)).toHaveAccessibleName(new RegExp(`Available from ${SHORT_DATE}`));

	const given = addDays(IVY_BIRTH, 200);
	const dose = await seed(page, kid, { given_on: given, antigens: ['covid19'] });
	await page.reload();
	await expect(line(also, covid)).toHaveAccessibleName(new RegExp(`Given ${shortDate(given)}`));
	const link = line(also, covid).getByRole('link', { name: `Given ${shortDate(given)}` });
	expect(await href(link)).toBe(`${origin}${editUrl(kid, dose.id)}`);
	await expectAccessible(page);
});

test('the page is linked from the kid home and stays reachable with the module off', async ({
	page
}) => {
	const theirs = await leo(page, ana, 'us');
	const kid = await ivy(page);
	await setModules(page, kid.id, { Vaccines: false });
	const nav = (p: Page) =>
		p.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /^\s*Vaccines/ });
	await page.goto(`/kids/${kid.id}`);
	await expect(nav(page)).toHaveCount(0);
	await page.goto(pageUrl(kid));
	await onPage(page, kid);
	await page.goto(`/kids/${theirs.id}`);
	expect(await href(nav(page))).toBe(`${origin}${pageUrl(theirs)}`);
	const row = await seed(page, kid, { given_on: AT_TWO_MONTHS, antigens: ['hib'] });
	for (const path of [pageUrl(kid), newUrl(kid), editUrl(kid, row.id)]) {
		const response = await page.request.get(path);
		expect(response.status()).toBe(200);
		expect(response.headers()['cache-control']).toBe('no-store');
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('vaccines recorded on another phone while their page is open are not recorded twice', async ({
		page
	}) => {
		const kid = await ivy(page);
		await page.goto(`${newUrl(kid)}?visit=2m`);
		await field(page, 'Date given').fill(AT_TWO_MONTHS);
		await field(page, 'Note').fill('left thigh');
		await recordElsewhere(page, kid, ['hib']);
		for (let i = 0; i < 2; i++) {
			await save(page);
			await expect(page.getByRole('alert')).toHaveText(STALE);
			await expect(
				page.getByRole('heading', { name: 'Record 2-month vaccines', level: 1 })
			).toBeVisible();
			await expect(shot(page, 'DTaP · dose 1')).toBeChecked();
			await expect(field(page, HIB)).toBeChecked();
			await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(5);
			await expect(field(page, 'Note')).toHaveValue('left thigh');
			expect((await administrations(page, kid)).size).toBe(1);
		}
	});

	test('record, dismiss, undo and dismiss-before work as plain forms', async ({ page }) => {
		const kid = await ivy(page);
		await page.goto(newUrl(kid));
		await field(page, 'Product shortcut').selectOption({ label: SIX_IN_ONE });
		await expect(field(page, 'Diphtheria')).not.toBeChecked();
		await field(page, 'Diphtheria').check();
		await shot(page, 'Hib · dose 1').check();
		await field(page, 'Date given').fill(AT_TWO_MONTHS);
		await save(page);
		await onPage(page, kid);
		await openGroup(group(page, '2-month vaccines'));
		await givenRow(group(page, '2-month vaccines'), 2).click();
		await expect(line(page, 'DTaP · dose 1').last()).toHaveAccessibleName(/Given/);
		const [id] = await administrations(page, kid);
		await page.goto(editUrl(kid, id));
		await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(2);
		await expect(field(page, HIB)).toBeChecked();

		await page.goto(pageUrl(kid));
		await openGroup(group(page, '2-month vaccines'));
		const rota = line(page, 'Rotavirus · dose 1');
		await rota.getByRole('link', { name: 'Dismiss Rotavirus · dose 1' }).click();
		await expect(page.getByRole('heading', { name: 'Dismiss vaccine', level: 1 })).toBeVisible();
		await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
		await expect(page.getByRole('status')).toHaveText('Dismissed');
		await expect(line(page, 'Rotavirus · dose 1')).toContainText('Dismissed: not needed');
		await page.getByRole('button', { name: 'Undo dismissal of Rotavirus · dose 1' }).click();
		await expect(page.getByRole('status')).toHaveText('Dismissal undone');
		await expect(line(page, 'Rotavirus · dose 1')).toHaveAccessibleName(/Overdue/);

		const form = page.getByRole('region', { name: 'Dismiss older vaccines' });
		await form.getByLabel('Due before').fill(TODAY);
		await form.getByRole('button', { name: 'Dismiss older vaccines' }).click();
		await expect(page.getByRole('status')).toHaveText(/^Dismissed \d+ vaccines?$/);
	});
});
