import { expect, test } from '@playwright/test';
import {
	asParent,
	newKid,
	parentSession,
	postRedirect,
	untilHydrated,
	type ParentSession
} from './hbt';

// What a form saved with the app's savedAs (src/lib/drawer.ts) shows when the save fails: a record gone meanwhile is
// the Not found page, as eed1177's savedAs rendered it; any other failure is the kit's failedSave.

let ana: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
});

// A course with one dose, the dose's edit page open.
async function openDose(page: import('@playwright/test').Page) {
	await asParent(page, ana);
	const kid = await newKid(page);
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
	await page.goto(dose);
	await untilHydrated(page.getByLabel('Note', { exact: true }));
	return dose;
}

test('a record gone under its open form answers the save with the Not found page', async ({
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
