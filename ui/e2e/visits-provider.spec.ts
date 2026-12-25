import { expect, test, type Locator, type Page } from '@playwright/test';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectFieldError,
	newKid,
	openSheet,
	parentSession,
	postForm,
	postRedirect,
	submit,
	type ParentSession
} from './hbt';
import { startRegistry, type Registry } from './stub-npi';

// The "Find a US provider" panel of the add and edit visit sheets (legacy visits-provider.spec.ts) against the real
// API, searching ui/e2e/stub-npi.ts's fictional registry: the harness's API runs with NPI_SEARCH=1 and
// NPI_REGISTRY_URL on it (scripts/smoke-contract.sh's SMOKE_ENV). Legacy's scenarios npi_on and npi_unavailable are the
// registry's; npi_rate_limited is the API's own per-parent limit, reached by searching past it.
//
// The API caches a successful search (npi.go), so a test that needs the registry's answer searches a name no
// earlier test searched.

type Kid = Awaited<ReturnType<typeof newKid>>;

const MS_PER_MINUTE = 60_000;
const rfc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const days = (n: number) =>
	rfc(Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE + n * 24 * 60 * MS_PER_MINUTE);

const AVERY = {
	label: 'AVERY QUILL, MD',
	npi: '9000000015',
	address: '12 PINE ST, SUITE 4, SEATTLE, WA 98101',
	description: 'Pediatrics · 12 PINE ST, SUITE 4, SEATTLE, WA 98101 · 206-555-0100'
};
const REGISTRY_LINE = `From the US provider registry, NPI ${AVERY.npi}`;
const MORE = 'There may be more. Add a first name, a city or a ZIP code to narrow the search.';
const EMPTY = 'No US providers match. Check the spelling, or type the doctor or clinic yourself.';
const UNAVAILABLE =
	'The provider search isn’t available right now. You can type the doctor or clinic yourself.';
const RATE_LIMITED =
	'Too many searches, try again in a minute. You can type the doctor or clinic yourself.';

let registry: Registry;
let ana: ParentSession;
test.beforeAll(async ({ browser }) => {
	registry = await startRegistry();
	ana = await parentSession(browser, 'Ana');
});
test.afterAll(async () => {
	await registry?.close();
});
test.beforeEach(() => {
	registry.scenario = 'on';
});

const listUrl = (kid: Kid) => `/kids/${kid.id}/visits`;
const newUrl = (kid: Kid) => `${listUrl(kid)}/new`;
const visitUrl = (kid: Kid, id: string) => `${listUrl(kid)}/${id}`;
const editUrl = (kid: Kid, id: string) => `${visitUrl(kid, id)}/edit`;

const field = (where: Page | Locator, label: string) => where.getByLabel(label, { exact: true });
const button = (where: Page | Locator, name: string) =>
	where.getByRole('button', { name, exact: true });
const summary = (where: Page | Locator) => where.getByText('Find a US provider', { exact: true });
const results = (where: Page | Locator) =>
	where.getByRole('radiogroup', { name: 'Choose a provider' });
const toast = (page: Page, text: string) =>
	page.locator('[data-sonner-toast]').filter({ hasText: text });
const addLink = (page: Page) => page.getByRole('link', { name: 'Add a visit', exact: true });
const editLink = (page: Page) => page.getByRole('link', { name: 'Edit visit', exact: true });

async function mia(page: Page) {
	await asParent(page, ana);
	return newKid(page, { name: 'Mia', birthDate: '2026-07-08' });
}
// A visit made through the add form; its id is the one link the list gained.
async function seedVisit(
	page: Page,
	kid: Kid,
	body: { starts_at: string; provider?: string; location?: string; npi?: string; note?: string }
) {
	const ids = async () =>
		new Set(
			[
				...(await (await page.request.get(listUrl(kid))).text()).matchAll(
					new RegExp(`href="/kids/${kid.id}/visits/([A-Za-z0-9-]+)"`, 'g')
				)
			]
				.map((m) => m[1])
				.filter((id) => id !== 'new')
		);
	const before = await ids();
	await postRedirect(page, `${newUrl(kid)}?/save`, {
		starts_at: instantToLocalInput(body.starts_at, kid.timeZone),
		duration_min: '30',
		kind: 'well_child',
		provider: body.provider ?? '',
		location: body.location ?? '',
		note: body.note ?? '',
		provider_npi: body.npi ?? '',
		provider_npi_for: body.npi ? (body.provider ?? '') : ''
	});
	return [...(await ids())].find((v) => !before.has(v))!;
}
async function fillVisit(where: Page | Locator, at: string, kid: Kid) {
	await field(where, 'Date and time').fill(instantToLocalInput(at, kid.timeZone));
	await where.getByRole('radio', { name: 'Dental visit', exact: true }).check();
	await field(where, 'Reason (optional)').fill('Check-up');
}
async function expectVisitKept(where: Page | Locator, at: string, kid: Kid) {
	await expect(field(where, 'Date and time')).toHaveValue(instantToLocalInput(at, kid.timeZone));
	await expect(where.getByRole('radio', { name: 'Dental visit', exact: true })).toBeChecked();
	await expect(field(where, 'Reason (optional)')).toHaveValue('Check-up');
}
async function search(where: Page | Locator, lastName: string, state = 'WA') {
	await field(where, 'Last name').fill(lastName);
	await field(where, 'State').selectOption(state);
	await submit(button(where, 'Search'));
}
async function pick(where: Page | Locator, label: string) {
	await where.getByRole('radio', { name: label, exact: true }).check();
	await submit(button(where, 'Use this provider'));
}
async function expectAccessibleInBothThemes(page: Page) {
	await expectAccessible(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await expectAccessible(page);
	await page.emulateMedia({ colorScheme: 'light' });
}
const addSheet = (page: Page, kid: Kid) => openSheet(page, listUrl(kid), addLink, 'Add a visit');

// The visit as stored, read back on its page and its edit page.
async function expectStored(
	page: Page,
	kid: Kid,
	id: string,
	v: { provider: string; location?: string; npi: string | null; kind?: string }
) {
	await page.goto(visitUrl(kid, id));
	if (v.kind) await expect(page.getByRole('heading', { level: 1, name: v.kind })).toBeVisible();
	await page.goto(editUrl(kid, id));
	await expect(field(page, 'Doctor or clinic (optional)')).toHaveValue(v.provider);
	if (v.location !== undefined)
		await expect(field(page, 'Place (optional)')).toHaveValue(v.location);
	const provider = field(page, 'Doctor or clinic (optional)');
	if (v.npi) {
		await expect(provider).toHaveAccessibleDescription(
			`From the US provider registry, NPI ${v.npi}`
		);
	} else {
		await expect(provider).not.toHaveAccessibleDescription(/From the US provider registry/);
	}
}
const firstVisit = async (page: Page, kid: Kid) =>
	/href="\/kids\/[^/]+\/visits\/((?!new")[A-Za-z0-9-]+)"/.exec(
		await (await page.request.get(listUrl(kid))).text()
	)![1];

test('search, see only in-state practices, pick one and save it with its registry number', async ({
	page
}) => {
	const kid = await mia(page);
	const sheet = await addSheet(page, kid);
	await expect(summary(sheet)).toBeVisible();
	await expect(field(sheet, 'Last name')).toBeHidden();
	await expectAccessibleInBothThemes(page);

	const at = days(4);
	await fillVisit(sheet, at, kid);
	await summary(sheet).click();
	await expect(
		sheet.getByText(
			'Only US doctors and clinics are listed. Your search is sent to the US national provider registry (NPPES).'
		)
	).toBeVisible();
	await expect(sheet.getByRole('radio', { name: 'A doctor', exact: true })).toBeChecked();
	await expect(field(sheet, 'Clinic or practice name')).toBeHidden();
	await expect(field(sheet, 'State').locator('option').first()).toHaveText('Choose a state');
	await search(sheet, 'Quill');

	await expect(sheet).toBeVisible();
	await expect(toast(page, 'Visit added')).toHaveCount(0);
	const rows = results(sheet).getByRole('radio');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toHaveAccessibleName(AVERY.label);
	await expect(rows.nth(0)).toHaveAccessibleDescription(AVERY.description);
	await expect(rows.nth(1)).toHaveAccessibleName('BLAIR QUILLAN');
	await expect(rows.nth(1)).toHaveAccessibleDescription(
		'Family Medicine · 300 CEDAR AVE, TACOMA, WA 98402'
	);
	// CASEY QUILLBY gets mail in WA but practises in OR.
	await expect(sheet.getByText('CASEY QUILLBY')).toHaveCount(0);
	await expect(sheet.getByText(MORE)).toHaveCount(0);
	await expect(field(sheet, 'Last name')).toHaveValue('Quill');
	await expectVisitKept(sheet, at, kid);
	await expectAccessibleInBothThemes(page);

	await pick(sheet, AVERY.label);
	await expect(field(sheet, 'Last name')).toBeHidden();
	await expect(field(sheet, 'Doctor or clinic (optional)')).toHaveValue(AVERY.label);
	await expect(field(sheet, 'Place (optional)')).toHaveValue(AVERY.address);
	await expect(field(sheet, 'Doctor or clinic (optional)')).toHaveAccessibleDescription(
		REGISTRY_LINE
	);
	await expectVisitKept(sheet, at, kid);
	await expectAccessibleInBothThemes(page);

	await submit(button(sheet, 'Save'));
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Visit added')).toBeVisible();
	await expectStored(page, kid, await firstVisit(page, kid), {
		provider: AVERY.label,
		location: AVERY.address,
		npi: AVERY.npi,
		kind: 'Dental visit'
	});
	await expect(field(page, 'Reason (optional)')).toHaveValue('Check-up');
});

test('editing the name after picking drops the registry link', async ({ page }) => {
	const kid = await mia(page);
	const sheet = await addSheet(page, kid);
	await fillVisit(sheet, days(2), kid);
	await summary(sheet).click();
	await search(sheet, 'Quill');
	await pick(sheet, AVERY.label);
	await field(sheet, 'Doctor or clinic (optional)').fill('Dr. Avery Quill');
	await submit(button(sheet, 'Save'));
	await expect(toast(page, 'Visit added')).toBeVisible();
	await expectStored(page, kid, await firstVisit(page, kid), {
		provider: 'Dr. Avery Quill',
		location: AVERY.address,
		npi: null
	});
});

test('no match, a full page, a clinic search and the refused fields', async ({ page }) => {
	const kid = await mia(page);
	const sheet = await addSheet(page, kid);
	await summary(sheet).click();

	await submit(button(sheet, 'Search'));
	await expectFieldError(field(sheet, 'Last name'), 'Enter a last name of 2 to 60 letters');
	await expect(sheet.getByText('Check the fields with a message.')).toHaveCount(0);
	await field(sheet, 'Last name').fill('Quill');
	await submit(button(sheet, 'Search'));
	await expectFieldError(field(sheet, 'State'), 'Choose a state');
	await field(sheet, 'State').selectOption('WA');
	await field(sheet, 'ZIP code (optional)').fill('981');
	await submit(button(sheet, 'Search'));
	await expectFieldError(field(sheet, 'ZIP code (optional)'), 'Enter a 5-digit ZIP code');
	await expectAccessibleInBothThemes(page);

	await field(sheet, 'ZIP code (optional)').fill('');
	await search(sheet, 'Zed');
	await expect(sheet.getByText(EMPTY)).toBeVisible();
	await expect(results(sheet)).toHaveCount(0);

	await search(sheet, 'Lark');
	await expect(results(sheet).getByRole('radio')).toHaveCount(20);
	await expect(sheet.getByText(MORE)).toBeVisible();
	await submit(button(sheet, 'Use this provider'));
	await expectFieldError(results(sheet), 'Choose a provider');
	await expect(results(sheet).getByRole('radio')).toHaveCount(20);
	await expect(sheet.getByText('Check the fields with a message.')).toHaveCount(0);
	await expectAccessibleInBothThemes(page);

	await sheet.getByRole('radio', { name: 'A clinic or practice', exact: true }).check();
	await expect(field(sheet, 'Last name')).toBeHidden();
	await field(sheet, 'Clinic or practice name').fill('Quill & Sons');
	await field(sheet, 'State').selectOption('OR');
	await submit(button(sheet, 'Search'));
	await expect(results(sheet).getByRole('radio')).toHaveCount(1);
	await expect(results(sheet).getByRole('radio')).toHaveAccessibleName('QUILL & SONS CLINIC 2');
});

test('the add page opened directly holds the panel in its column, long results wrapping', async ({
	page
}) => {
	const kid = await mia(page);
	await page.goto(newUrl(kid));
	await expect(page.getByRole('heading', { level: 1, name: 'Add a visit' })).toBeVisible();
	await summary(page).click();
	await search(page, 'Lark');
	await expect(results(page).getByRole('radio')).toHaveCount(20);
	await pick(page, 'ROBINA LARK');
	await summary(page).click();
	await search(page, 'Quill');
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
		true
	);
	await expect(button(page, 'Save')).toHaveCSS('height', '48px');
	await expectAccessibleInBothThemes(page);
});

test('an unavailable search says so in the panel, and the visit still saves', async ({ page }) => {
	registry.scenario = 'unavailable';
	const kid = await mia(page);
	const sheet = await addSheet(page, kid);
	const at = days(3);
	await fillVisit(sheet, at, kid);
	await summary(sheet).click();
	await search(sheet, 'Quillon');
	await expect(sheet.getByRole('alert').filter({ hasText: UNAVAILABLE })).toBeVisible();
	await expectVisitKept(sheet, at, kid);
	await expectAccessibleInBothThemes(page);
	await field(sheet, 'Doctor or clinic (optional)').fill('Dr. Lee');
	await submit(button(sheet, 'Save'));
	await expect(toast(page, 'Visit added')).toBeVisible();
	await expectStored(page, kid, await firstVisit(page, kid), {
		provider: 'Dr. Lee',
		npi: null,
		kind: 'Dental visit'
	});
});

test('a rate-limited search says so in the panel', async ({ page, browser }) => {
	// The API's limit is per parent: a parent of its own searches up to it, then once more in the panel.
	await asParent(page, await parentSession(browser, 'Rae'));
	const kid = await newKid(page, { name: 'Mia', birthDate: '2026-07-08' });
	for (let i = 0; ; i++) {
		const r = await postForm(page, `${newUrl(kid)}?/find`, {
			npi_kind: 'person',
			npi_last_name: `Rate${'abcdefghijklmnopqrstuvwxyz'[i % 26]}${'abcdefghijklmnopqrstuvwxyz'[Math.floor(i / 26)]}`,
			npi_state: 'WA'
		});
		if ((await r.text()).includes('Too many searches')) break;
		expect(i, 'the limit was reached').toBeLessThan(40);
	}
	const sheet = await addSheet(page, kid);
	await summary(sheet).click();
	await search(sheet, 'Quill');
	await expect(sheet.getByRole('alert').filter({ hasText: RATE_LIMITED })).toBeVisible();
	await expectAccessible(page);
});

test('Enter in a visit field saves; Enter in a panel field searches', async ({ page }) => {
	const kid = await mia(page);
	const sheet = await addSheet(page, kid);
	await fillVisit(sheet, days(5), kid);
	await summary(sheet).click();
	await field(sheet, 'State').selectOption('WA');
	await field(sheet, 'Last name').fill('Quill');
	const found = page.waitForResponse((r) => new URL(r.url()).search.startsWith('?/find'));
	await field(sheet, 'Last name').press('Enter');
	await (await found).finished();
	await expect(results(sheet).getByRole('radio')).toHaveCount(2);

	const saved = page.waitForResponse((r) => new URL(r.url()).search.startsWith('?/save'));
	await field(sheet, 'Reason (optional)').press('Enter');
	await (await saved).finished();
	await expect(sheet).toBeHidden();
	await expect(toast(page, 'Visit added')).toBeVisible();
	// Nothing was picked: no registry number.
	await expectStored(page, kid, await firstVisit(page, kid), { provider: '', npi: null });
});

test('the edit sheet shows a stored registry number, and a new pick replaces it', async ({
	page
}) => {
	const kid = await mia(page);
	// A pick stored first, through the panel's own pick.
	const sheet = await addSheet(page, kid);
	await fillVisit(sheet, days(3), kid);
	await summary(sheet).click();
	await search(sheet, 'Quill');
	await pick(sheet, AVERY.label);
	await submit(button(sheet, 'Save'));
	await expect(toast(page, 'Visit added')).toBeVisible();
	const id = await firstVisit(page, kid);

	const edit = await openSheet(page, visitUrl(kid, id), editLink, 'Edit visit');
	await expect(field(edit, 'Doctor or clinic (optional)')).toHaveAccessibleDescription(
		REGISTRY_LINE
	);
	await expectAccessible(page);
	await summary(edit).click();
	await search(edit, 'Quillan');
	await pick(edit, 'BLAIR QUILLAN');
	await expect(edit.getByText(REGISTRY_LINE)).toHaveCount(0);
	await expect(field(edit, 'Doctor or clinic (optional)')).toHaveAccessibleDescription(
		'From the US provider registry, NPI 9000000023'
	);
	await submit(button(edit, 'Save'));
	await expect(toast(page, 'Visit saved')).toBeVisible();
	await expectStored(page, kid, id, {
		provider: 'BLAIR QUILLAN',
		location: '300 CEDAR AVE, TACOMA, WA 98402',
		npi: '9000000023'
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('find and pick keep what was typed, and Save stores the pick', async ({ page }) => {
		const kid = await mia(page);
		await page.goto(newUrl(kid));
		const at = days(2);
		await fillVisit(page, at, kid);
		await summary(page).click();
		await search(page, 'Quill');
		await expect(page).toHaveURL(new RegExp(`${newUrl(kid)}\\?/find$`));
		await expect(results(page).getByRole('radio')).toHaveCount(2);
		await expectVisitKept(page, at, kid);
		await expect(field(page, 'Last name')).toHaveValue('Quill');
		await expect(field(page, 'State')).toHaveValue('WA');

		await submit(button(page, 'Use this provider'));
		await expectFieldError(results(page), 'Choose a provider');
		await pick(page, AVERY.label);
		await expect(field(page, 'Last name')).toBeHidden();
		await expect(field(page, 'Doctor or clinic (optional)')).toHaveValue(AVERY.label);
		await expect(field(page, 'Place (optional)')).toHaveValue(AVERY.address);
		await expect(page.getByText(REGISTRY_LINE)).toBeVisible();
		await expectVisitKept(page, at, kid);

		await submit(button(page, 'Save'));
		await expect(page).toHaveURL(`${listUrl(kid)}?saved=Visit+added`);
		await expectStored(page, kid, await firstVisit(page, kid), {
			provider: AVERY.label,
			location: AVERY.address,
			npi: AVERY.npi,
			kind: 'Dental visit'
		});
		await expect(field(page, 'Reason (optional)')).toHaveValue('Check-up');
	});

	test('a clinic search shows its own field, and the outcomes show in the panel', async ({
		page
	}) => {
		const kid = await mia(page);
		const id = await seedVisit(page, kid, { starts_at: days(3), note: 'Check-up' });
		await page.goto(editUrl(kid, id));
		await summary(page).click();
		await page.getByRole('radio', { name: 'A clinic or practice', exact: true }).check();
		await expect(field(page, 'Last name')).toBeHidden();
		await field(page, 'Clinic or practice name').fill('Quillfeather');
		await field(page, 'State').selectOption('WA');
		await submit(button(page, 'Search'));
		await expect(results(page).getByRole('radio')).toHaveAccessibleName('QUILLFEATHER PEDIATRICS');
		await expect(field(page, 'Clinic or practice name')).toHaveValue('Quillfeather');
		await pick(page, 'QUILLFEATHER PEDIATRICS');
		await submit(button(page, 'Save'));
		await expect(page).toHaveURL(`${visitUrl(kid, id)}?saved=Visit+saved`);
		await expectStored(page, kid, id, {
			provider: 'QUILLFEATHER PEDIATRICS',
			location: '40 ELM AVE, SEATTLE, WA 98101',
			npi: '9000000049'
		});

		registry.scenario = 'unavailable';
		await page.goto(editUrl(kid, id));
		await summary(page).click();
		await search(page, 'Quillo');
		await expect(page.getByText(UNAVAILABLE)).toBeVisible();
		await expect(field(page, 'Reason (optional)')).toHaveValue('Check-up');
	});
});
