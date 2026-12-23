import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { instantToLocalInput } from '../src/lib/time-zone';
import { todayIn } from '../src/lib/format';
import { expectAccessible } from './accessible';
import { addKid, signedInParent } from './hbt';

// The health records and the downloads (legacy growth-forms, visits and export specs) against the real API: each
// writes through its form and reads back through its page; the PDF and .ics keep today's dispositions.

const field = (where: Page | Locator, label: string) => where.getByLabel(label, { exact: true });
const save = (where: Page | Locator) => where.getByRole('button', { name: 'Save', exact: true }).click();

test('growth: create with kilograms and centimetres lands on the growth page with the row', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/growth/new`);
	await expect(page.getByRole('heading', { name: 'Add a measurement', level: 1 })).toBeVisible();
	await expect(field(page, 'Weight unit')).toHaveValue('kg');
	await expectAccessible(page);
	await field(page, 'Weight, kilograms').fill('6.5');
	await page.getByRole('textbox', { name: 'Length or height, centimeters' }).fill('62');
	await field(page, 'Note').fill('at the clinic');
	await save(page);
	await page.waitForURL(new RegExp(`/kids/${kid.id}/growth`));
	const rows = page.getByRole('list', { name: 'Measurements' }).getByRole('listitem');
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText('Weight 6.5 kg');
	await expect(rows.first()).toContainText('Length 62 cm');
	await expect(rows.first()).toContainText('at the clinic');
	await expectAccessible(page);
});

test('visits: add a visit, open it, and download its calendar file without details', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/visits/new`);
	const at = new Date(Date.now() + 3 * 86_400_000);
	at.setUTCSeconds(0, 0);
	const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
	await field(page, 'Date and time').fill(instantToLocalInput(at.toISOString(), zone));
	await page.getByRole('radio', { name: 'Dental visit', exact: true }).check();
	await field(page, 'Doctor or clinic (optional)').fill('Dr. Lee');
	await save(page);
	await page.waitForURL(new RegExp(`/kids/${kid.id}/visits`));
	const visit = page.locator(`a[href^="/kids/${kid.id}/visits/"]`).filter({ hasText: /Dental/ });
	await visit.first().click();
	await page.waitForURL(new RegExp(`/kids/${kid.id}/visits/[^/]+$`));
	await expectAccessible(page);
	const path = new URL(page.url()).pathname;

	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download .ics' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toMatch(/^visit-\d{4}-\d{2}-\d{2}\.ics$/);
	expect(await readFile(await file.path(), 'utf8')).toContain('SUMMARY:Medical visit');

	const generic = await page.request.get(`${path}/calendar?detail=generic`);
	expect(generic.status()).toBe(200);
	expect(generic.headers()['content-type']).toBe('text/calendar; charset=utf-8');
	expect(generic.headers()['content-disposition']).toMatch(
		/^attachment; filename="visit-\d{4}-\d{2}-\d{2}\.ics"$/
	);
	const full = await page.request.get(`${path}/calendar?detail=full`);
	expect(await full.text()).toContain('Dr. Lee');
});

test('export: submitting downloads the PDF named by its dates', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/export`);
	await expect(page.getByRole('heading', { name: 'Export PDF', exact: true, level: 1 })).toBeVisible();
	await expectAccessible(page);
	const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
	const today = todayIn(zone);
	const event = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download PDF' }).click();
	const d = await event;
	// The window starts no earlier than the child's birth.
	expect(d.suggestedFilename()).toMatch(
		new RegExp(`^happybabytracker-\\d{4}-\\d{2}-\\d{2}-${today}\\.pdf$`)
	);
	expect((await readFile(await d.path(), 'latin1')).startsWith('%PDF-1.')).toBe(true);
});
