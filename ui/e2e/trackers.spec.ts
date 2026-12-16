import { expect, test, type Page } from '@playwright/test';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import { addKid, signedInParent } from './hbt';

// The trackers' forms (legacy trackers.spec.ts) against the real API: each case creates, reads back, edits and
// deletes through the pages, so every tracker RPC's request and answer passes through the adapter.

const MS_PER_MINUTE = 60_000;
const rfc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const minute = (offset: number) =>
	rfc(Math.floor(Date.now() / MS_PER_MINUTE) * MS_PER_MINUTE + offset * MS_PER_MINUTE);
// addKid's child lives in UTC (the form's default zone in the harness).
const inUtc = (instant: string) => instantToLocalInput(instant, 'UTC');

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click();
const TIMELINE_DAY = /\/timeline\?from=(\d{4}-\d{2}-\d{2})&to=\1$/;
async function onTimeline(page: Page) {
	await page.waitForURL(TIMELINE_DAY);
	await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
}

// The entry the timeline lists for kind: its edit page's path.
async function entryPath(page: Page, kid: string, kind: string) {
	const link = page.locator(`a[href^="/kids/${kid}/log/${kind}/"]`).first();
	await expect(link).toBeVisible();
	return (await link.getAttribute('href'))!;
}

type Case = {
	kind: string;
	heading: string;
	create: (page: Page) => Promise<void>;
	created: (page: Page) => Promise<void>;
	edit: (page: Page) => Promise<void>;
	edited: (page: Page) => Promise<void>;
};

const SLEEP_START = minute(-120);
const SLEEP_END = minute(-60);
const NURSING_START = minute(-60);
const NURSING_END = minute(-30);
const CASES: Case[] = [
	{
		kind: 'bottles',
		heading: 'Log a bottle',
		create: async (page) => {
			await page.getByRole('checkbox', { name: 'Breast milk' }).check();
			await page.getByRole('checkbox', { name: 'Formula' }).check();
			await field(page, 'Volume').fill('120');
		},
		created: async (page) => {
			await expect(page.getByRole('checkbox', { name: 'Formula' })).toBeChecked();
			await expect(page.getByRole('checkbox', { name: 'Other' })).not.toBeChecked();
			await expect(field(page, 'Volume')).toHaveValue('120');
		},
		edit: (page) => field(page, 'Volume').fill('150'),
		edited: (page) => expect(field(page, 'Volume')).toHaveValue('150')
	},
	{
		kind: 'diapers',
		heading: 'Log a diaper',
		create: (page) => page.getByRole('radio', { name: 'Wet' }).check(),
		created: (page) => expect(page.getByRole('radio', { name: 'Wet' })).toBeChecked(),
		edit: (page) => page.getByRole('radio', { name: 'Both' }).check(),
		edited: (page) => expect(page.getByRole('radio', { name: 'Both' })).toBeChecked()
	},
	{
		kind: 'meals',
		heading: 'Log a meal',
		create: async (page) => {
			await field(page, 'What').fill('Rice');
			await field(page, 'Reaction').fill('liked it');
		},
		created: async (page) => {
			await expect(field(page, 'What')).toHaveValue('Rice');
			await expect(field(page, 'Reaction')).toHaveValue('liked it');
		},
		edit: (page) => field(page, 'What').fill('Pasta'),
		edited: (page) => expect(field(page, 'What')).toHaveValue('Pasta')
	},
	{
		kind: 'pumping',
		heading: 'Log pumping',
		create: async (page) => {
			await field(page, 'Minutes').fill('20');
			await field(page, 'Volume').fill('80');
			await page.getByRole('radio', { name: 'Both' }).check();
		},
		created: async (page) => {
			await expect(field(page, 'Minutes')).toHaveValue('20');
			await expect(page.getByRole('radio', { name: 'Both' })).toBeChecked();
		},
		edit: (page) => field(page, 'Minutes').fill('25'),
		edited: (page) => expect(field(page, 'Minutes')).toHaveValue('25')
	},
	{
		kind: 'sleep',
		heading: 'Log sleep',
		create: async (page) => {
			await field(page, 'Started at').fill(inUtc(SLEEP_START));
			await field(page, 'Ended at').fill(inUtc(SLEEP_END));
		},
		created: (page) => expect(field(page, 'Ended at')).toHaveValue(inUtc(SLEEP_END)),
		edit: (page) => field(page, 'Ended at').fill(inUtc(NURSING_END)),
		edited: (page) => expect(field(page, 'Ended at')).toHaveValue(inUtc(NURSING_END))
	},
	{
		kind: 'nursing',
		heading: 'Log nursing',
		create: async (page) => {
			await field(page, 'Started at').fill(inUtc(NURSING_START));
			await field(page, 'Ended at').fill(inUtc(NURSING_END));
			await field(page, 'Left minutes').fill('10');
			await field(page, 'Right minutes').fill('5');
		},
		created: async (page) => {
			await expect(field(page, 'Left minutes')).toHaveValue('10');
			await expect(field(page, 'Right minutes')).toHaveValue('5');
		},
		edit: (page) => field(page, 'Left minutes').fill('12'),
		edited: (page) => expect(field(page, 'Left minutes')).toHaveValue('12')
	}
];

for (const c of CASES) {
	test(`${c.kind}: create with a note, edit one field, delete`, async ({ page }) => {
		await signedInParent(page);
		const kid = await addKid(page);
		await page.goto(`/kids/${kid.id}/log/${c.kind}`);
		await expect(page.getByRole('heading', { name: c.heading, level: 1 })).toBeVisible();
		await expectAccessible(page);
		await c.create(page);
		await field(page, 'Note').fill('first note');
		await save(page);
		await onTimeline(page);

		const path = await entryPath(page, kid.id, c.kind);
		await page.goto(path);
		await expect(page.getByRole('heading', { name: /^Edit /, level: 1 })).toBeVisible();
		await expect(field(page, 'Note')).toHaveValue('first note');
		await c.created(page);
		await expectAccessible(page);
		await c.edit(page);
		await save(page);
		await onTimeline(page);

		await page.goto(path);
		await expect(field(page, 'Note')).toHaveValue('first note');
		await c.edited(page);
		await page.getByText('Delete this entry', { exact: true }).click();
		await page.getByRole('button', { name: 'Yes, delete this entry' }).click();
		await onTimeline(page);
		await expect(page.locator(`a[href="${path}"]`)).toHaveCount(0);
		expect((await page.goto(path))?.status()).toBe(404);
	});
}

test('a volume is typed in ounces for a parent with that preference, in millilitres otherwise', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/log/bottles`);
	await expect(field(page, 'Volume unit')).toHaveValue('ml');
	await page.getByRole('checkbox', { name: 'Formula' }).check();
	await field(page, 'Volume').fill('120');
	await save(page);
	await onTimeline(page);
	const inMl = await entryPath(page, kid.id, 'bottles');

	await page.goto('/account/profile');
	await page.getByLabel('Volume', { exact: true }).selectOption('floz');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Saved')).toBeVisible();

	await page.goto(`/kids/${kid.id}/log/bottles`);
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
	await expectAccessible(page);
	await page.getByRole('checkbox', { name: 'Formula' }).check();
	await field(page, 'Volume').fill('4.25');
	await save(page);
	await onTimeline(page);
	const links = await page.locator(`a[href^="/kids/${kid.id}/log/bottles/"]`).evaluateAll((as) =>
		as.map((a) => a.getAttribute('href'))
	);
	const inOz = links.find((h) => h !== inMl)!;
	await page.goto(inOz);
	await expect(field(page, 'Volume')).toHaveValue('4.25');
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
	// The 120 ml entry, opened by the ounce parent, shows its ounce column.
	await page.goto(inMl);
	await expect(field(page, 'Volume')).toHaveValue('4.06');
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
});

test('a second sleep timer is refused with a link home; the first one keeps running', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/log/sleep`);
	await save(page);
	await onTimeline(page);
	await page.goto(`/kids/${kid.id}/log/sleep`);
	await save(page);
	const alert = page.getByRole('alert').filter({ hasText: 'A sleep timer is already running' });
	await expect(alert).toBeVisible();
	await expect(alert.getByRole('link')).toHaveAttribute('href', `/kids/${kid.id}`);
	await expectAccessible(page);
	await page.goto(`/kids/${kid.id}`);
	await expect(page.getByRole('heading', { name: 'Running now' })).toBeVisible();
});
