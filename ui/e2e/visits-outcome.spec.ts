import { expect, test, type Locator, type Page } from '@playwright/test';
import { VACCINE_LOT_MAX_LEN } from '../src/lib/constants';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectFieldError,
	newKid,
	openSheet,
	parentSession,
	postRedirect,
	setModules,
	submit,
	type ParentSession
} from './hbt';

// After the visit: the outcome sheet and its page (legacy visits-outcome.spec.ts) against the real API. Visits are
// made through the add form; what the outcome saved is read back through the visit page and the module pages, and
// the exact body is ui/e2e/unit/server/outcome-form.spec.ts's.

type Kid = Awaited<ReturnType<typeof newKid>>;
type Visit = { id: string; starts_at: string };

const MS_PER_DAY = 24 * 60 * 60_000;
const days = (n: number) =>
	new Date(Math.floor(Date.now() / 60_000) * 60_000 + n * MS_PER_DAY)
		.toISOString()
		.replace(/\.\d{3}Z$/, 'Z');

let ana: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
});

async function mia(page: Page, vaccineSchema = '') {
	await asParent(page, ana);
	return newKid(page, { name: 'Mia', birthDate: '2026-07-08', vaccineSchema });
}

const visitUrl = (kid: Kid, id: string) => `/kids/${kid.id}/visits/${id}`;
const outcomeUrl = (kid: Kid, id: string) => `${visitUrl(kid, id)}/outcome`;

// A visit made through the add form; its id is the one link the list gained.
async function seedVisit(page: Page, kid: Kid, { starts_at = days(-2), kind = 'well_child' } = {}) {
	const list = `/kids/${kid.id}/visits`;
	const ids = async () =>
		new Set(
			[
				...(await (await page.request.get(list)).text()).matchAll(
					new RegExp(`href="/kids/${kid.id}/visits/([A-Za-z0-9-]+)"`, 'g')
				)
			]
				.map((m) => m[1])
				.filter((id) => id !== 'new')
		);
	const before = await ids();
	await postRedirect(page, `${list}/new?/save`, {
		starts_at: instantToLocalInput(starts_at, kid.timeZone),
		duration_min: '30',
		kind,
		provider: '',
		location: '',
		note: '',
		provider_npi: '',
		provider_npi_for: ''
	});
	const id = [...(await ids())].find((v) => !before.has(v))!;
	return { id, starts_at } as Visit;
}
const revisionOf = async (page: Page, kid: Kid, v: Visit) =>
	/name="revision"[^>]*value="(\d+)"|value="(\d+)"[^>]*name="revision"/
		.exec(await (await page.request.get(outcomeUrl(kid, v.id))).text())!
		.slice(1)
		.find(Boolean)!;

const field = (where: Page | Locator, label: string) => where.getByLabel(label, { exact: true });
const box = (where: Page | Locator, label: string) =>
	where.getByRole('checkbox', { name: label, exact: true });
const vaccine = (where: Page | Locator, n: number) =>
	where.getByRole('group', { name: `Vaccine ${n}`, exact: true });
const medication = (where: Page | Locator, n: number) =>
	where.getByRole('group', { name: `Medication ${n}`, exact: true });
const save = (where: Page | Locator) =>
	submit(where.getByRole('button', { name: 'Save', exact: true }));
const recordLink = (page: Page) => page.getByRole('link', { name: 'Record the visit' });
const toast = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });
const STALE = 'This visit was changed after you opened it. It’s shown now; your entries are kept.';
const recorded = (page: Page) => page.getByRole('main');

test('record growth, two vaccines and a course in the sheet; the module pages show them', async ({
	page
}) => {
	const kid = await mia(page, 'us');
	const v = await seedVisit(page, kid);
	const sheet = await openSheet(page, visitUrl(kid, v.id), recordLink, 'After the visit');
	await expect(page).toHaveURL(outcomeUrl(kid, v.id));
	await expect(field(sheet, 'Notes from the visit')).toHaveValue('');
	for (const label of ['Add a growth measurement', 'Add vaccines given', 'Add a medication']) {
		await expect(box(sheet, label)).not.toBeChecked();
	}
	await expectAccessible(page);

	await field(sheet, 'Notes from the visit').fill('Healthy. Next check at 6 months.');
	await box(sheet, 'Add a growth measurement').check();
	const day = v.starts_at.slice(0, 10);
	await expect(field(sheet, 'Date')).toHaveValue(day);
	await field(sheet, 'Weight, kilograms').fill('6.4');

	await box(sheet, 'Add vaccines given').check();
	await expect(vaccine(sheet, 2)).toHaveCount(0);
	await field(vaccine(sheet, 1), 'Diphtheria').check();
	await sheet.getByRole('button', { name: 'Add another vaccine' }).click();
	await expect(vaccine(sheet, 2)).toBeFocused();
	await expect(field(vaccine(sheet, 2), 'Date given')).toHaveValue(day);
	await field(vaccine(sheet, 2), 'Measles').check();
	await field(vaccine(sheet, 2), 'Lot number').fill('AB12');

	await box(sheet, 'Add a medication').check();
	await field(medication(sheet, 1), 'Name').fill('Amoxicillin');
	await field(medication(sheet, 1), 'Dose').fill('5 ml');
	await expectAccessible(page);

	await save(sheet);
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Visit recorded')).toBeVisible();
	await expect(page).toHaveURL(visitUrl(kid, v.id));

	const main = recorded(page);
	await expect(main.getByText('Healthy. Next check at 6 months.')).toBeVisible();
	await expect(main.getByRole('link', { name: /^Growth/ })).toHaveCount(1);
	await expect(main.getByRole('link', { name: /^Vaccines/ })).toHaveCount(2);
	await expect(main.getByRole('link', { name: /^Medication\s*Amoxicillin/ })).toHaveCount(1);
	await expect(page.getByRole('link', { name: 'Add more from the visit' })).toBeVisible();
	const growthHref = (await main.getByRole('link', { name: /^Growth/ }).getAttribute('href'))!;
	const vaccineHrefs = await main
		.getByRole('link', { name: /^Vaccines/ })
		.evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
	const courseHref = (await main
		.getByRole('link', { name: /^Medication\s*Amoxicillin/ })
		.getAttribute('href'))!;

	// What was saved, read back: the measurement on the visit's day, the vaccines with their lot, the course from the
	// visit's start (outcome-form.spec.ts has the body).
	await page.goto(growthHref);
	await expect(field(page, 'Weight, kilograms')).toHaveValue('6.4');
	await page.goto(vaccineHrefs[1]);
	await expect(field(page, 'Date given')).toHaveValue(day);
	await expect(field(page, 'Measles')).toBeChecked();
	await expect(field(page, 'Lot number')).toHaveValue('AB12');
	await page.goto(courseHref);
	await expect(field(page, 'Name')).toHaveValue('Amoxicillin');
	await expect(field(page, 'Start')).toHaveValue(instantToLocalInput(v.starts_at, kid.timeZone));

	await page.goto(`/kids/${kid.id}/growth`);
	await expect(page.locator(`a[href="${growthHref}"]`)).toHaveCount(1);
	await page.goto(`/kids/${kid.id}/vaccines`);
	// Each line the vaccination filled links to it, some inside a folded visit.
	for (const href of vaccineHrefs) {
		await expect(page.locator(`a[href="${href}"]`).first()).toBeAttached();
	}
	await page.goto(`/kids/${kid.id}/medication`);
	await expect(page.locator(`a[href="${courseHref}"]`)).toHaveCount(1);
});

test('a visit with notes or a record cannot be cancelled, so it does not offer to', async ({
	page
}) => {
	const kid = await mia(page);
	for (const outcome of [
		{ outcome_notes: 'Healthy.' },
		{ outcome_notes: '', add_growth: 'on', 'growth.weight_kg': '6.4' }
	]) {
		const v = await seedVisit(page, kid);
		await page.goto(visitUrl(kid, v.id));
		await expect(page.getByRole('button', { name: 'Cancel visit' })).toBeVisible();
		await postRedirect(page, `${outcomeUrl(kid, v.id)}?/save`, {
			revision: await revisionOf(page, kid, v),
			'growth.measured_on': v.starts_at.slice(0, 10),
			'growth.weight_unit': 'kg',
			'growth.length_unit': 'cm',
			'growth.head_unit': 'cm',
			...outcome
		});
		await page.goto(visitUrl(kid, v.id));
		await expect(page.getByRole('link', { name: 'Edit visit' })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Cancel visit' })).toHaveCount(0);
		await expect(page.getByText('Delete visit', { exact: true })).toBeVisible();
	}
});

test('the growth, vaccination and course a visit recorded say so on their edit pages, linked to it', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid);
	const day = v.starts_at.slice(0, 10);
	await postRedirect(page, `${outcomeUrl(kid, v.id)}?/save`, {
		revision: await revisionOf(page, kid, v),
		outcome_notes: '',
		add_growth: 'on',
		'growth.measured_on': day,
		'growth.weight_unit': 'kg',
		'growth.weight_kg': '6.4',
		'growth.length_unit': 'cm',
		'growth.head_unit': 'cm',
		add_vaccinations: 'on',
		'vaccinations.0.given_on': day,
		'vaccinations.0.antigens': 'measles',
		add_medications: 'on',
		'medications.0.name': 'Amoxicillin',
		'medications.0.dose': '5 ml',
		'medications.0.kind': 'none',
		'medications.0.active': 'on'
	});
	// A measurement not from the visit.
	await postRedirect(page, `/kids/${kid.id}/growth/new?/save`, {
		measured_on: day,
		weight_unit: 'kg',
		weight_kg: '6.5',
		length_unit: 'cm',
		head_unit: 'cm',
		note: ''
	});
	await page.goto(visitUrl(kid, v.id));
	const main = recorded(page);
	const paths = await Promise.all(
		[/^Growth/, /^Vaccines/, /^Medication\s*Amoxicillin/].map(
			async (name) => (await main.getByRole('link', { name }).getAttribute('href'))!
		)
	);
	const recordedAt = (where: Page | Locator) =>
		where.getByRole('link', { name: 'Recorded at a visit', exact: true });

	for (const path of paths) {
		await page.goto(path);
		await expect(recordedAt(page)).toHaveAttribute('href', visitUrl(kid, v.id));
		await expectAccessible(page);
	}
	await page.goto(`/kids/${kid.id}/growth`);
	const other = (await page
		.locator(
			`main a[href^="/kids/${kid.id}/growth/"]:not([href="${paths[0]}"]):not([href$="/new"])`
		)
		.getAttribute('href'))!;
	await page.goto(other);
	await expect(page.getByRole('heading', { level: 1, name: 'Edit measurement' })).toBeVisible();
	await expect(recordedAt(page)).toHaveCount(0);

	const growthRow = (p: Page) => p.locator(`a[href="${paths[0]}"]`).first();
	const sheet = await openSheet(page, `/kids/${kid.id}/growth`, growthRow, 'Edit measurement');
	await recordedAt(sheet).click();
	await expect(page).toHaveURL(visitUrl(kid, v.id));
	await expect(sheet).toBeHidden();
	await expect(page.getByRole('heading', { level: 1, name: 'Well-child visit' })).toBeVisible();
});

test('a refused lot in vaccine 2 is named in its block, and nothing is saved', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid);
	const sheet = await openSheet(page, visitUrl(kid, v.id), recordLink, 'After the visit');
	await box(sheet, 'Add vaccines given').check();
	await field(vaccine(sheet, 1), 'Measles').check();
	await sheet.getByRole('button', { name: 'Add another vaccine' }).click();
	await field(vaccine(sheet, 2), 'Measles').check();
	await field(vaccine(sheet, 2), 'Lot number').fill('x'.repeat(VACCINE_LOT_MAX_LEN + 1));
	await save(sheet);
	await expect(sheet).toBeVisible();
	await expect(sheet.getByText('Check the fields with a message.')).toBeVisible();
	await expectFieldError(
		field(vaccine(sheet, 2), 'Lot number'),
		`Vaccine 2: Enter a lot number of up to ${VACCINE_LOT_MAX_LEN} characters`
	);
	await expect(field(vaccine(sheet, 1), 'Lot number')).not.toHaveAttribute('aria-invalid');
	await expect(field(vaccine(sheet, 2), 'Measles')).toBeChecked();
	await expectAccessible(page);
	// Nothing was recorded.
	const other = await page.context().newPage();
	await other.goto(visitUrl(kid, v.id));
	await expect(other.getByRole('link', { name: 'Record the visit' })).toBeVisible();
	await expect(other.getByRole('heading', { name: 'Recorded at this visit' })).toHaveCount(0);
	await other.close();
});

test('a vaccine that is already recorded for the date is refused at its block, and nothing is saved', async ({
	page
}) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid);
	const day = v.starts_at.slice(0, 10);
	await postRedirect(page, `/kids/${kid.id}/vaccines/new?/save`, {
		given_on: day,
		antigens: 'measles',
		lot: '',
		product: '',
		note: ''
	});
	const sheet = await openSheet(page, visitUrl(kid, v.id), recordLink, 'After the visit');
	await field(sheet, 'Notes from the visit').fill('Healthy.');
	await box(sheet, 'Add a growth measurement').check();
	await field(sheet, 'Weight, kilograms').fill('6.4');
	await box(sheet, 'Add vaccines given').check();
	await field(vaccine(sheet, 1), 'Diphtheria').check();
	await sheet.getByRole('button', { name: 'Add another vaccine' }).click();
	await field(vaccine(sheet, 2), 'Measles').check();
	await field(vaccine(sheet, 2), 'Lot number').fill('AB12');
	await save(sheet);
	await expect(sheet.getByText('Check the fields with a message.')).toBeVisible();
	await expectFieldError(
		field(vaccine(sheet, 2), 'Measles'),
		'Vaccine 2: This vaccine is already recorded for this date, so this wasn’t saved.'
	);
	await expect(field(vaccine(sheet, 1), 'Diphtheria')).toBeChecked();
	await expect(field(vaccine(sheet, 1), 'Diphtheria')).not.toHaveAttribute('aria-invalid');
	await expect(field(vaccine(sheet, 2), 'Measles')).toBeChecked();
	await expect(field(vaccine(sheet, 2), 'Lot number')).toHaveValue('AB12');
	await expect(field(sheet, 'Notes from the visit')).toHaveValue('Healthy.');
	await expect(field(sheet, 'Weight, kilograms')).toHaveValue('6.4');
	await expectAccessible(page);

	// Nothing was recorded; without that vaccine the same form is saved.
	const other = await page.context().newPage();
	await other.goto(visitUrl(kid, v.id));
	await expect(other.getByRole('heading', { name: 'Recorded at this visit' })).toHaveCount(0);
	await other.close();
	await field(vaccine(sheet, 2), 'Measles').uncheck();
	await field(vaccine(sheet, 2), 'Mumps').check();
	await save(sheet);
	await expect(sheet).toBeHidden();
	await expect(recorded(page).getByRole('link', { name: /^Vaccines/ })).toHaveCount(2);
});

test('the add buttons stop at the caps', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid);
	const sheet = await openSheet(page, visitUrl(kid, v.id), recordLink, 'After the visit');
	await box(sheet, 'Add a medication').check();
	const more = sheet.getByRole('button', { name: 'Add another medication' });
	for (let n = 2; n <= 5; n++) {
		await more.click();
		await expect(medication(sheet, n)).toBeFocused();
	}
	await expect(more).toHaveCount(0);
});

test('a section whose module is off is not offered', async ({ page }) => {
	const kid = await mia(page);
	await setModules(page, kid.id, { Medication: false });
	const v = await seedVisit(page, kid);
	await page.goto(outcomeUrl(kid, v.id));
	await expect(box(page, 'Add a growth measurement')).toBeVisible();
	await expect(box(page, 'Add vaccines given')).toBeVisible();
	await expect(box(page, 'Add a medication')).toHaveCount(0);
	await expect(medication(page, 1)).toHaveCount(0);
});

test('an upcoming visit cannot be recorded yet', async ({ page }) => {
	const kid = await mia(page);
	const v = await seedVisit(page, kid, { starts_at: days(2) });
	await page.goto(outcomeUrl(kid, v.id));
	await expect(page.getByRole('heading', { level: 1, name: 'After the visit' })).toBeVisible();
	await expect(page.getByRole('alert')).toHaveText('This visit hasn’t happened yet.');
	await expect(page.getByRole('button', { name: 'Save' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Cancel', exact: true })).toBeVisible();
	await expectAccessible(page);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the page offers one vaccine and one medication block; saving again adds more', async ({
		page
	}) => {
		const kid = await mia(page);
		const v = await seedVisit(page, kid, { kind: 'sick' });
		await page.goto(visitUrl(kid, v.id));
		await recordLink(page).click();
		await expect(page).toHaveURL(outcomeUrl(kid, v.id));
		await expect(page.getByRole('heading', { level: 1, name: 'After the visit' })).toBeVisible();
		await box(page, 'Add vaccines given').check();
		await box(page, 'Add a medication').check();
		await expect(vaccine(page, 1)).toHaveCount(1);
		await expect(vaccine(page, 2)).toHaveCount(0);
		await expect(medication(page, 1)).toHaveCount(1);
		await expect(page.getByRole('button', { name: /^Add another/ })).toHaveCount(0);

		await field(vaccine(page, 1), 'Measles').check();
		await field(medication(page, 1), 'Name').fill('Amoxicillin');
		await field(medication(page, 1), 'Dose').fill('5 ml');
		await save(page);
		await expect(page).toHaveURL(`${visitUrl(kid, v.id)}?saved=Visit+recorded`);
		await expect(
			page.getByRole('heading', { level: 2, name: 'Recorded at this visit' })
		).toBeVisible();

		await page.getByRole('link', { name: 'Add more from the visit' }).click();
		await expect(page).toHaveURL(outcomeUrl(kid, v.id));
		await box(page, 'Add vaccines given').check();
		await field(vaccine(page, 1), 'Diphtheria').check();
		await save(page);
		await expect(page).toHaveURL(`${visitUrl(kid, v.id)}?saved=Visit+recorded`);
		const main = recorded(page);
		await expect(main.getByRole('link', { name: /^Vaccines/ })).toHaveCount(2);
		await expect(main.getByRole('link', { name: /^Medication/ })).toHaveCount(1);
		const vaccines = await main
			.getByRole('link', { name: /^Vaccines/ })
			.evaluateAll((as) => as.map((a) => a.getAttribute('href')!));
		const given: string[] = [];
		for (const href of vaccines) {
			await page.goto(href);
			for (const antigen of ['Measles', 'Diphtheria']) {
				if (await field(page, antigen).isChecked()) given.push(antigen);
			}
		}
		expect(given.sort()).toEqual(['Diphtheria', 'Measles']);
	});

	test('a second submit of the same form is stale, writes nothing and keeps what was typed', async ({
		page,
		context
	}) => {
		const kid = await mia(page);
		const v = await seedVisit(page, kid);
		const revision = Number(await revisionOf(page, kid, v));
		const other = await context.newPage();
		for (const p of [page, other]) {
			await p.goto(outcomeUrl(kid, v.id));
			await field(p, 'Notes from the visit').fill('Healthy.');
			await box(p, 'Add a growth measurement').check();
			await field(p, 'Weight, kilograms').fill('6.4');
		}
		await save(page);
		await expect(page).toHaveURL(`${visitUrl(kid, v.id)}?saved=Visit+recorded`);

		await save(other);
		await expect(other).toHaveURL(`${outcomeUrl(kid, v.id)}?/save`);
		await expect(other.getByRole('alert')).toHaveText(STALE);
		await expect(field(other, 'Notes from the visit')).toHaveValue('Healthy.');
		await expect(box(other, 'Add a growth measurement')).toBeChecked();
		await expect(field(other, 'Weight, kilograms')).toHaveValue('6.4');
		await expect(other.locator('input[name="revision"]')).toHaveValue(String(revision + 1));
		await page.goto(visitUrl(kid, v.id));
		await expect(recorded(page).getByRole('link', { name: /^Growth/ })).toHaveCount(1);
	});
});
