import { expect, test, type Page } from '@playwright/test';
import { formatAge, todayIn } from '../src/lib/format';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectFieldError,
	expectNotFoundPage,
	newKid,
	openSheet,
	parentSession,
	postForm,
	postRedirect,
	setModules,
	share,
	untilHydrated,
	type ParentSession
} from './hbt';

// The growth add and edit pages, the growth source and the corrected age (legacy growth-forms.spec.ts; its first
// test is ui/e2e/records.spec.ts's) against the real API. Measurements are made through the add form; what a save
// sent is read back through the pages, and the exact bodies are ui/e2e/unit/server/growth-form.spec.ts's.

type Kid = Awaited<ReturnType<typeof newKid>>;

const MS_PER_DAY = 86_400_000;
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10);
const TODAY = todayIn('UTC');
// Ivy is 13 months old, as the stub's was.
const IVY_BIRTH = (() => {
	const d = new Date(`${TODAY}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() - 13);
	return d.toISOString().slice(0, 10);
})();
const CDC = 'CDC 2000 Growth Charts';

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

async function ivy(page: Page) {
	await asParent(page, ana);
	return newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
}
/** Cleo's child in Madrid, born early and past 2, with Ana its caregiver; page is left signed in as who. */
async function leo(page: Page, who: ParentSession) {
	await asParent(page, cleo);
	const kid = await newKid(page, {
		name: 'Leo',
		birthDate: '2024-08-20',
		timeZone: 'Europe/Madrid',
		sex: 'male',
		gestation: { weeks: 35, days: 0 }
	});
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, who);
	return kid;
}

const newUrl = (kid: Kid) => `/kids/${kid.id}/growth/new`;
const entryUrl = (kid: Kid, id: string) => `/kids/${kid.id}/growth/${id}`;
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click();
const rows = (page: Page) => page.getByRole('list', { name: 'Measurements' }).getByRole('listitem');
// By its accessible name: a label names the unit that is chosen, and only that one is shown.
const box = (page: Page, name: string | RegExp) => page.getByRole('textbox', { name, exact: true });
const quickLog = (page: Page) => page.getByRole('region', { name: 'Quick log' });

const entries = async (page: Page, kid: Kid) =>
	new Set(
		[
			...(await (await page.request.get(`/kids/${kid.id}/growth`)).text()).matchAll(
				new RegExp(`href="(?:/|(?:\\.\\./)+)kids/${kid.id}/growth/([A-Za-z0-9-]+)"`, 'g')
			)
		]
			.map((m) => m[1])
			.filter((id) => id !== 'new')
	);
type Measure = { kg?: string; cm?: string; headCm?: string; note?: string; on?: string };
// A measurement made through the add form; its id is the one entry the growth page gained.
async function seed(page: Page, kid: Kid, m: Measure) {
	const before = await entries(page, kid);
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		measured_on: m.on ?? TODAY,
		weight_unit: 'kg',
		weight_kg: m.kg ?? '',
		length_unit: 'cm',
		length: m.cm ?? '',
		head_unit: 'cm',
		head: m.headCm ?? '',
		note: m.note ?? ''
	});
	const made = [...(await entries(page, kid))].filter((id) => !before.has(id));
	expect(made).toHaveLength(1);
	return { id: made[0] };
}

// The save lands on the growth page that exists, on the chart of the first measure entered.
async function onGrowth(page: Page, kid: Kid, measure: string) {
	await page.waitForURL(
		(u) => u.pathname === `/kids/${kid.id}/growth` && u.search === `?measure=${measure}`
	);
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
}

test('each measure has one label, which follows its unit, and the legend says one is enough', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	const group = page.getByRole('group', { name: 'Measurements · fill at least one' });
	await expect(group.getByRole('textbox')).toHaveCount(3);
	for (const name of [
		'Weight, kilograms',
		'Length or height, centimeters',
		'Head circumference, centimeters'
	]) {
		await expect(box(page, name)).toBeVisible();
	}
	await expect(group.getByText('Weight', { exact: true })).toHaveCount(0);
	await field(page, 'Weight unit').selectOption('lb');
	await field(page, 'Length unit').selectOption('in');
	await expect(box(page, 'Weight, pounds')).toBeVisible();
	await expect(box(page, 'Ounces')).toBeVisible();
	await expect(box(page, 'Length or height, inches')).toBeVisible();
	await expect(box(page, 'Head circumference, centimeters')).toBeVisible();
	await expectAccessible(page);
});

test('a head alone lands on the head chart, and the units start metric', async ({ page }) => {
	// The rest of legacy "create with kilograms and centimetres …", whose first half is records.spec.ts's.
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await expect(field(page, 'Date')).toHaveValue(TODAY);
	await expect(field(page, 'Length unit')).toHaveValue('cm');
	await expect(field(page, 'Head circumference unit')).toHaveValue('cm');
	await expect(box(page, 'Weight, pounds')).toBeHidden();
	await untilHydrated(field(page, 'Note'));
	await box(page, /^Head circumference, /).fill('45');
	await save(page);
	await onGrowth(page, kid, 'head');
	await expect(rows(page).first()).toContainText('Head circumference 45 cm');
});

test('a decimal comma is read as the decimal point', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Note'));
	await box(page, 'Weight, kilograms').fill('9,25');
	await box(page, /^Length or height, /).fill('75,5');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).toContainText('Weight 9.25 kg');
	await expect(rows(page).first()).toContainText('Length 75.5 cm');
});

test('an imperial parent enters pounds and ounces and sees them back on the edit page', async ({
	page,
	browser
}) => {
	// A parent of their own: the units are the account's.
	await asParent(page, await parentSession(browser, 'Imp'));
	const r = await postForm(page, '/account/profile?/profile', {
		display_name: 'Imp',
		weight: 'lb',
		length: 'in',
		volume: 'ml',
		temp: 'c'
	});
	expect(r.status()).toBe(200);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await page.goto(newUrl(kid));
	await expect(field(page, 'Weight unit')).toHaveValue('lb');
	await expect(field(page, 'Length unit')).toHaveValue('in');
	await expect(field(page, 'Head circumference unit')).toHaveValue('in');
	await expect(box(page, 'Weight, kilograms')).toBeHidden();
	await untilHydrated(field(page, 'Note'));
	await box(page, 'Weight, pounds').fill('8');
	await box(page, 'Ounces').fill('3.5');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).toContainText('Weight 8 lb 3.5 oz');
	const [id] = await entries(page, kid);

	await page.goto(entryUrl(kid, id));
	await expect(page.getByRole('heading', { name: 'Edit measurement', level: 1 })).toBeVisible();
	await expect(field(page, 'Weight unit')).toHaveValue('lb');
	await expect(box(page, 'Weight, pounds')).toHaveValue('8');
	await expect(box(page, 'Ounces')).toHaveValue('3.5');
	await expect(box(page, 'Weight, kilograms')).toBeHidden();
	await expectAccessible(page);
});

test('editing only the note keeps the measures; clearing the head clears it', async ({ page }) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, {
		on: addDays(TODAY, -3),
		kg: '9.2',
		cm: '74.5',
		headCm: '45.2',
		note: 'seeded'
	});
	await page.goto(entryUrl(kid, row.id));
	await untilHydrated(field(page, 'Note'));
	await expect(field(page, 'Date')).toHaveValue(addDays(TODAY, -3));
	await expect(box(page, 'Weight, kilograms')).toHaveValue('9.2');
	await expect(box(page, /^Length or height, /)).toHaveValue('74.5');
	await expect(box(page, /^Head circumference, /)).toHaveValue('45.2');
	await expect(field(page, 'Note')).toHaveValue('seeded');
	await expect(page.locator('input[type="hidden"][name$="_original"]')).toHaveCount(9);
	await field(page, 'Note').fill('only the note');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).toContainText('only the note');
	await expect(rows(page).first()).toContainText('Head circumference 45.2 cm');

	await page.goto(entryUrl(kid, row.id));
	await untilHydrated(box(page, /^Head circumference, /));
	await box(page, /^Head circumference, /).fill('');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).not.toContainText('Head circumference');
	await expect(rows(page).first()).toContainText('Weight 9.2 kg');
	await expect(rows(page).first()).toContainText('only the note');
});

test('flipping a unit saves the value in the new unit; a blank text after a flip clears', async ({
	page
}) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, { kg: '9.2', cm: '49.5', headCm: '45.2' });
	await page.goto(entryUrl(kid, row.id));
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Weight unit').selectOption('lb');
	await expect(box(page, 'Weight, pounds')).toBeVisible();
	await expect(box(page, 'Weight, pounds')).not.toHaveValue('');
	const pounds = await box(page, 'Weight, pounds').inputValue();
	const ounces = await box(page, 'Ounces').inputValue();
	await field(page, 'Length unit').selectOption('in');
	const inches = await box(page, /^Length or height, /).inputValue();
	await save(page);
	await onGrowth(page, kid, 'weight');

	// Stored in the new units: the edit page reads them back as converted.
	await page.goto(entryUrl(kid, row.id));
	await expect(field(page, 'Weight unit')).toHaveValue('lb');
	await expect(box(page, 'Weight, pounds')).toHaveValue(pounds);
	await expect(box(page, 'Ounces')).toHaveValue(ounces);
	await expect(field(page, 'Length unit')).toHaveValue('in');
	await expect(box(page, /^Length or height, /)).toHaveValue(inches);
	await untilHydrated(box(page, /^Head circumference, /));
	await field(page, 'Head circumference unit').selectOption('in');
	await box(page, /^Head circumference, /).fill('');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).not.toContainText('Head circumference');
});

test('a future date, a date before birth and an empty form show field messages, values kept', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Date').fill(addDays(TODAY, 1));
	await box(page, 'Weight, kilograms').fill('9');
	await field(page, 'Note').fill('kept');
	await save(page);
	const dateMessage = 'Enter a date that is not in the future and not before the birth date';
	await expectFieldError(field(page, 'Date'), dateMessage);
	await expect(box(page, 'Weight, kilograms')).toHaveValue('9');
	await expect(field(page, 'Note')).toHaveValue('kept');
	await expectAccessible(page);

	await field(page, 'Date').fill(addDays(IVY_BIRTH, -1));
	await save(page);
	await expectFieldError(field(page, 'Date'), dateMessage);
	await expect(field(page, 'Date')).toHaveValue(addDays(IVY_BIRTH, -1));
	await expect(box(page, 'Weight, kilograms')).toHaveValue('9');

	await page.goto(newUrl(kid));
	await untilHydrated(field(page, 'Note'));
	await save(page);
	const atLeastOne = 'Enter at least one of weight, length or head circumference';
	await expectFieldError(box(page, 'Weight, kilograms'), atLeastOne);
	await expectFieldError(box(page, /^Length or height, /), atLeastOne);
	await expectFieldError(box(page, /^Head circumference, /), atLeastOne);
	await expect(field(page, 'Date')).toHaveValue(TODAY);
	await expectAccessible(page);

	await box(page, 'Weight, kilograms').fill('9.1234');
	await save(page);
	await expectFieldError(box(page, 'Weight, kilograms'), 'Enter a weight');
	await expect(box(page, 'Weight, kilograms')).toHaveValue('9.1234');
	expect(await entries(page, kid)).toEqual(new Set());
});

test('a refused sheet leaves no message on the page behind it', async ({ page }) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	for (const [path, link, message] of [
		['growth', 'Add measurement', 'Enter'],
		['milestones', 'Add a milestone', 'Enter a milestone of up to 200 characters']
	]) {
		const sheet = await openSheet(
			page,
			`/kids/${kid.id}/${path}`,
			(p) => p.getByRole('link', { name: link }).first(),
			/^Add a/
		);
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(sheet.getByRole('alert').filter({ hasText: message }).first()).toBeVisible();
		await expect(page.locator('main [role="alert"]')).toHaveCount(0);
		await sheet.getByRole('button', { name: 'Cancel' }).click();
		await expect(sheet).toHaveCount(0);
		await expect(page.locator('main [role="alert"]')).toHaveCount(0);
	}
});

test('delete asks first, then the row is gone', async ({ page }) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, { cm: '76' });
	await page.goto(entryUrl(kid, row.id));
	const confirm = page.getByRole('button', { name: 'Yes, delete this measurement' });
	await expect(confirm).toBeHidden();
	await expect(async () => {
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this measurement', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
	await expectAccessible(page);
	await confirm.click();
	await onGrowth(page, kid, 'length');
	await expect(page.getByText('No measurements yet')).toBeVisible();
});

test('a caregiver can add and edit', async ({ page }) => {
	const kid = await leo(page, ana);
	const leoToday = todayIn(kid.timeZone);
	await page.goto(newUrl(kid));
	await expect(field(page, 'Date')).toHaveValue(leoToday);
	await untilHydrated(field(page, 'Note'));
	await box(page, 'Weight, kilograms').fill('13.4');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).toContainText('Weight 13.4 kg');
	const [id] = await entries(page, kid);

	await page.goto(entryUrl(kid, id));
	await untilHydrated(field(page, 'Note'));
	await field(page, 'Note').fill('by the caregiver');
	await save(page);
	await onGrowth(page, kid, 'weight');
	await expect(rows(page).first()).toContainText('by the caregiver');
	await expect(rows(page).first()).toContainText('Weight 13.4 kg');

	await page.goto(entryUrl(kid, id));
	const confirm = page.getByRole('button', { name: 'Yes, delete this measurement' });
	await expect(async () => {
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this measurement', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
	await confirm.click();
	await onGrowth(page, kid, 'weight');
	expect(await entries(page, kid)).toEqual(new Set());
});

test('no grant, an unknown entry and another kid’s entry are the same 404 page', async ({
	page
}) => {
	const kid = await ivy(page);
	const row = await seed(page, kid, { kg: '9' });
	const mia = await newKid(page, { name: 'Mia', birthDate: '2026-07-08' });
	const unknown = await expectNotFoundPage(page, entryUrl(kid, 'g-unknown'));
	const otherKid = await expectNotFoundPage(page, entryUrl(mia, row.id));
	expect(otherKid).toBe(unknown);
	expect(await expectNotFoundPage(page, newUrl({ ...kid, id: 'k-nobody' }))).toBe(unknown);

	await asParent(page, dan);
	const noGrantNew = await expectNotFoundPage(page, newUrl(kid));
	expect(await expectNotFoundPage(page, entryUrl(kid, row.id))).toBe(noGrantNew);
	expect(await expectNotFoundPage(page, entryUrl(kid, 'g-unknown'))).toBe(noGrantNew);
});

test('a measurement gone under an open edit form or an open delete confirm is the 404 page', async ({
	page
}) => {
	const kid = await ivy(page);
	const first = await seed(page, kid, { kg: '9' });
	const second = await seed(page, kid, { kg: '9.1', on: addDays(TODAY, -1) });
	await page.goto(entryUrl(kid, first.id));
	await untilHydrated(field(page, 'Note'));
	// Deleted on another phone.
	await postRedirect(page, `${entryUrl(kid, first.id)}?/delete`, {});
	await field(page, 'Note').fill('too late');
	await save(page);
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();

	await page.goto(entryUrl(kid, second.id));
	const confirm = page.getByRole('button', { name: 'Yes, delete this measurement' });
	await expect(async () => {
		if (!(await confirm.isVisible())) {
			await page.getByText('Delete this measurement', { exact: true }).click();
		}
		await expect(confirm).toBeVisible({ timeout: 1000 });
	}).toPass();
	await postRedirect(page, `${entryUrl(kid, second.id)}?/delete`, {});
	await confirm.click();
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});

test('kid settings offer who and cdc; saving cdc changes the growth page’s source and curves', async ({
	page
}) => {
	const kid = await ivy(page);
	// The chart appears with the first measurement.
	await seed(page, kid, { kg: '9.2' });
	await page.goto(`/kids/${kid.id}/settings`);
	await untilHydrated(field(page, 'Name'));
	const select = field(page, 'Growth chart source');
	await expect(select).toHaveValue('who');
	await expect(select.locator('option')).toHaveCount(2);
	expect(
		await select.locator('option').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value))
	).toEqual(['who', 'cdc']);
	await expect(select).toHaveAccessibleDescription(/Months covered: weight 0–240/);
	await expectAccessible(page);
	await select.selectOption('cdc');
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Saved');
	// The rest of the child is kept (the full set the form sends is kid-form.spec.ts's).
	await page.reload();
	await expect(field(page, 'Growth chart source')).toHaveValue('cdc');
	await expect(field(page, 'Name')).toHaveValue('Ivy');
	await expect(page.getByLabel('Birth date')).toHaveValue(IVY_BIRTH);
	await expect(page.getByLabel('Time zone')).toHaveValue('UTC');

	await page.goto(`/kids/${kid.id}/growth`);
	await expect(page.getByTestId('growth-source')).toContainText(CDC);
	await expect(page.locator('svg[role="img"] [data-line]')).toHaveCount(9);
});

test('a new child defaults to who', async ({ page }) => {
	await asParent(page, ana);
	await page.goto('/kids/new');
	await expect(field(page, 'Growth chart source')).toHaveValue('who');
	await page.getByLabel('Name', { exact: true }).fill('Noa');
	await page.getByLabel('Birth date').fill(addDays(TODAY, -30));
	await page.getByRole('radio', { name: 'Female', exact: true }).check();
	await page.getByRole('button', { name: 'Add child' }).click();
	await expect(page.getByRole('heading', { name: 'Noa', level: 1 })).toBeVisible();
	const id = new URL(page.url()).pathname.split('/')[2];
	await page.goto(`/kids/${id}/settings`);
	await expect(field(page, 'Growth chart source')).toHaveValue('who');
});

test('a corrected kid shows the corrected age beside the age on the home and the growth page', async ({
	page
}) => {
	await asParent(page, ana);
	const born = addDays(TODAY, -120);
	const kid = await newKid(page, {
		name: 'Noa',
		birthDate: born,
		gestation: { weeks: 30, days: 0 }
	});
	const corrected = `Corrected age ${formatAge(addDays(born, 70), TODAY)} · born 30w 0d`;
	const selector = page.getByRole('link', { name: /Switch child$/ });
	// The header's child selector puts the corrected age on its own line, with the weeks at birth.
	for (const path of [`/kids/${kid.id}`, `/kids/${kid.id}/growth`]) {
		await page.goto(path);
		await expect(selector).toContainText(formatAge(born, TODAY));
		await expect(selector).toContainText(corrected);
	}
	await expectAccessible(page);

	// Leo was born early but is past his second birthday: only his age shows.
	const theirs = await leo(page, ana);
	await page.goto(`/kids/${theirs.id}`);
	await expect(selector).toContainText(formatAge(theirs.birthDate, todayIn(theirs.timeZone)));
	await expect(selector).not.toContainText(/Corrected age/);
});

test('a preterm kid before the due date says before expected term, never a zero corrected age', async ({
	page
}) => {
	await asParent(page, ana);
	const born = addDays(TODAY, -20);
	const kid = await newKid(page, {
		name: 'Noa',
		birthDate: born,
		gestation: { weeks: 30, days: 0 }
	});
	const selector = page.getByRole('link', { name: /Switch child$/ });
	await page.goto(`/kids/${kid.id}`);
	await expect(selector).toContainText(formatAge(born, TODAY));
	await expect(selector).toContainText('Before expected term · born 30w 0d');
	await expect(page.getByText(/corrected 0 days/i)).toHaveCount(0);
	await page.goto(`/kids/${kid.id}/growth`);
	await expect(selector).toContainText('Before expected term · born 30w 0d');
	await expect(page.getByText(/corrected 0 days/i)).toHaveCount(0);
	await expectAccessible(page);
});

test('the Growth tile follows Sickness and Medication in the 24+ band and is gone with the module off', async ({
	page
}) => {
	const kid = await leo(page, cleo);
	await page.goto(`/kids/${kid.id}`);
	await expect(quickLog(page).getByRole('listitem')).toHaveText([
		/^\s*Sickness/,
		/^\s*Medication/,
		/^\s*Growth/,
		/^\s*Vaccination/,
		/^\s*Medical visits/
	]);
	await expect(quickLog(page).getByRole('link', { name: 'Growth', exact: true })).toHaveAttribute(
		'href',
		newUrl(kid)
	);
	await expectAccessible(page);

	await setModules(page, kid.id, { Growth: false });
	await page.goto(`/kids/${kid.id}`);
	await expect(page.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
	await expect(quickLog(page).getByRole('listitem')).toHaveText([
		/^\s*Sickness/,
		/^\s*Medication/,
		/^\s*Vaccination/,
		/^\s*Medical visits/
	]);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('create works as a plain form post, the unit fields following the select', async ({
		page
	}) => {
		const kid = await ivy(page);
		await page.goto(newUrl(kid));
		await expect(box(page, 'Weight, pounds')).toBeHidden();
		await box(page, 'Weight, kilograms').fill('9,5');
		await box(page, /^Length or height, /).fill('76');
		await save(page);
		await onGrowth(page, kid, 'weight');
		await expect(rows(page).first()).toContainText('Weight 9.5 kg');
		await expect(rows(page).first()).toContainText('Length 76 cm');

		await page.goto(newUrl(kid));
		await field(page, 'Weight unit').selectOption('lb');
		await expect(box(page, 'Weight, pounds')).toBeVisible();
		await expect(box(page, 'Weight, kilograms')).toBeHidden();
		await save(page);
		await expectFieldError(
			box(page, 'Weight, pounds'),
			'Enter at least one of weight, length or head circumference'
		);
		await expect(field(page, 'Weight unit')).toHaveValue('lb');
	});
});
