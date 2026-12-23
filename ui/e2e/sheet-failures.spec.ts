import { expect, test, type Page } from '@playwright/test';
import {
	asParent,
	newKid,
	openSheet,
	parentSession,
	postForm,
	postRedirect,
	share,
	untilHydrated,
	type ParentSession
} from './hbt';

// What a form saved with the app's savedAs (src/lib/drawer.ts) shows when the save fails: a record gone meanwhile
// leaves its sheet and the list with the fixed sentence of DESIGN 8.2, and is the Not found page where the form is a page
// of its own; any other failure is the kit's failedSave.

let ana: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
});

// A course with one dose of the signed-in parent's own child or of kid: its medication page and the dose's.
async function seedDose(page: Page, kid: { id: string }) {
	const medication = `/kids/${kid.id}/medication`;
	await postRedirect(page, `${medication}/new?/save`, {
		name: 'Calpol',
		dose: '2.5 ml',
		kind: 'none',
		active: 'on'
	});
	const course =
		/href="\/kids\/[^/]+\/medication\/([A-Za-z0-9-]+)"[^>]*aria-label="Edit Calpol"/.exec(
			await (await page.request.get(medication)).text()
		)![1];
	await postRedirect(page, `${medication}?/log`, { medication: course, amount: '' });
	const dose = /href="(\/kids\/[^/]+\/medication\/doses\/[A-Za-z0-9-]+)"/.exec(
		await (await page.request.get(medication)).text()
	)![1];
	return { medication, dose };
}
// The dose's edit page, open.
async function openDose(page: Page) {
	await asParent(page, ana);
	const { dose } = await seedDose(page, await newKid(page));
	await page.goto(dose);
	await untilHydrated(page.getByLabel('Note', { exact: true }));
	return dose;
}

const GONE =
	"Someone deleted this entry, so it can't be saved. It's been removed from your list.";
const gone = (page: Page) => page.getByRole('alert').filter({ hasText: GONE });
const doseLink = (page: Page) => page.getByRole('link', { name: /^Calpol, / });
const openDoseSheet = async (page: Page, medication: string) => {
	const sheet = await openSheet(page, medication, doseLink, 'Edit dose');
	await sheet.getByLabel('Note', { exact: true }).fill('too late');
	return sheet;
};

test('a record gone under its open sheet closes it, leaves the list and is said', async ({
	page
}) => {
	await asParent(page, ana);
	const { medication, dose } = await seedDose(page, await newKid(page));
	const sheet = await openDoseSheet(page, medication);
	// Deleted on another phone.
	await postRedirect(page, `${dose}?/delete`, {});
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(gone(page)).toBeVisible();
	await expect(sheet).toHaveCount(0);
	await expect(page).toHaveURL(medication);
	await expect(page.getByRole('heading', { level: 1, name: 'Medication' })).toBeVisible();
	await expect(doseLink(page)).toHaveCount(0);
});

test('a save after the access was removed is the Not found page, not a deleted entry', async ({
	page,
	browser
}) => {
	const cleo = await parentSession(browser, 'Cleo');
	await asParent(page, ana);
	const kid = await newKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	const { medication } = await seedDose(page, kid);
	const html = await (await page.request.get(`/kids/${kid.id}/access`)).text();
	const cleoId = /name="parent_id" value="([^"]+)"/.exec(html)![1];
	await asParent(page, cleo);
	const sheet = await openDoseSheet(page, medication);
	const other = await browser.newPage();
	await asParent(other, ana);
	await postForm(other, `/kids/${kid.id}/access?/remove`, { parent_id: cleoId });
	await other.close();
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Not found', level: 1 })).toBeVisible();
	await expect(gone(page)).toHaveCount(0);
});

test('the answer for a gone record moves nobody who has left its sheet', async ({ page }) => {
	await asParent(page, ana);
	const { medication, dose } = await seedDose(page, await newKid(page));
	const sheet = await openDoseSheet(page, medication);
	await postRedirect(page, `${dose}?/delete`, {});
	let release = () => {};
	const released = new Promise<void>((done) => (release = done));
	await page.route(
		(url) => url.pathname === dose && url.search === '?/save',
		async (route) => {
			const response = await route.fetch();
			await released;
			await route.fulfill({ response });
		}
	);
	const sent = page.waitForRequest((r) => r.url().endsWith(`${dose}?/save`));
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await sent;
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toHaveCount(0);
	await page.getByRole('link', { name: 'Add a course' }).click();
	const add = page.getByRole('dialog', { name: 'Add a course' });
	await add.getByLabel('Name', { exact: true }).fill('Amoxil');
	release();
	await expect(gone(page)).toBeVisible();
	await expect(add.getByLabel('Name', { exact: true })).toHaveValue('Amoxil');
	await expect(doseLink(page)).toHaveCount(0);
});

test('a record gone under its open form page answers the save with the Not found page', async ({
	page
}) => {
	const dose = await openDose(page);
	// Deleted on another phone.
	await postRedirect(page, `${dose}?/delete`, {});
	await page.getByLabel('Note', { exact: true }).fill('too late');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Not found', level: 1 })).toBeVisible();
	await expect(page.getByText(/Couldn.t save/)).toHaveCount(0);
});

test('a server error answers the save with the failed-save message, the typed values kept', async ({
	page
}) => {
	const dose = await openDose(page);
	await page.route(
		(url) => url.pathname === dose && url.search === '?/save',
		(route) =>
			route.fulfill({
				status: 500,
				contentType: 'application/json',
				body: JSON.stringify({ type: 'error', error: { message: 'Internal Error' } })
			})
	);
	await page.getByLabel('Note', { exact: true }).fill('kept');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(
		page.getByText(
			"Couldn't save. Something went wrong on our side and this wasn't saved. Try again in a moment."
		)
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Edit dose', level: 1 })).toBeVisible();
	await expect(page.getByLabel('Note', { exact: true })).toHaveValue('kept');
});
