import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { VISIT_KIND_LABEL } from '../src/lib/constants';
import { when } from '../src/lib/dates';
import { instantToLocalInput } from '../src/lib/time-zone';
import type { VisitKind } from '../src/lib/types';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectFieldError,
	expectNotFoundPage,
	newKid,
	openSheet,
	parentSession,
	postRedirect,
	searchOf,
	setModules,
	share,
	slowly,
	submit,
	tapTwice,
	untilHydrated,
	type ParentSession
} from './hbt';

// The visits list, the visit page and its cancel and restore, the add and edit sheets, delete and the calendar file
// (legacy visits.spec.ts) against the real API. Visits are made through the app's own add form (postForm); what a
// save sent is read back through the pages, and the exact bodies are ui/e2e/unit/server/visit-form.spec.ts's.

type Kid = Awaited<ReturnType<typeof newKid>>;
type Visit = { id: string; starts_at: string; kind: VisitKind };

const MS_PER_MINUTE = 60_000;
const DAY_MIN = 24 * 60;
const rfc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
// An instant on a whole minute, offset minutes from now, so a datetime-local input shows it exactly.
const minute = (offset: number) =>
	rfc(Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE + offset * MS_PER_MINUTE);
const days = (n: number) => minute(n * DAY_MIN);

const LEO = { birthDate: '2024-08-20', timeZone: 'Europe/Madrid' };

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

/** Ana's own child in UTC, as Mia. */
async function mia(page: Page) {
	await asParent(page, ana);
	return newKid(page, { name: 'Mia', birthDate: '2026-07-08' });
}
/** Cleo's child in Madrid, as Leo, with Ana its caregiver; page is left signed in as who. */
async function leo(page: Page, who: ParentSession) {
	await asParent(page, cleo);
	const kid = await newKid(page, { name: 'Leo', ...LEO });
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, who);
	return kid;
}

const listUrl = (kid: Kid) => `/kids/${kid.id}/visits`;
const visitUrl = (kid: Kid, id: string) => `${listUrl(kid)}/${id}`;
const newUrl = (kid: Kid) => `${listUrl(kid)}/new`;
const editUrl = (kid: Kid, id: string) => `${visitUrl(kid, id)}/edit`;

const visitIds = async (page: Page, kid: Kid) =>
	new Set(
		[
			...(await (await page.request.get(listUrl(kid))).text()).matchAll(
				new RegExp(`href="/kids/${kid.id}/visits/([A-Za-z0-9-]+)"`, 'g')
			)
		]
			.map((m) => m[1])
			.filter((id) => id !== 'new')
	);

type Body = {
	starts_at: string;
	kind?: VisitKind;
	duration_min?: number;
	provider?: string;
	location?: string;
	note?: string;
};

// A visit made through the add form; its id is the one link the list gained.
async function seedVisit(page: Page, kid: Kid, body: Body, { id = true } = {}): Promise<Visit> {
	const before = id ? await visitIds(page, kid) : new Set<string>();
	const kind = body.kind ?? 'well_child';
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		starts_at: instantToLocalInput(body.starts_at, kid.timeZone),
		duration_min: String(body.duration_min ?? 30),
		kind,
		provider: body.provider ?? '',
		location: body.location ?? '',
		note: body.note ?? '',
		provider_npi: '',
		provider_npi_for: ''
	});
	if (!id) return { id: '', starts_at: body.starts_at, kind };
	const made = [...(await visitIds(page, kid))].filter((v) => !before.has(v));
	expect(made).toHaveLength(1);
	return { id: made[0], starts_at: body.starts_at, kind };
}
const cancelVisit = (page: Page, kid: Kid, id: string) =>
	postRedirect(page, `${visitUrl(kid, id)}?/cancel`, {});

type Outcome = {
	notes?: string;
	kg?: string;
	vaccines?: string[][];
	medications?: { name: string; dose: string }[];
};

// What was recorded at a past visit, through its outcome form.
async function seedOutcome(page: Page, kid: Kid, v: Visit, o: Outcome) {
	const html = await (await page.request.get(`${visitUrl(kid, v.id)}/outcome`)).text();
	const revision = /name="revision"[^>]*value="(\d+)"|value="(\d+)"[^>]*name="revision"/.exec(html);
	const day = v.starts_at.slice(0, 10);
	const fields: Record<string, string | string[]> = {
		revision: revision![1] ?? revision![2],
		outcome_notes: o.notes ?? ''
	};
	if (o.kg) {
		Object.assign(fields, {
			add_growth: 'on',
			'growth.measured_on': day,
			'growth.weight_unit': 'kg',
			'growth.weight_kg': o.kg,
			'growth.length_unit': 'cm',
			'growth.head_unit': 'cm'
		});
	}
	if (o.vaccines) {
		fields.add_vaccinations = 'on';
		for (const [i, antigens] of o.vaccines.entries()) {
			fields[`vaccinations.${i}.given_on`] = day;
			fields[`vaccinations.${i}.antigens`] = antigens;
		}
	}
	if (o.medications) {
		fields.add_medications = 'on';
		for (const [i, m] of o.medications.entries()) {
			Object.assign(fields, {
				[`medications.${i}.name`]: m.name,
				[`medications.${i}.dose`]: m.dose,
				[`medications.${i}.kind`]: 'none',
				[`medications.${i}.active`]: 'on'
			});
		}
	}
	await postRedirect(page, `${visitUrl(kid, v.id)}/outcome?/save`, fields);
}

// A row is named by its visible text: the kind, the date and time, then the provider and the badge.
const rowName = (v: Pick<Visit, 'kind' | 'starts_at'>, kid: Kid) => {
	const start = `${VISIT_KIND_LABEL[v.kind]} ${when(v.starts_at, new Date(), kid.timeZone)}`;
	return new RegExp(`^${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
};
const group = (page: Page, name: 'Upcoming' | 'Past') =>
	page.getByRole('list', { name, exact: true });
const rowsOf = (page: Page, name: 'Upcoming' | 'Past') => group(page, name).getByRole('link');
const field = (where: Page | Locator, label: string) => where.getByLabel(label, { exact: true });
const save = (where: Page | Locator) =>
	submit(where.getByRole('button', { name: 'Save', exact: true }));
const addLink = (page: Page) => page.getByRole('link', { name: 'Add a visit', exact: true });
const editLink = (page: Page) => page.getByRole('link', { name: 'Edit visit', exact: true });
const toast = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });

async function onList(page: Page, kid: Kid) {
	await page.waitForURL((u) => u.pathname === listUrl(kid) && searchOf(u) === '');
	await expect(page.getByRole('heading', { level: 1, name: 'Medical visits' })).toBeVisible();
}
async function onVisit(page: Page, label: string) {
	await expect(page.getByRole('heading', { level: 1, name: label, exact: true })).toBeVisible();
}
async function fillVisit(where: Page | Locator, at: string, kind: string, kid: Kid) {
	await field(where, 'Date and time').fill(instantToLocalInput(at, kid.timeZone));
	await where.getByRole('radio', { name: kind, exact: true }).check();
}

test('lists upcoming visits soonest first and past visits newest first, cancelled ones marked', async ({
	page
}) => {
	const kid = await mia(page);
	const later = await seedVisit(page, kid, {
		starts_at: days(3),
		kind: 'dental',
		provider: 'Dr. Lee'
	});
	const soon = await seedVisit(page, kid, { starts_at: days(1) });
	const recent = await seedVisit(page, kid, { starts_at: days(-2), kind: 'sick' });
	const old = await seedVisit(page, kid, { starts_at: days(-5), kind: 'emergency' });
	const dropped = await seedVisit(page, kid, { starts_at: days(2), kind: 'specialist' });
	await cancelVisit(page, kid, dropped.id);
	const response = await page.goto(listUrl(kid));
	expect(response?.headers()['cache-control']).toBe('no-store');
	await onList(page, kid);
	await expect(page.getByText('Times are in UTC')).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: 'Upcoming' })).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: 'Past' })).toBeVisible();
	const upcoming = rowsOf(page, 'Upcoming');
	await expect(upcoming).toHaveCount(3);
	for (const [i, v] of [soon, dropped, later].entries()) {
		await expect(upcoming.nth(i)).toHaveAccessibleName(rowName(v, kid));
	}
	const past = rowsOf(page, 'Past');
	await expect(past).toHaveCount(2);
	for (const [i, v] of [recent, old].entries()) {
		await expect(past.nth(i)).toHaveAccessibleName(rowName(v, kid));
	}
	await expect(upcoming.nth(1)).toContainText('Cancelled');
	await expect(upcoming.nth(0)).not.toContainText('Cancelled');
	await expect(upcoming.nth(2)).toContainText('Dr. Lee');
	await expect(upcoming.nth(0).getByRole('heading', { level: 3 })).toHaveText('Well-child visit');
	await expectAccessible(page);

	await upcoming.nth(2).click();
	await expect(page).toHaveURL(visitUrl(kid, later.id));
	await onVisit(page, 'Dental visit');
});

test('the Visits entry of the navigation opens the list', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(`/kids/${kid.id}`);
	await page
		.getByRole('navigation', { name: 'Primary' })
		.getByRole('link', { name: /^\s*Visits/ })
		.click();
	await onList(page, kid);
});

test('an empty list invites to add a visit', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(listUrl(kid));
	await onList(page, kid);
	const empty = page.locator('[data-slot=empty-state]', { hasText: 'No visits yet' });
	await expect(empty).toHaveCSS('border-style', 'dashed');
	await expect(empty.getByRole('link', { name: 'Add a visit' })).toBeVisible();
	await expect(addLink(page)).toHaveCount(1);
	await expect(addLink(page)).toHaveAttribute('data-drawer', 'Add a visit');
	await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(0);
	await expectAccessible(page);
});

test('past visits page with Older, and Back to newest returns to the first page', async ({
	page
}) => {
	const kid = await mia(page);
	const seeded: Visit[] = [];
	for (let i = 1; i <= 51; i++) {
		seeded.push(await seedVisit(page, kid, { starts_at: days(-i) }, { id: false }));
	}
	await page.goto(listUrl(kid));
	await expect(rowsOf(page, 'Past')).toHaveCount(50);
	await page.getByRole('link', { name: 'Older', exact: true }).click();
	await expect(rowsOf(page, 'Past')).toHaveCount(1);
	await expect(rowsOf(page, 'Past').first()).toHaveAccessibleName(rowName(seeded[50], kid));
	await expect(page.getByRole('link', { name: 'Older', exact: true })).toHaveCount(0);
	await expectAccessible(page);
	await page.getByRole('link', { name: 'Back to newest' }).click();
	await expect(rowsOf(page, 'Past')).toHaveCount(50);
});

test('an unusable page link says so on the list', async ({ page }) => {
	const kid = await mia(page);
	await page.goto(`${listUrl(kid)}?cursor=not-a-cursor`);
	await expect(page.getByRole('alert')).toHaveText('That page link no longer works');
	await expect(page.getByRole('link', { name: 'Back to newest' })).toBeVisible();
});

test('add a visit in a sheet: it closes, says so and the list shows the visit', async ({
	page
}) => {
	const kid = await mia(page);
	await seedVisit(page, kid, { starts_at: days(-1) });
	const sheet = await openSheet(page, listUrl(kid), addLink, 'Add a visit');
	await expect(page).toHaveURL(newUrl(kid));
	await expect(page.getByRole('heading', { level: 1, name: 'Medical visits' })).toBeVisible();
	await expect(sheet.getByText('Times are in UTC')).toBeVisible();
	await expect(field(sheet, 'Length (minutes)')).toHaveValue('30');
	await expectAccessible(page);

	const at = days(4);
	await fillVisit(sheet, at, 'Dental visit', kid);
	await field(sheet, 'Doctor or clinic (optional)').fill(' Dr. Lee ');
	await field(sheet, 'Place (optional)').fill('12 Main St');
	await field(sheet, 'Reason (optional)').fill('Check-up');
	await save(sheet);
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Visit added')).toBeVisible();
	await expect(page).toHaveURL(listUrl(kid));
	await expect(rowsOf(page, 'Upcoming')).toHaveCount(1);
	await expect(rowsOf(page, 'Upcoming').first()).toHaveAccessibleName(
		rowName({ kind: 'dental', starts_at: at }, kid)
	);
	// What was saved, read back: trimmed, with the default length.
	await rowsOf(page, 'Upcoming').first().click();
	await onVisit(page, 'Dental visit');
	await expect(
		page.getByText(`${when(at, new Date(), kid.timeZone)} · 30 min`, { exact: true })
	).toBeVisible();
	await expect(page.getByText('Dr. Lee · 12 Main St', { exact: true })).toBeVisible();
	await expect(page.getByText('Reason: Check-up', { exact: true })).toBeVisible();
});

test('a refused add keeps the sheet open with its messages and values', async ({ page }) => {
	const kid = await mia(page);
	const sheet = await openSheet(page, listUrl(kid), addLink, 'Add a visit');
	await field(sheet, 'Reason (optional)').fill('kept');
	await save(sheet);
	await expect(sheet.getByText('Check the fields with a message.')).toBeVisible();
	await expectFieldError(sheet.getByRole('radiogroup', { name: 'Kind' }), 'Choose a kind');
	await expect(field(sheet, 'Reason (optional)')).toHaveValue('kept');

	await sheet.getByRole('radio', { name: 'Sick visit', exact: true }).check();
	await field(sheet, 'Length (minutes)').fill('4');
	await save(sheet);
	await expectFieldError(field(sheet, 'Length (minutes)'), 'Enter a length from 5 to 720 minutes');

	await field(sheet, 'Length (minutes)').fill('30');
	await field(sheet, 'Date and time').fill('2001-01-01T09:00');
	await save(sheet);
	// The API refuses a start before the birth date; the reader has no birth date.
	await expectFieldError(
		field(sheet, 'Date and time'),
		'Enter a date and time from the birth date to 731 days from now'
	);
	await expect(page).toHaveURL(newUrl(kid));
	await expectAccessible(page);
});

test('the add page opened directly is a page with its own heading and Cancel link', async ({
	page
}) => {
	const kid = await mia(page);
	const response = await page.goto(newUrl(kid));
	expect(response?.headers()['cache-control']).toBe('no-store');
	await expect(page.getByRole('heading', { level: 1, name: 'Add a visit' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', /visits$/);
	await expectAccessible(page);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('add a visit, fail on a missing kind and fix it', async ({ page }) => {
		const kid = await mia(page);
		await page.goto(listUrl(kid));
		await addLink(page).click();
		await expect(page).toHaveURL(newUrl(kid));
		const at = days(2);
		await field(page, 'Date and time').fill(instantToLocalInput(at, kid.timeZone));
		await save(page);
		await expect(page.getByText('Check the fields with a message.')).toBeVisible();
		await expectFieldError(page.getByRole('radiogroup', { name: 'Kind' }), 'Choose a kind');
		await page.getByRole('radio', { name: 'Other visit', exact: true }).check();
		await save(page);
		await onList(page, kid);
		await expect(rowsOf(page, 'Upcoming')).toHaveCount(1);
		await expect(rowsOf(page, 'Upcoming').first()).toHaveAccessibleName(
			rowName({ kind: 'other', starts_at: at }, kid)
		);
	});

	test('edit, cancel and restore a visit', async ({ page }) => {
		const kid = await mia(page);
		const v = await seedVisit(page, kid, { starts_at: days(3) });
		await page.goto(visitUrl(kid, v.id));
		await editLink(page).click();
		await expect(page).toHaveURL(editUrl(kid, v.id));
		await field(page, 'Length (minutes)').fill('45');
		await save(page);
		await expect(page).toHaveURL(`${visitUrl(kid, v.id)}?saved=Visit+saved`);
		await expect(page.getByText(/· 45 min$/)).toBeVisible();

		await submit(page.getByRole('button', { name: 'Cancel visit' }));
		await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
		await submit(page.getByRole('button', { name: 'Restore visit' }));
		await expect(page.getByText('Upcoming', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Cancel visit' })).toBeVisible();
	});
});

test('the visit page shows the visit on the kid’s clock with its actions', async ({ page }) => {
	const kid = await leo(page, cleo);
	const v = await seedVisit(page, kid, {
		starts_at: days(2),
		duration_min: 45,
		kind: 'specialist',
		provider: 'Dr. Lee',
		location: '12 Main St',
		note: '4-month check'
	});
	const response = await page.goto(visitUrl(kid, v.id));
	expect(response?.headers()['cache-control']).toBe('no-store');
	await onVisit(page, 'Specialist visit');
	await expect(page.getByText('Upcoming', { exact: true })).toBeVisible();
	await expect(
		page.getByText(`${when(v.starts_at, new Date(), LEO.timeZone)} · 45 min`, {
			exact: true
		})
	).toBeVisible();
	await expect(page.getByText('Dr. Lee · 12 Main St', { exact: true })).toBeVisible();
	await expect(page.getByText('Reason: 4-month check', { exact: true })).toBeVisible();
	await expect(page.getByText(`Times are in ${LEO.timeZone}`)).toBeVisible();
	await expect(editLink(page)).toHaveAttribute('data-drawer', 'Edit visit');
	await expect(page.getByRole('button', { name: 'Cancel visit' })).toBeVisible();
	// An upcoming visit has no outcome to record.
	await expect(page.getByRole('link', { name: 'Record the visit' })).toHaveCount(0);
	await expectAccessible(page);
});

test('edit a visit in a sheet over the visit page: what changed is saved, the rest kept', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3), provider: 'Dr. Lee', note: 'Check' });
	const sheet = await openSheet(page, visitUrl(kid, v.id), editLink, 'Edit visit');
	await expect(page).toHaveURL(editUrl(kid, v.id));
	await expect(field(sheet, 'Doctor or clinic (optional)')).toHaveValue('Dr. Lee');
	await expect(sheet.getByRole('radio', { name: 'Well-child visit' })).toBeChecked();
	await expectAccessible(page);
	await field(sheet, 'Length (minutes)').fill('60');
	await field(sheet, 'Doctor or clinic (optional)').fill('');
	await save(sheet);
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Visit saved')).toBeVisible();
	await expect(page).toHaveURL(visitUrl(kid, v.id));
	await expect(page.getByText(/· 60 min$/)).toBeVisible();
	await expect(page.getByText('Dr. Lee')).toHaveCount(0);
	await expect(page.getByText('Reason: Check', { exact: true })).toBeVisible();
	await onVisit(page, 'Well-child visit');
});

test('the edit page opened directly keeps the stored start and its Cancel returns to the visit', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3) });
	await page.goto(editUrl(kid, v.id));
	await expect(page.getByRole('heading', { level: 1, name: 'Edit visit' })).toBeVisible();
	await untilHydrated(field(page, 'Date and time'));
	await expect(field(page, 'Date and time')).toHaveValue(
		instantToLocalInput(v.starts_at, kid.timeZone)
	);
	// Saved untouched: it sends nothing (visit-form.spec.ts) and lands on the visit unchanged.
	await save(page);
	await expect(page).toHaveURL(visitUrl(kid, v.id));
	await expect(
		page.getByText(`${when(v.starts_at, new Date(), kid.timeZone)} · 30 min`, {
			exact: true
		})
	).toBeVisible();
	await page.goto(editUrl(kid, v.id));
	await page.getByRole('link', { name: 'Cancel' }).click();
	await expect(page).toHaveURL(visitUrl(kid, v.id));
});

// Restore visit comes where Cancel visit was: a second tap there would take the first one back.
test('a second tap on Cancel visit does not restore it', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3) });
	await page.goto(visitUrl(kid, v.id));
	await page.waitForLoadState('networkidle');
	await slowly(page, 40);
	await tapTwice(page, page.getByRole('button', { name: 'Cancel visit' }), 500);
	await expect(toast(page, 'Visit cancelled')).toBeVisible();
	await page.waitForTimeout(1500);
	await page.reload();
	await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
});

test('cancel and restore a visit, each with its toast', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(-1), kind: 'sick' });
	await page.goto(visitUrl(kid, v.id));
	await onVisit(page, 'Sick visit');
	await expect(page.getByText('Past', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Record the visit' })).toHaveAttribute(
		'data-drawer',
		'After the visit'
	);
	await submit(page.getByRole('button', { name: 'Cancel visit' }));
	await expect(toast(page, 'Visit cancelled')).toBeVisible();
	await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Record the visit' })).toHaveCount(0);
	await expectAccessible(page);

	await submit(page.getByRole('button', { name: 'Restore visit' }));
	await expect(toast(page, 'Visit restored')).toBeVisible();
	await expect(page.getByText('Past', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Cancel visit' })).toBeVisible();
});

test('a visit with an outcome cannot be cancelled, and shows what was recorded', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(-2), kind: 'sick' });
	// A page opened before the outcome still offers the cancel, and the server refuses it.
	const older = await page.context().newPage();
	await older.goto(visitUrl(kid, v.id));
	await seedOutcome(page, kid, v, {
		notes: 'Healthy.',
		kg: '6.4',
		medications: [{ name: 'Amoxicillin', dose: '5 ml' }]
	});
	await page.goto(visitUrl(kid, v.id));
	await expect(page.getByRole('heading', { level: 2, name: 'After the visit' })).toBeVisible();
	await expect(page.getByText('Healthy.', { exact: true })).toBeVisible();
	await expect(
		page.getByRole('heading', { level: 2, name: 'Recorded at this visit' })
	).toBeVisible();
	const main = page.getByRole('main');
	const growth = main.getByRole('link', { name: /^Growth\s*\d/ });
	await expect(growth).toHaveAttribute('data-drawer', 'Edit measurement');
	await expect(growth).toHaveAttribute(
		'href',
		new RegExp(`^/kids/${kid.id}/growth/[A-Za-z0-9-]+$`)
	);
	await expect(main.getByRole('link', { name: /^Medication\s*Amoxicillin/ })).toHaveAttribute(
		'data-drawer',
		'Edit course'
	);
	await expect(page.getByRole('link', { name: 'Record the visit' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Add more from the visit' })).toHaveAttribute(
		'href',
		`${visitUrl(kid, v.id)}/outcome`
	);
	await expectAccessible(page);

	await expect(page.getByRole('button', { name: 'Cancel visit' })).toHaveCount(0);

	await submit(older.getByRole('button', { name: 'Cancel visit' }));
	await expect(older.getByRole('alert')).toHaveText(
		'This visit has notes or records from the visit. Remove them first, or delete the visit.'
	);
	await expect(older.getByText('Past', { exact: true })).toBeVisible();
	await expect(older.locator('[data-sonner-toast]')).toHaveCount(0);
	await expectAccessible(older);
	await older.close();
});

test('a guardian sees the switched-off card with a link to the modules page, and no list, add link or nav entry', async ({
	page
}) => {
	const kid = await mia(page);
	await seedVisit(page, kid, { starts_at: days(1) });
	await setModules(page, kid.id, { 'Medical visits': false });
	await page.goto(listUrl(kid));
	await onList(page, kid);
	await expect(page.getByText(`Medical visits is switched off for ${kid.name}`)).toBeVisible();
	await expect(page.getByText('Visits are kept. Nothing is deleted.')).toBeVisible();
	await expect(group(page, 'Upcoming')).toHaveCount(0);
	await expect(addLink(page)).toHaveCount(0);
	await expect(page.getByRole('link', { name: /^\s*Visits/ })).toHaveCount(0);
	await expectAccessible(page);
	await page.getByRole('link', { name: 'Open modules' }).click();
	await expect(page).toHaveURL(`/kids/${kid.id}/modules`);
});

test('a caregiver of Leo reads that a guardian can switch visits on', async ({ page }) => {
	const kid = await leo(page, cleo);
	await setModules(page, kid.id, { 'Medical visits': false });
	await asParent(page, ana);
	await page.goto(listUrl(kid));
	await onList(page, kid);
	await expect(page.getByText('Medical visits is switched off for Leo')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Open modules' })).toHaveCount(0);
	await expect(page.getByText('A guardian can switch it on.')).toBeVisible();
	await expectAccessible(page);
});

test('a caregiver adds, edits and cancels a visit as a guardian does', async ({ page }) => {
	const kid = await leo(page, ana);
	const sheet = await openSheet(page, listUrl(kid), addLink, 'Add a visit');
	await expect(sheet.getByText(`Times are in ${LEO.timeZone}`)).toBeVisible();
	const at = days(5);
	await fillVisit(sheet, at, 'Well-child visit', kid);
	await save(sheet);
	await expect(toast(page, 'Visit added')).toBeVisible();
	await expect(rowsOf(page, 'Upcoming').first()).toHaveAccessibleName(
		rowName({ kind: 'well_child', starts_at: at }, kid)
	);

	await rowsOf(page, 'Upcoming').first().click();
	await expect(page).toHaveURL(new RegExp(`${listUrl(kid)}/[A-Za-z0-9-]+$`));
	const path = new URL(page.url()).pathname;
	const edit = await openSheet(page, path, editLink, 'Edit visit');
	await edit.getByRole('radio', { name: 'Dental visit', exact: true }).check();
	await save(edit);
	await expect(toast(page, 'Visit saved')).toBeVisible();
	await onVisit(page, 'Dental visit');
	await submit(page.getByRole('button', { name: 'Cancel visit' }));
	await expect(toast(page, 'Visit cancelled')).toBeVisible();
	// The guardian sees it cancelled.
	await asParent(page, cleo);
	await page.goto(path);
	await expect(page.getByText('Cancelled', { exact: true })).toBeVisible();
});

test('a parent without a grant, an unknown kid, a visit that is not this kid’s get the same 404 page', async ({
	page
}) => {
	const kid = await mia(page);
	const mine = await seedVisit(page, kid, { starts_at: days(1) });
	const theirs = await leo(page, cleo);
	const others = await seedVisit(page, theirs, { starts_at: days(1) });
	const unknownKid = { ...kid, id: 'k-unknown' };
	await asParent(page, dan);
	const unknown = await expectNotFoundPage(page, listUrl(unknownKid));
	for (const path of [
		listUrl(kid),
		newUrl(kid),
		newUrl(unknownKid),
		visitUrl(kid, mine.id),
		editUrl(kid, mine.id),
		visitUrl(unknownKid, mine.id)
	]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}

	await asParent(page, ana);
	for (const path of [
		visitUrl(kid, 'vis-000000009999'),
		editUrl(kid, 'vis-000000009999'),
		visitUrl(kid, others.id),
		editUrl(kid, others.id),
		visitUrl(kid, 'a b'),
		editUrl(kid, 'a b')
	]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}
});

test('a visit gone under an open edit form or an open delete confirm is the 404 page', async ({
	page
}) => {
	const kid = await mia(page);
	const first = await seedVisit(page, kid, { starts_at: days(2) });
	const second = await seedVisit(page, kid, { starts_at: days(3) });
	await page.goto(editUrl(kid, first.id));
	await untilHydrated(field(page, 'Reason (optional)'));
	// Deleted on another phone.
	await postRedirect(page, `${visitUrl(kid, first.id)}?/delete`, {});
	await field(page, 'Reason (optional)').fill('too late');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();

	await page.goto(visitUrl(kid, second.id));
	await openConfirm(page);
	await postRedirect(page, `${visitUrl(kid, second.id)}?/delete`, {});
	await page.getByRole('button', { name: 'Yes, delete this visit' }).click();
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
});

// Delete and the calendar file.
const calendarUrl = (kid: Kid, id: string, detail?: string) =>
	`${visitUrl(kid, id)}/calendar${detail ? `?detail=${detail}` : ''}`;
const confirmOf = (page: Page) => page.locator('details').filter({ hasText: 'Delete visit' });
async function openConfirm(page: Page) {
	await expect(async () => {
		if (!(await page.getByRole('button', { name: 'Yes, delete this visit' }).isVisible())) {
			await confirmOf(page).locator('summary').click();
		}
		await expect(page.getByRole('button', { name: 'Yes, delete this visit' })).toBeVisible({
			timeout: 1000
		});
	}).toPass();
	return confirmOf(page);
}
const linkedBox = (page: Page | Locator) =>
	page.getByRole('checkbox', { name: 'Also delete these records', exact: true });
const STAY = 'The records stay in Growth, Vaccines and Medication.';

// A past visit that recorded a measurement, two vaccines and a course with two logged doses.
async function seedRecorded(page: Page, kid: Kid) {
	const v = await seedVisit(page, kid, { starts_at: days(-2), kind: 'sick' });
	await seedOutcome(page, kid, v, {
		kg: '6.4',
		vaccines: [['diphtheria'], ['measles']],
		medications: [{ name: 'Amoxicillin', dose: '5 ml' }]
	});
	const medication = `/kids/${kid.id}/medication`;
	const course =
		/href="\/kids\/[^/]+\/medication\/([A-Za-z0-9-]+)"[^>]*aria-label="Edit Amoxicillin"/.exec(
			await (await page.request.get(medication)).text()
		)![1];
	for (let i = 0; i < 2; i++) {
		await postRedirect(page, `${medication}?/log`, { medication: course, amount: '' });
	}
	return v;
}

// The records' module pages: the measurement, the two vaccinations and the course, each with its visit link or not.
async function expectRecords(page: Page, kid: Kid, kept: boolean) {
	await page.goto(`/kids/${kid.id}/growth`);
	const growth = page
		.getByRole('list', { name: 'Measurements' })
		.getByRole('link', { name: /^Edit the measurement/ });
	await expect(growth).toHaveCount(kept ? 1 : 0);
	const growthEdit = kept ? await growth.getAttribute('href') : null;
	await page.goto(`/kids/${kid.id}/vaccines`);
	const vaccines = page
		.getByRole('region', { name: 'Other recorded vaccinations' })
		.getByRole('listitem');
	await expect(vaccines).toHaveCount(kept ? 2 : 0);
	await page.goto(`/kids/${kid.id}/medication`);
	await expect(page.getByRole('link', { name: 'Edit Amoxicillin' })).toHaveCount(kept ? 1 : 0);
	if (!kept) return;
	// Kept, they no longer name the deleted visit.
	for (const link of [
		growthEdit!,
		(await page.getByRole('link', { name: 'Edit Amoxicillin' }).getAttribute('href'))!
	]) {
		await page.goto(link);
		await expect(page.getByRole('link', { name: 'Recorded at a visit', exact: true })).toHaveCount(
			0
		);
	}
}

test('a visit’s notes and records come before its buttons on a phone, beside them on a wide screen', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(-2), kind: 'sick' });
	await seedOutcome(page, kid, v, { notes: 'Ears are clear.', kg: '6.4' });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(visitUrl(kid, v.id));
	const boxes = () =>
		Promise.all(
			[
				page.getByRole('heading', { level: 1 }),
				page.getByRole('heading', { name: 'After the visit' }),
				page.getByRole('heading', { name: 'Recorded at this visit' }),
				editLink(page),
				confirmOf(page).locator('summary')
			].map(async (l) => (await l.boundingBox())!)
		);
	const phone = await boxes();
	expect(phone.map((b) => b.y)).toEqual(phone.map((b) => b.y).sort((a, b) => a - b));
	await expectAccessible(page);

	await page.setViewportSize({ width: 1280, height: 800 });
	// The notes move in the page as the window grows, so the boxes are read again until they stand still.
	await expect(async () => {
		const [title, notes, records, edit, remove] = await boxes();
		expect(edit.x).toBe(title.x);
		expect(remove.x).toBe(title.x);
		expect(notes.x).toBeGreaterThan(edit.x + edit.width);
		expect(records.x).toBe(notes.x);
		expect(Math.abs(notes.y - edit.y)).toBeLessThan(24);
	}).toPass();
});

test('the keyboard reaches a visit’s records before its buttons on a phone, after them on a wide screen', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(-2), kind: 'sick' });
	await seedOutcome(page, kid, v, { notes: 'Ears are clear.', kg: '6.4' });
	const record = page.getByRole('main').getByRole('link', { name: /^Growth/ });
	const removal = confirmOf(page).locator('summary');
	// The three in the order that Tab reaches them, from the heading on.
	const order = async () => {
		await page.goto(visitUrl(kid, v.id));
		await page.waitForLoadState('networkidle');
		await page.getByRole('heading', { level: 1 }).click();
		const seen: string[] = [];
		for (let i = 0; i < 8 && seen.length < 3; i++) {
			await page.keyboard.press('Tab');
			for (const [name, l] of [
				['Edit', editLink(page)],
				['record', record],
				['Delete', removal]
			] as const) {
				if (await l.evaluate((e) => e === document.activeElement)) seen.push(name);
			}
		}
		return seen;
	};
	await page.setViewportSize({ width: 390, height: 844 });
	expect(await order()).toEqual(['record', 'Edit', 'Delete']);
	await page.setViewportSize({ width: 1280, height: 800 });
	expect(await order()).toEqual(['Edit', 'Delete', 'record']);
	await expect(record).toHaveCount(1);
});

test('restoring a visit right after cancelling it shows one toast', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3) });
	await page.goto(visitUrl(kid, v.id));
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Cancel visit' }).click();
	await expect(toast(page, 'Visit cancelled')).toBeVisible();
	await page.getByRole('button', { name: 'Restore visit' }).click();
	await expect(toast(page, 'Visit restored')).toBeVisible();
	await expect(page.locator('[data-sonner-toast]')).toHaveCount(1);
});

test('Save and Cancel share the row of the visit sheets on a wide screen', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3) });
	await page.setViewportSize({ width: 1280, height: 800 });
	for (const [from, link, title] of [
		[listUrl(kid), addLink, 'Add a visit'],
		[visitUrl(kid, v.id), editLink, 'Edit visit']
	] as const) {
		const sheet = await openSheet(page, from, link, title);
		const button = async (name: string) =>
			(await sheet.getByRole('button', { name, exact: true }).last().boundingBox())!.width;
		expect(Math.abs((await button('Save')) - (await button('Cancel')))).toBeLessThan(2);
		expect(await button('Save')).toBeGreaterThan(180);
	}
});

test('delete a visit with its records: the confirm names them and they go with it', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedRecorded(page, kid);
	await page.goto(visitUrl(kid, v.id));
	await expect(page.getByRole('button', { name: 'Yes, delete this visit' })).toBeHidden();
	const confirm = await openConfirm(page);
	await expect(confirm.getByText('This visit recorded:')).toBeVisible();
	await expect(confirm.getByRole('listitem')).toHaveText([
		'1 growth measurement',
		'2 vaccines',
		'1 medication, with its 2 logged doses'
	]);
	await expect(linkedBox(confirm)).toBeChecked();
	await expect(confirm.getByText(STAY)).toBeHidden();
	await expectAccessible(page);

	await submit(page.getByRole('button', { name: 'Yes, delete this visit' }));
	await onList(page, kid);
	await expect(toast(page, 'Visit deleted')).toBeVisible();
	expect((await page.goto(visitUrl(kid, v.id)))?.status()).toBe(404);
	await expectRecords(page, kid, false);
});

test('delete a visit and keep its records: unticked, the confirm says where they stay', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedRecorded(page, kid);
	await page.goto(visitUrl(kid, v.id));
	const confirm = await openConfirm(page);
	await linkedBox(confirm).uncheck();
	await expect(confirm.getByText(STAY)).toBeVisible();
	await expectAccessible(page);
	await submit(page.getByRole('button', { name: 'Yes, delete this visit' }));
	await onList(page, kid);
	await expect(toast(page, 'Visit deleted')).toBeVisible();
	expect((await page.goto(visitUrl(kid, v.id)))?.status()).toBe(404);
	await expectRecords(page, kid, true);
});

test('a visit with nothing recorded says the delete takes only the visit; Cancel closes the confirm', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3) });
	await page.goto(visitUrl(kid, v.id));
	await expect(async () => {
		const confirm = await openConfirm(page);
		await confirm.getByRole('link', { name: 'Cancel', exact: true }).click();
		await expect(page.getByRole('button', { name: 'Yes, delete this visit' })).toBeHidden({
			timeout: 1000
		});
	}).toPass();
	await expect(page).toHaveURL(visitUrl(kid, v.id));
	const confirm = await openConfirm(page);
	await expect(confirm.getByText('This deletes the visit.')).toBeVisible();
	await expect(linkedBox(confirm)).toHaveCount(0);
	await expect(confirm.getByText('This visit recorded:')).toHaveCount(0);
	await expectAccessible(page);
	await submit(page.getByRole('button', { name: 'Yes, delete this visit' }));
	await onList(page, kid);
	await expect(toast(page, 'Visit deleted')).toBeVisible();
	await expect(page.getByText('No visits yet')).toBeVisible();
});

test('an upcoming visit downloads its calendar file, without details unless chosen', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(3), provider: 'Dr. Lee' });
	await page.goto(visitUrl(kid, v.id));
	const calendar = page.getByRole('radiogroup', { name: 'Add to calendar' });
	await expect(calendar.getByRole('radio', { name: 'Without details', exact: true })).toBeChecked();
	await expect(
		calendar.getByRole('radio', { name: 'Without details', exact: true })
	).toHaveAccessibleDescription('Shows only “Medical visit”');
	await expect(
		calendar.getByRole('radio', { name: 'With details', exact: true })
	).toHaveAccessibleDescription('Includes the child’s name, the doctor, the place and the reason');
	await expectAccessible(page);

	const day = v.starts_at.slice(0, 10);
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download .ics' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe(`visit-${day}.ics`);
	expect(await readFile(await file.path(), 'utf8')).toContain('SUMMARY:Medical visit');
	await expect(page).toHaveURL(visitUrl(kid, v.id));

	const generic = await page.request.get(calendarUrl(kid, v.id, 'generic'));
	expect(generic.status()).toBe(200);
	expect(generic.headers()['content-type']).toBe('text/calendar; charset=utf-8');
	expect(generic.headers()['content-disposition']).toBe(`attachment; filename="visit-${day}.ics"`);
	expect(generic.headers()['cache-control']).toBe('no-store');
	expect(generic.headers()['x-content-type-options']).toBe('nosniff');
	const full = await page.request.get(calendarUrl(kid, v.id, 'full'));
	expect(await full.text()).toContain(`SUMMARY:${kid.name}: Well-child visit with Dr. Lee`);
	expect(await (await page.request.get(calendarUrl(kid, v.id))).text()).toContain(
		'SUMMARY:Medical visit'
	);
});

test('the calendar is offered on upcoming and cancelled visits, not on past ones', async ({
	page
}) => {
	const kid = await mia(page);
	const past = await seedVisit(page, kid, { starts_at: days(-1) });
	const dropped = await seedVisit(page, kid, { starts_at: days(2) });
	await cancelVisit(page, kid, dropped.id);
	await page.goto(visitUrl(kid, past.id));
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Download .ics' })).toHaveCount(0);
	await page.goto(visitUrl(kid, dropped.id));
	await expect(page.getByRole('button', { name: 'Download .ics' })).toBeVisible();
	await expect(page.getByRole('radiogroup', { name: 'Add to calendar' })).toBeVisible();
});

test('the outcome page and the calendar file of a visit that is not this kid’s are the 404 page', async ({
	page
}) => {
	const kid = await mia(page);
	const mine = await seedVisit(page, kid, { starts_at: days(-1) });
	const theirs = await leo(page, cleo);
	const others = await seedVisit(page, theirs, { starts_at: days(1) });
	await asParent(page, dan);
	const unknown = await expectNotFoundPage(page, listUrl({ ...kid, id: 'k-unknown' }));
	for (const path of [`${visitUrl(kid, mine.id)}/outcome`, calendarUrl(kid, mine.id)]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}
	await asParent(page, ana);
	for (const path of [
		`${visitUrl(kid, others.id)}/outcome`,
		calendarUrl(kid, others.id),
		calendarUrl(kid, 'vis-000000009999', 'full')
	]) {
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	}
});

test.describe('delete and download without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('keep the records of a deleted visit', async ({ page }) => {
		const kid = await mia(page);
		const v = await seedRecorded(page, kid);
		await page.goto(visitUrl(kid, v.id));
		const confirm = await openConfirm(page);
		await linkedBox(confirm).uncheck();
		await expect(confirm.getByText(STAY)).toBeVisible();
		await submit(page.getByRole('button', { name: 'Yes, delete this visit' }));
		await onList(page, kid);
		expect((await page.goto(visitUrl(kid, v.id)))?.status()).toBe(404);
		await page.goto(`/kids/${kid.id}/growth`);
		await expect(
			page.getByRole('list', { name: 'Measurements' }).getByRole('listitem')
		).toHaveCount(1);
	});

	test('delete a visit with its records, and Cancel reloads the visit with the confirm closed', async ({
		page
	}) => {
		const kid = await mia(page);
		const v = await seedRecorded(page, kid);
		await page.goto(visitUrl(kid, v.id));
		const confirm = await openConfirm(page);
		await confirm.getByRole('link', { name: 'Cancel', exact: true }).click();
		await expect(page).toHaveURL(visitUrl(kid, v.id));
		await expect(page.getByRole('button', { name: 'Yes, delete this visit' })).toBeHidden();
		await openConfirm(page);
		await submit(page.getByRole('button', { name: 'Yes, delete this visit' }));
		await onList(page, kid);
		await page.goto(`/kids/${kid.id}/medication`);
		await expect(page.getByText('No courses yet')).toBeVisible();
	});

	test('download the calendar file with details', async ({ page }) => {
		const kid = await mia(page);
		const v = await seedVisit(page, kid, { starts_at: days(3) });
		await page.goto(visitUrl(kid, v.id));
		await page.getByRole('radio', { name: 'With details', exact: true }).check();
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download .ics' }).click();
		const file = await download;
		expect(file.suggestedFilename()).toBe(`visit-${v.starts_at.slice(0, 10)}.ics`);
		expect(await readFile(await file.path(), 'utf8')).toContain(
			`SUMMARY:${kid.name}: Well-child visit`
		);
	});
});
