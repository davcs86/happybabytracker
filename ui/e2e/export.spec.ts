import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { EXPORT_MODULES, MODULE_LABEL } from '../src/lib/constants';
import { todayIn } from '../src/lib/format';
import { EXPORT_DEFAULT_DAYS } from '../src/lib/server/constants';
import { expectAccessible } from './accessible';
import { origin } from './env';
import {
	asAdmin,
	asParent,
	expectNotFoundPage,
	newKid,
	overflows,
	parentSession,
	PHONE,
	setModules,
	share,
	untilHydrated,
	type ParentSession
} from './hbt';

// The export page posts a plain form to /kids/<kid>/export/pdf, which streams the API's PDF (legacy export.spec.ts;
// its "submitting downloads the file …" is ui/e2e/records.spec.ts's). The stub's PDF listed the modules it was sent
// in one text line; the real one is the API's render, so which modules a form sends is
// ui/e2e/unit/server/export-form.spec.ts's, and what the API renders for them is api/internal/service/kidapi
// export_test.go's (TestExportModuleFilter, TestExportSwitchedOffModule).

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
const pageUrl = (kid: Kid) => `/kids/${kid.id}/export`;
const pdfUrl = (kid: Kid) => `${pageUrl(kid)}/pdf`;
const MODULES_MESSAGE = 'Choose at least one module';
const BUSY_MESSAGE = 'The PDF cannot be made right now, try again in a moment';
const NOTE = 'The file is made when you download it and is not kept.';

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

const modulesGroup = (page: Page) => page.getByRole('group', { name: 'Modules to include' });
const offGroup = (page: Page) => page.getByRole('group', { name: 'Switched off for this child' });
const box = (page: Page, id: (typeof EXPORT_MODULES)[number]) =>
	modulesGroup(page).getByRole('checkbox', { name: MODULE_LABEL[id], exact: true });
const from = (page: Page) => page.getByLabel('From', { exact: true });
const to = (page: Page) => page.getByLabel('To', { exact: true });

// The modules switched off for the child, as its modules page shows them.
async function offModules(page: Page, kid: Kid) {
	await page.goto(`/kids/${kid.id}/modules`);
	const off = [];
	for (const id of EXPORT_MODULES) {
		if (!(await page.getByLabel(MODULE_LABEL[id], { exact: true }).isChecked())) off.push(id);
	}
	return off;
}

async function download(page: Page): Promise<{ download: Download; pdf: string }> {
	const event = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download PDF' }).click();
	const d = await event;
	return { download: d, pdf: await readFile(await d.path(), 'latin1') };
}
const postPdf = (page: Page, kid: Kid, form: Record<string, string>) =>
	page.request.post(pdfUrl(kid), { form, headers: { origin } });

test('every module is listed; a switched-off one is unticked under its sub-heading; the last 30 days', async ({
	page
}) => {
	const kid = await ivy(page);
	await setModules(page, kid.id, { Pumping: false });
	const off = await offModules(page, kid);
	expect(off).toContain('pumping');
	await page.goto(pageUrl(kid));
	await expect(
		page.getByRole('heading', { name: 'Export PDF', exact: true, level: 1 })
	).toBeVisible();
	await expect(page.getByText(NOTE)).toBeVisible();
	await expect(modulesGroup(page).getByRole('checkbox')).toHaveCount(EXPORT_MODULES.length);
	for (const id of EXPORT_MODULES) {
		if (off.includes(id)) await expect(box(page, id)).not.toBeChecked();
		else await expect(box(page, id)).toBeChecked();
	}
	await expect(page.getByRole('heading', { name: 'Switched off for this child' })).toBeVisible();
	await expect(offGroup(page).getByRole('checkbox')).toHaveCount(off.length);
	await expect(offGroup(page).getByRole('checkbox', { name: 'Pumping' })).not.toBeChecked();
	await expect(from(page)).toHaveValue(addDays(TODAY, 1 - EXPORT_DEFAULT_DAYS));
	await expect(to(page)).toHaveValue(TODAY);
	await expect(to(page)).toHaveAttribute('max', TODAY);
	await expect(from(page)).toHaveAttribute('min', IVY_BIRTH);
	await expectAccessible(page);
});

test('the kid links lead to the page', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(`/kids/${kid.id}`);
	await page
		.getByRole('navigation', { name: 'Primary' })
		.getByRole('link', { name: /^\s*Export PDF/ })
		.click();
	await expect(
		page.getByRole('heading', { name: 'Export PDF', exact: true, level: 1 })
	).toBeVisible();
});

test('unticking every module shows the modules message and keeps the typed dates', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await untilHydrated(box(page, 'bottles'), 'checked');
	await untilHydrated(from(page));
	const typed = addDays(TODAY, -10);
	await from(page).fill(typed);
	for (const id of EXPORT_MODULES) await box(page, id).uncheck();
	let downloaded = false;
	page.on('download', () => (downloaded = true));
	await page.getByRole('button', { name: 'Download PDF' }).click();
	await page.waitForURL((u) => u.searchParams.get('error') === 'modules');
	await expect(page.getByRole('alert')).toHaveText(MODULES_MESSAGE);
	await expect(box(page, 'bottles')).toHaveAccessibleDescription(MODULES_MESSAGE);
	await expect(from(page)).toHaveValue(typed);
	for (const id of EXPORT_MODULES) await expect(box(page, id)).not.toBeChecked();
	expect(downloaded).toBe(false);
	await expectAccessible(page);
});

test('a start date before the birth date gets the page’s own message, not the browser’s', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(pageUrl(kid));
	await untilHydrated(from(page));
	await from(page).fill(addDays(IVY_BIRTH, -1));
	await page.getByLabel('To', { exact: true }).fill(addDays(IVY_BIRTH, 5));
	await page.getByRole('button', { name: 'Download PDF' }).click();
	await page.waitForURL((u) => u.searchParams.get('error') === 'from');
	await expect(from(page)).toHaveAccessibleDescription(
		'Enter a start date that is not before the birth date'
	);
	await expect(from(page)).toHaveValue(addDays(IVY_BIRTH, -1));
	await expectAccessible(page);
});

test('ticking the switched-off module still downloads', async ({ page }) => {
	// Which modules the form sends is export-form.spec.ts's; a switched-off module's section is the API's
	// TestExportSwitchedOffModule.
	const kid = await ivy(page);
	await setModules(page, kid.id, { Pumping: false });
	await page.goto(pageUrl(kid));
	await untilHydrated(box(page, 'bottles'), 'checked');
	await box(page, 'pumping').check();
	const { download: d, pdf } = await download(page);
	expect(d.suggestedFilename()).toBe(
		`happybabytracker-${addDays(TODAY, 1 - EXPORT_DEFAULT_DAYS)}-${TODAY}.pdf`
	);
	expect(pdf.startsWith('%PDF-1.')).toBe(true);
});

test('a direct POST with an unknown module lands back on the page with the message', async ({
	page
}) => {
	const kid = await ivy(page);
	const response = await postPdf(page, kid, { from: TODAY, to: TODAY, modules: 'bogus' });
	expect(response.status()).toBe(200);
	const url = new URL(response.url());
	expect(url.pathname).toBe(pageUrl(kid));
	expect(url.search).toBe(`?error=modules&from=${TODAY}&to=${TODAY}&modules=`);
	expect(response.headers()['content-type']).toMatch(/^text\/html/);
	expect(await response.text()).toContain(MODULES_MESSAGE);
});

test('a busy API lands back on the page with the message and the same choices', async ({
	page
}) => {
	// The API's busy answer needs its render slots full (api/internal/service/kidapi/export_test.go TestExportBusy):
	// the page it lands back on, with its choices in the query as the PDF route writes them, is read here.
	const kid = await ivy(page);
	await setModules(page, kid.id, { Pumping: false });
	const modules = EXPORT_MODULES.filter((m) => m !== 'pumping' && m !== 'tummy');
	const query = new URLSearchParams({ error: 'busy', from: addDays(TODAY, -29), to: TODAY });
	for (const m of modules) query.append('modules', m);
	await page.goto(`${pageUrl(kid)}?${query}`);
	await expect(page.getByRole('alert')).toHaveText(BUSY_MESSAGE);
	await expect(box(page, 'bottles')).toBeChecked();
	await expect(box(page, 'pumping')).not.toBeChecked();
	await expect(to(page)).toHaveValue(TODAY);
	await expectAccessible(page);
});

test('a caregiver can export', async ({ page }) => {
	await asParent(page, cleo);
	const kid = await newKid(page, {
		name: 'Leo',
		birthDate: '2024-08-20',
		timeZone: 'Europe/Madrid'
	});
	await share(page, kid.id, ana.username, 'Caregiver');
	await asParent(page, ana);
	await page.goto(pageUrl(kid));
	const today = todayIn(kid.timeZone);
	const { download: d, pdf } = await download(page);
	expect(d.suggestedFilename()).toBe(
		`happybabytracker-${addDays(today, 1 - EXPORT_DEFAULT_DAYS)}-${today}.pdf`
	);
	expect(pdf.startsWith('%PDF-1.')).toBe(true);
});

test('no grant gets the 404 page, on the page and on a direct POST; the admin is redirected', async ({
	page
}) => {
	const kid = await ivy(page);
	await asParent(page, dan);
	await expectNotFoundPage(page, pageUrl(kid));
	const post = () => postPdf(page, kid, { from: TODAY, to: TODAY, modules: 'sleep' });
	const response = await post();
	expect(response.status()).toBe(404);
	expect(await response.text()).toContain('Not found');

	await page.context().clearCookies();
	await asAdmin(page);
	await page.goto(pageUrl(kid));
	await expect(page).toHaveURL(/\/admin\/parents$/);
	expect(new URL((await post()).url()).pathname).toBe('/admin/parents');
});

test.describe('at phone width', () => {
	test.use({ viewport: PHONE });

	test('no horizontal overflow at 390 px', async ({ page }) => {
		const kid = await ivy(page);
		await setModules(page, kid.id, { Pumping: false });
		await page.goto(`${pageUrl(kid)}?error=modules&modules=`);
		await expect(page.getByRole('alert')).toBeVisible();
		expect(await overflows(page)).toBe(false);
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('downloads, and a refused form comes back with the message', async ({ page }) => {
		const kid = await ivy(page);
		await page.goto(pageUrl(kid));
		const { pdf } = await download(page);
		expect(pdf.startsWith('%PDF-1.')).toBe(true);

		for (const id of EXPORT_MODULES) await box(page, id).uncheck();
		await page.getByRole('button', { name: 'Download PDF' }).click();
		await page.waitForURL((u) => u.searchParams.get('error') === 'modules');
		await expect(page.getByRole('alert')).toHaveText(MODULES_MESSAGE);
	});
});
