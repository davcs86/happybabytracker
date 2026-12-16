import { expect, test, type Locator, type Page } from '@playwright/test';
import { instantToLocalInput } from '../src/lib/time-zone';
import { asParent, newKid, openSheet, parentSession, postRedirect } from './hbt';

// The "Find a US provider" panel of the add and edit visit sheets (legacy visits-provider.spec.ts) against the real
// API. The harness's API runs without NPI_SEARCH, as the edge does by default: neither sheet offers the panel.

const field = (where: Page | Locator, label: string) => where.getByLabel(label, { exact: true });
const summary = (where: Page | Locator) => where.getByText('Find a US provider', { exact: true });

test('search off: neither sheet offers the panel', async ({ page, browser }) => {
	await asParent(page, await parentSession(browser, 'Ana'));
	const kid = await newKid(page, { name: 'Mia', birthDate: '2026-07-08' });
	const list = `/kids/${kid.id}/visits`;
	const at = new Date(Math.floor(Date.now() / 60_000) * 60_000 + 3 * 86_400_000).toISOString();
	await postRedirect(page, `${list}/new?/save`, {
		starts_at: instantToLocalInput(at, kid.timeZone),
		duration_min: '30',
		kind: 'well_child',
		provider: '',
		location: '',
		note: '',
		provider_npi: '',
		provider_npi_for: ''
	});
	const visit = /href="(\/kids\/[^/]+\/visits\/(?!new")[A-Za-z0-9-]+)"/.exec(
		await (await page.request.get(list)).text()
	)![1];

	const sheet = await openSheet(
		page,
		list,
		(p) => p.getByRole('link', { name: 'Add a visit', exact: true }),
		'Add a visit'
	);
	await expect(field(sheet, 'Doctor or clinic (optional)')).toBeVisible();
	await expect(summary(sheet)).toHaveCount(0);
	await page.goto(`${visit}/edit`);
	await expect(field(page, 'Doctor or clinic (optional)')).toBeVisible();
	await expect(summary(page)).toHaveCount(0);
});
