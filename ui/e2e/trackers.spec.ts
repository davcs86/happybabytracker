import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { todayIn } from '../src/lib/format';
import { instantToLocalInput } from '../src/lib/time-zone';
import { expectAccessible } from './accessible';
import {
	addKid,
	daysAgo,
	expectFieldError,
	expectNotFoundPage,
	logEntry,
	openSheet,
	overflows,
	pathOf,
	pageAs,
	parentsTest as test,
	PHONE,
	searchOf,
	setUnits,
	share,
	signedInParent,
	submit,
	untilHydrated,
	type SharedParent
} from './hbt';

// The trackers' forms (legacy trackers.spec.ts) against the real API: each case creates, reads back, edits and
// deletes through the pages, so every tracker RPC's request and answer passes through the adapter.
//
// The legacy tests read the stub's rows and the request bodies it received. Here what was stored is read back through
// the pages: the edit form's fields and hidden originals, and the timeline's rows. That an edit sends only what changed
// is `ui/e2e/unit/server/entry-submit.spec.ts` (sendOnlyChanged); here, that what was not changed reads back as it was.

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
	await page.waitForURL((u) => TIMELINE_DAY.test(u.pathname + searchOf(u)));
	await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
}

// The entry the timeline lists for kind: its edit page's path.
async function entryPath(page: Page, kid: string, kind: string) {
	const link = page.locator(`a[href^="/kids/${kid}/log/${kind}/"]`).first();
	await expect(link).toBeVisible();
	return await pathOf(link);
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
		heading: 'Log solids',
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
	const links = await page
		.locator(`a[href^="/kids/${kid.id}/log/bottles/"]`)
		.evaluateAll((as) => as.map((a) => a.getAttribute('href')));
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

// ---- The rest of the legacy trackers.spec.ts (B9c) ----
//
// Ana, Cleo and Dan are made once per worker (`parentsTest`): a test makes its own child, so no test sees another's entries. A
// test that changes the parent's units makes a parent of its own. Cleo's children are shared with Ana as caregiver
// where a test needs a caregiver; Dan holds no grant.

const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const day = (instant: string, zone = 'UTC') => instantToLocalInput(instant, zone).slice(0, 10);
const logUrl = (kind: string, kid: string) => `/kids/${kid}/log/${kind}`;
const saveAndWait = (page: Page) => submit(page.getByRole('button', { name: 'Save', exact: true }));
const running = (page: Page) => page.getByRole('region', { name: 'Running now' });

/** Logs an entry through the form's plain POST and returns its edit page, found on the day it lands on. */
async function seed(
	page: Page,
	kid: string,
	kind: string,
	fields: Record<string, string | string[]>,
	name?: string | RegExp
) {
	const timeline = await logEntry(page, kid, kind, fields);
	await page.goto(timeline);
	let links = page.locator(`a[href*="/log/${kind}/"]`);
	if (name) links = links.filter({ hasText: name });
	await expect(links.first()).toBeVisible();
	return await pathOf(links.first());
}

/** A running timer's edit page, read from the id its End form carries on the child's home. */
async function runningPath(page: Page, kid: string, kind: 'sleep' | 'nursing' | 'tummy') {
	await page.goto(`/kids/${kid}`);
	const label = { sleep: 'End sleep', nursing: 'End nursing', tummy: 'End tummy time' }[kind];
	const form = running(page)
		.locator('form')
		.filter({ has: page.getByRole('button', { name: label }) });
	const id = await form.locator('input[name="id"]').inputValue();
	return `/kids/${kid}/log/${kind}/${id}`;
}

/** Starts a timer through the form, started minutes ago (on a whole minute), on side for nursing. */
async function startTimer(
	page: Page,
	kid: string,
	kind: 'sleep' | 'nursing' | 'tummy',
	ago: number,
	extra: Record<string, string> = {}
) {
	await logEntry(page, kid, kind, { started_at: inUtc(minute(-ago)), ...extra });
	return runningPath(page, kid, kind);
}

/** Ends the child's running timer from its home, in another tab of the same browser: as someone else would. */
async function endElsewhere(page: Page, kid: string, kind: 'sleep' | 'nursing') {
	const other = await page.context().newPage();
	await other.goto(`/kids/${kid}`);
	await submit(running(other).getByRole('button', { name: `End ${kind}` }));
	await expect(running(other)).toHaveCount(0);
	return other;
}

/** A child of Cleo's that Ana sees as caregiver. */
async function caredKid(browser: Browser, cleo: SharedParent, ana: SharedParent) {
	const page = await pageAs(browser, cleo);
	const kid = await addKid(page);
	await share(page, kid.id, ana.username, 'Caregiver');
	await page.context().close();
	return kid;
}

const timelineLinks = (page: Page, kind: string) => page.locator(`a[href*="/log/${kind}/"]`);

/** How many entries of kind the child's timeline lists over its default seven days. */
async function countOnTimeline(page: Page, kid: string, kind: string) {
	await page.goto(`/kids/${kid}/timeline`);
	await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
	return timelineLinks(page, kind).count();
}

async function deleteEntry(page: Page) {
	await page.getByText('Delete this entry', { exact: true }).click();
	await page.getByRole('button', { name: 'Yes, delete this entry' }).click();
	await onTimeline(page);
}

const hidden = (page: Page, name: string) => page.locator(`input[name="${name}"]`);

// "… keeps the fresh form when the next save finds the API down" needed the stub's outage scenario: the harness's API
// stays up for every test (it stops only for the kit's api-down project). Its result is a 503 that keeps the values
// (`ui/e2e/unit/server/entry-failure.spec.ts` "answers 503 when the API cannot be reached"); listed in docs/test-map.md.
const staleTests = [
	['shows a message and the fresh form', staleNursingEdit],
	['keeps the fresh form when the next save is invalid', staleNursingEditThenInvalid]
] as const;

test.describe('as Ana', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('a time an hour ahead shows the field error and keeps the other values', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id));
		const ahead = inUtc(minute(60));
		await untilHydrated(field(page, 'Time'));
		await field(page, 'Time').fill(ahead);
		await page.getByRole('checkbox', { name: 'Formula' }).check();
		await field(page, 'Volume').fill('100');
		await field(page, 'Note').fill('keep me');
		await save(page);
		await expectFieldError(field(page, 'Time'), 'not in the future');
		await expect(field(page, 'Time')).toHaveValue(ahead);
		await expect(page.getByRole('checkbox', { name: 'Formula' })).toBeChecked();
		await expect(field(page, 'Volume')).toHaveValue('100');
		await expect(field(page, 'Note')).toHaveValue('keep me');
		await expectAccessible(page);

		await field(page, 'Time').fill(inUtc(minute(-5)));
		await save(page);
		await onTimeline(page);
		expect(await countOnTimeline(page, kid.id, 'bottles')).toBe(1);
	});

	test('a bottle needs at least one content, and says so on the boxes', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id));
		await untilHydrated(field(page, 'Volume'));
		await field(page, 'Volume').fill('100');
		await save(page);
		for (const name of ['Breast milk', 'Formula', 'Cow’s milk', 'Other']) {
			await expectFieldError(page.getByRole('checkbox', { name }), 'Choose at least one');
		}
		await expect(field(page, 'Volume')).toHaveValue('100');
		await expectAccessible(page);
	});

	test('a second nursing timer is refused with a link home; the first one keeps running', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('nursing', kid.id));
		await page.getByRole('radio', { name: 'Left' }).check();
		await save(page);
		await onTimeline(page);

		await page.goto(logUrl('nursing', kid.id));
		await page.getByRole('radio', { name: 'Right' }).check();
		await save(page);
		const alert = page.getByRole('alert').filter({ hasText: 'A nursing timer is already running' });
		await expect(alert).toBeVisible();
		await expect(alert.getByRole('link')).toHaveAttribute('href', `/kids/${kid.id}`);
		await expect(page.getByRole('radio', { name: 'Right' })).toBeChecked();
		await expectAccessible(page);
		await page.goto(`/kids/${kid.id}`);
		await expect(running(page).getByRole('listitem')).toHaveCount(1);
		await expect(running(page)).toContainText('Nursing, left since');
	});

	test('a time in the skipped hour of a Madrid night saves an hour later, in the kid zone', async ({
		page
	}) => {
		const kid = await addKid(page, {
			name: 'Leo',
			birthDate: '2026-01-10',
			timeZone: 'Europe/Madrid'
		});
		await page.goto(logUrl('diapers', kid.id));
		await expect(page.getByText('Europe/Madrid')).toBeVisible();
		await untilHydrated(field(page, 'Time'));
		await field(page, 'Time').fill('2026-03-29T02:30');
		await page.getByRole('radio', { name: 'Wet' }).check();
		await save(page);
		await page.waitForURL(/\/timeline\?from=2026-03-29&to=2026-03-29$/);
		await expect(page.getByRole('heading', { name: 'Timeline', level: 1 })).toBeVisible();
		// 01:30 UTC is 03:30 in Madrid once the clocks went forward.
		const row = page.getByRole('link', { name: '03:30 Diaper wet' });
		await expect(row).toBeVisible();
		const path = await pathOf(row);

		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await expect(field(page, 'Time')).toHaveValue('2026-03-29T03:30');
		await field(page, 'Note').fill('after the change');
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(field(page, 'Time')).toHaveValue('2026-03-29T03:30');
		await expect(page.getByRole('radio', { name: 'Wet' })).toBeChecked();
		await expect(field(page, 'Note')).toHaveValue('after the change');
	});

	test('a caregiver can edit and delete an entry', async ({ page, browser, ana, cleo }) => {
		const kid = await caredKid(browser, cleo, ana);
		const path = await seed(page, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await page.getByRole('radio', { name: 'Dirty' }).check();
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(page.getByRole('radio', { name: 'Dirty' })).toBeChecked();
		await deleteEntry(page);
		expect((await page.goto(path))?.status()).toBe(404);
	});

	test('a finished nursing edit keeps the stored seconds unless a side is changed', async ({
		page
	}) => {
		const kid = await addKid(page);
		// Ended from the home, the session's seconds are not whole minutes: an untouched count is kept, not floored.
		const path = await startTimer(page, kid.id, 'nursing', 12, { side: 'left', note: 'seeded' });
		await submit(running(page).getByRole('button', { name: 'End nursing' }));
		await expect(running(page)).toHaveCount(0);
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		const left = Number(await hidden(page, 'left_seconds_original').inputValue());
		expect(left).toBeGreaterThanOrEqual(12 * 60);
		await expect(field(page, 'Left minutes')).toHaveValue(String(Math.floor(left / 60)));
		await expect(field(page, 'Right minutes')).toHaveValue('0');
		await expect(hidden(page, 'right_seconds_original')).toHaveValue('0');
		await expect(page.getByRole('radiogroup', { name: 'Side' })).toHaveCount(0);
		const started = await field(page, 'Started at').inputValue();
		const ended = await field(page, 'Ended at').inputValue();
		await expectAccessible(page);
		await field(page, 'Note').fill('only the note');
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(hidden(page, 'left_seconds_original')).toHaveValue(String(left));
		await expect(field(page, 'Started at')).toHaveValue(started);
		await expect(field(page, 'Ended at')).toHaveValue(ended);
		await expect(field(page, 'Note')).toHaveValue('only the note');

		await untilHydrated(field(page, 'Left minutes'));
		await field(page, 'Left minutes').fill('10');
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(hidden(page, 'left_seconds_original')).toHaveValue('600');
		await expect(hidden(page, 'right_seconds_original')).toHaveValue('0');
		await expect(field(page, 'Note')).toHaveValue('only the note');
	});

	test('a running nursing edit has no minutes and no side; an end time ends it', async ({
		page
	}) => {
		const kid = await addKid(page);
		const startedAt = minute(-20);
		const endedAt = minute(-5);
		const path = await startTimer(page, kid.id, 'nursing', 20, { side: 'right' });
		await page.goto(path);
		await untilHydrated(field(page, 'Ended at'));
		await expect(field(page, 'Started at')).toHaveValue(inUtc(startedAt));
		await expect(page.getByLabel('Left minutes')).toHaveCount(0);
		await expect(page.getByLabel('Right minutes')).toHaveCount(0);
		await expect(page.getByRole('radiogroup', { name: 'Side' })).toHaveCount(0);
		await expect(page.locator('input[name$="_seconds_original"]')).toHaveCount(0);
		await expect(page.getByText(/at most 24 hours/)).toHaveCount(0);
		await expectAccessible(page);
		await field(page, 'Ended at').fill(inUtc(endedAt));
		await save(page);
		await onTimeline(page);
		// The fifteen minutes it ran went to the side it ran on; the side itself is gone once it ended.
		await page.goto(path);
		await expect(field(page, 'Ended at')).toHaveValue(inUtc(endedAt));
		await expect(hidden(page, 'right_seconds_original')).toHaveValue('900');
		await expect(hidden(page, 'left_seconds_original')).toHaveValue('0');
		await expect(page.getByRole('radiogroup', { name: 'Side' })).toHaveCount(0);
	});

	test('a failed save on a running nursing page stays on the running form', async ({ page }) => {
		const kid = await addKid(page);
		const path = await startTimer(page, kid.id, 'nursing', 20, { side: 'right' });
		await page.goto(path);
		await untilHydrated(field(page, 'Ended at'));
		await field(page, 'Ended at').fill(inUtc(minute(60)));
		await save(page);
		await expectFieldError(field(page, 'Ended at'), 'after the start');
		await expect(page.getByLabel('Left minutes')).toHaveCount(0);
		await expect(page.locator('input[name$="_seconds_original"]')).toHaveCount(0);
	});

	test('a timer over 24 hours says how to fix it; an end within 24 hours of the start ends it', async ({
		page
	}) => {
		const kid = await addKid(page);
		const start = minute(-25 * 60);
		const path = await startTimer(page, kid.id, 'sleep', 25 * 60);
		await page.goto(path);
		await untilHydrated(field(page, 'Ended at'));
		await expect(
			page.getByText('A timer can last at most 24 hours; set the end time or delete it')
		).toBeVisible();
		await expectAccessible(page);

		const late = rfc(Date.parse(start) + 30 * MS_PER_HOUR);
		await field(page, 'Ended at').fill(inUtc(late));
		await save(page);
		await expectFieldError(field(page, 'Ended at'), 'after the start');
		await expect(field(page, 'Ended at')).toHaveValue(inUtc(late));

		const ok = rfc(Date.parse(start) + 2 * MS_PER_HOUR);
		await field(page, 'Ended at').fill(inUtc(ok));
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(field(page, 'Ended at')).toHaveValue(inUtc(ok));
	});

	test('a timer under 24 hours shows no such hint', async ({ page }) => {
		const kid = await addKid(page);
		const path = await startTimer(page, kid.id, 'sleep', 60);
		await page.goto(path);
		await expect(field(page, 'Started at')).toBeVisible();
		await expect(page.getByText(/at most 24 hours/)).toHaveCount(0);
	});

	test('a stale entry is the 404 page', async ({ page, browser, cleo }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
		const cleos = await pageAs(browser, cleo);
		const theirKid = await addKid(cleos);
		const others = await seed(cleos, theirKid.id, 'diapers', {
			at: inUtc(minute(-10)),
			kind: 'wet'
		});
		await cleos.context().close();
		const entryId = path.split('/').at(-1)!;

		const unknown = await expectNotFoundPage(page, `${logUrl('diapers', kid.id)}/e-000000009999`);
		// Another kid's entry, another tracker's entry and a name that is no tracker look the same.
		expect(await expectNotFoundPage(page, others)).toBe(unknown);
		expect(await expectNotFoundPage(page, `${logUrl('bottles', kid.id)}/${entryId}`)).toBe(unknown);
		expect(await expectNotFoundPage(page, logUrl('growth', kid.id))).toBe(unknown);
	});

	// The second half of the legacy test: a save that finds the entry gone is the 404 page (B9c-2's savedAs 404 fix to
	// ui/src/lib/drawer.ts, as eed1177's savedAs did).
	test('a stale entry is the 404 page when it vanishes under an open form', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		const other = await page.context().newPage();
		await other.goto(path);
		await deleteEntry(other);
		await other.close();
		await save(page);
		await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
	});

	test('the Symptoms tile of a kid over 24 months opens the symptom form, not another', async ({
		page
	}) => {
		const kid = await addKid(page, { name: 'Leo', birthDate: daysAgo(800) });
		await openSheet(
			page,
			`/kids/${kid.id}`,
			(p) => p.getByRole('link', { name: 'Symptoms', exact: true }),
			'Log a symptom'
		);
		await expect(page).toHaveURL(`/kids/${kid.id}/log/symptoms`);
		await expect(field(page, 'Symptom')).toBeVisible();
		await expect(field(page, 'Left minutes')).toHaveCount(0);
		await expectAccessible(page);
	});

	for (const kind of ['sleep', 'nursing'] as const) {
		test(`${kind}: clearing the end of a finished session is refused on the field`, async ({
			page
		}) => {
			const kid = await addKid(page);
			const body: Record<string, string> =
				kind === 'sleep'
					? { started_at: inUtc(NURSING_START), ended_at: inUtc(NURSING_END) }
					: {
							started_at: inUtc(NURSING_START),
							ended_at: inUtc(NURSING_END),
							left_minutes: '10',
							right_minutes: '0'
						};
			const path = await seed(page, kid.id, kind, body);
			await page.goto(path);
			await untilHydrated(field(page, 'Ended at'));
			await field(page, 'Ended at').fill('');
			await save(page);
			await expectFieldError(field(page, 'Ended at'), 'A finished session cannot be re-opened');
			await expectAccessible(page);
			await page.goto(path);
			await expect(field(page, 'Ended at')).toHaveValue(inUtc(NURSING_END));
		});
	}

	test('a side ticked next to an end time is refused on the side', async ({ page }) => {
		const kid = await addKid(page);
		await finishedWithASide(page, kid.id);
		await expectAccessible(page);
		expect(await countOnTimeline(page, kid.id, 'nursing')).toBe(0);
	});

	test('a volume out of range says the range, on the amount and its unit', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id));
		await page.getByRole('checkbox', { name: 'Formula' }).check();
		await field(page, 'Volume').fill('1001');
		await save(page);
		await expectFieldError(field(page, 'Volume'), 'Enter from 1 to 1000 ml');
		await expect(field(page, 'Volume unit')).toHaveAttribute('aria-invalid', 'true');
		await expectAccessible(page);
	});

	for (const [name, run] of staleTests) {
		test(`a nursing edit opened while the timer ran ${name}`, async ({ page }) => {
			await run(page, true);
		});
	}

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		for (const [name, run] of staleTests) {
			test(`a nursing edit opened while the timer ran ${name}`, async ({ page }) => {
				await run(page, false);
			});
		}

		test('a bottle with two contents posts plainly and redirects 303 to its day', async ({
			page
		}) => {
			const kid = await addKid(page);
			await page.goto(logUrl('bottles', kid.id));
			await page.getByRole('checkbox', { name: 'Breast milk' }).check();
			await page.getByRole('checkbox', { name: 'Formula' }).check();
			await field(page, 'Volume').fill('90');
			await field(page, 'Note').fill('no script');
			const landed = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/timeline'));
			await save(page);
			const hop = await (await landed).request().redirectedFrom()?.response();
			const today = todayIn('UTC');
			expect(hop?.status()).toBe(303);
			expect(hop?.headers()['location']).toBe(
				`/kids/${kid.id}/timeline?from=${today}&to=${today}&saved=Entry+added`
			);
			await expect(page.getByText(/Bottle 90 ml, breast milk \+ formula/)).toBeVisible();
			await expect(page.getByText('no script')).toBeVisible();
		});

		test('a side ticked next to an end time is refused on the side', async ({ page }) => {
			const kid = await addKid(page);
			await finishedWithASide(page, kid.id);
			expect(await countOnTimeline(page, kid.id, 'nursing')).toBe(0);
		});

		test('a field error keeps the typed values', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('meals', kid.id));
			await field(page, 'Note').fill('kept');
			await save(page);
			await expectFieldError(field(page, 'What'), 'Enter what was eaten');
			await expect(field(page, 'Note')).toHaveValue('kept');
		});

		test('delete takes the opened details and a second confirming post', async ({ page }) => {
			const kid = await addKid(page);
			const path = await seed(page, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
			await page.goto(path);
			await expect(page.getByRole('button', { name: 'Yes, delete this entry' })).toBeHidden();
			await deleteEntry(page);
			expect((await page.goto(path))?.status()).toBe(404);
		});
	});
});

test.describe('as Cleo', () => {
	test.use({ storageState: async ({ cleo }, use) => use(cleo.state) });

	test('a guardian can edit and delete an entry', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await page.getByRole('radio', { name: 'Dirty' }).check();
		await save(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(page.getByRole('radio', { name: 'Dirty' })).toBeChecked();
		await deleteEntry(page);
		expect((await page.goto(path))?.status()).toBe(404);
	});
});

test.describe('as Dan', () => {
	test.use({ storageState: async ({ dan }, use) => use(dan.state) });

	test('a parent without a grant gets the same 404 page for the log and the entry', async ({
		page,
		browser,
		ana
	}) => {
		const anas = await pageAs(browser, ana);
		const kid = await addKid(anas);
		const path = await seed(anas, kid.id, 'diapers', { at: inUtc(minute(-10)), kind: 'wet' });
		await anas.context().close();
		const unknown = await expectNotFoundPage(page, logUrl('diapers', 'k-unknown'));
		expect(await expectNotFoundPage(page, logUrl('diapers', kid.id))).toBe(unknown);
		expect(await expectNotFoundPage(page, path)).toBe(unknown);
	});
});

async function finishedWithASide(page: Page, kid: string) {
	await page.goto(logUrl('nursing', kid));
	await page.getByRole('radio', { name: 'Left' }).check();
	await field(page, 'Started at').fill(inUtc(NURSING_START));
	await field(page, 'Ended at').fill(inUtc(NURSING_END));
	await field(page, 'Left minutes').fill('10');
	await save(page);
	await expectFieldError(
		page.getByRole('radiogroup', { name: 'Side' }),
		'A finished session has no side; clear the side or the end'
	);
	await expect(field(page, 'Ended at')).toHaveValue(inUtc(NURSING_END));
	await expect(field(page, 'Left minutes')).toHaveValue('10');
}

// The timer is ended elsewhere between the page loading and the save; the page then shows the finished form, with what
// the API stored once it ended (read on the other tab).
async function openStaleNursingEdit(page: Page, scripted: boolean) {
	const kid = await addKid(page);
	const path = await startTimer(page, kid.id, 'nursing', 20, { side: 'right' });
	await page.goto(path);
	if (scripted) await untilHydrated(field(page, 'Note'));
	await expect(page.getByLabel('Left minutes')).toHaveCount(0);
	const other = await endElsewhere(page, kid.id, 'nursing');
	await other.goto(path);
	const right = Number(await hidden(other, 'right_seconds_original').inputValue());
	const ended = await field(other, 'Ended at').inputValue();

	await field(page, 'Note').fill('typed while running');
	await save(page);
	const message = page.getByRole('alert').filter({ hasText: 'This timer has ended' });
	await expect(message).toHaveText('This timer has ended; check the times and save again');
	await expectFreshForm(page, right);
	await expect(field(page, 'Ended at')).toHaveValue(ended);
	await expect(field(page, 'Note')).toHaveValue('');
	// Nothing was written: the stored note is still empty.
	await other.reload();
	await expect(field(other, 'Note')).toHaveValue('');
	await other.close();
	return { path, right };
}

// The finished form: floored minutes, and the stored seconds as the hidden originals.
async function expectFreshForm(page: Page, right: number) {
	await expect(field(page, 'Left minutes')).toBeVisible();
	await expect(hidden(page, 'left_seconds_original')).toHaveValue('0');
	await expect(hidden(page, 'right_seconds_original')).toHaveValue(String(right));
	await expect(field(page, 'Right minutes')).toHaveValue(String(Math.floor(right / 60)));
}

async function expectStored(page: Page, path: string, right: number, note: string) {
	await page.goto(path);
	await expect(hidden(page, 'right_seconds_original')).toHaveValue(String(right));
	await expect(field(page, 'Note')).toHaveValue(note);
}

async function staleNursingEdit(page: Page, scripted: boolean) {
	const { path, right } = await openStaleNursingEdit(page, scripted);
	await field(page, 'Note').fill('after the end');
	await save(page);
	await onTimeline(page);
	await expectStored(page, path, right, 'after the end');
}

// Later failures keep the finished form: the field error needs its minutes input.
async function staleNursingEditThenInvalid(page: Page, scripted: boolean) {
	const { path, right } = await openStaleNursingEdit(page, scripted);
	await field(page, 'Left minutes').fill('abc');
	await save(page);
	await expectFieldError(field(page, 'Left minutes'), 'whole minutes');
	await expectFreshForm(page, right);
	await expect(page.getByText('This timer has ended')).toHaveCount(0);

	await field(page, 'Left minutes').fill('0');
	await field(page, 'Note').fill('fixed');
	await save(page);
	await onTimeline(page);
	await expectStored(page, path, right, 'fixed');
}

// ---- The units: each test makes a parent of its own, whose units it changes ----

test('editing only the note sends no volume and no time; an edited amount sends the volume', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await setUnits(page, { Volume: 'fl oz' });
	const at = inUtc(minute(-10));
	const path = await seed(page, kid.id, 'bottles', {
		at,
		contents: ['formula'],
		volume: '4.25',
		volume_unit: 'floz'
	});
	await setUnits(page, { Volume: 'ml' });
	await page.goto(path);
	await untilHydrated(field(page, 'Note'));
	await expect(field(page, 'Volume')).toHaveValue('126');
	await field(page, 'Note').fill('only the note');
	await save(page);
	await onTimeline(page);
	await page.goto(path);
	await expect(field(page, 'Time')).toHaveValue(at);
	await expect(page.getByRole('checkbox', { name: 'Formula' })).toBeChecked();
	// Sent again as 126 ml, the bottle would read 4.26 fl oz: the ounces typed are kept.
	await setUnits(page, { Volume: 'fl oz' });
	await page.goto(path);
	await expect(field(page, 'Volume')).toHaveValue('4.25');
	await setUnits(page, { Volume: 'ml' });

	await page.goto(path);
	await untilHydrated(field(page, 'Volume'));
	await field(page, 'Volume').fill('130');
	await save(page);
	await onTimeline(page);
	await page.goto(path);
	await expect(field(page, 'Volume')).toHaveValue('130');
	await expect(field(page, 'Volume unit')).toHaveValue('ml');
	await expect(field(page, 'Note')).toHaveValue('only the note');
});

// ---- The advanced bottle: a volume per source. Every save waits for its response ----

const ADVANCED = '?advanced=1';
/** Opens a tile's sheet from the child's Home, at a phone's width. */
async function openTile(page: Page, kid: string, tile: string, title: string) {
	await page.setViewportSize(PHONE);
	await page.goto(`/kids/${kid}`);
	await page.waitForLoadState('networkidle');
	const link = page.getByRole('region', { name: 'Quick log' }).getByRole('link', { name: tile });
	await link.click();
	const sheet = page.getByRole('dialog', { name: title });
	await expect(sheet).toBeVisible();
	return sheet;
}

test.describe('the head of a log sheet', () => {
	const top = async (l: Locator) => (await l.boundingBox())!.y;

	for (const [tile, title, link] of [
		['Bottle', 'Log a bottle', 'Advanced: volume per source'],
		['Diaper', 'Log a diaper', null]
	] as const) {
		test(`${title}: the first field starts ${link ? 112 : 82} px under the title`, async ({
			page
		}) => {
			await signedInParent(page);
			const kid = await addKid(page);
			const sheet = await openTile(page, kid.id, tile, title);
			const head = await top(sheet.locator('[data-slot="sheet-header"]'));
			const first = sheet.locator('label').filter({ hasText: /^\s*Time\s*$/ });
			expect(Math.abs((await top(first)) - head - (link ? 112 : 82))).toBeLessThanOrEqual(2);
			if (link) {
				expect((await sheet.getByRole('link', { name: link }).boundingBox())!.height).toBe(44);
				await sheet.getByRole('link', { name: link }).click();
				await expect(sheet.getByRole('link', { name: 'Use one total' })).toBeVisible();
				expect(
					(await sheet.getByRole('link', { name: 'Use one total' }).boundingBox())!.height
				).toBe(44);
			}
			await expectAccessible(page);
		});
	}
});

test('the message after a log says what was logged', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	const said = async (sheet: Locator, message: string) => {
		await sheet.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(
			page.locator('[data-sonner-toast]').getByText(message, { exact: true })
		).toBeVisible();
		await expect(sheet).toHaveCount(0);
	};
	const bottle = await openTile(page, kid.id, 'Bottle', 'Log a bottle');
	await bottle.getByRole('checkbox', { name: 'Formula' }).check();
	await bottle.getByLabel('Volume', { exact: true }).fill('120');
	await said(bottle, 'Bottle logged · 120 ml');
	const diaper = await openTile(page, kid.id, 'Diaper', 'Log a diaper');
	await diaper.getByRole('radio', { name: 'Wet' }).check();
	await said(diaper, 'Diaper logged · wet');
	const solids = await openTile(page, kid.id, 'Solids', 'Log solids');
	await solids.getByLabel('What', { exact: true }).fill('banana');
	await said(solids, 'Solids logged · banana');
});

const SIMPLE_LINK = 'Advanced: volume per source';
const ONE_TOTAL = 'Use one total';
const SOURCES_HINT = 'Saving one total replaces the volumes per source';
const SOURCE_MESSAGE = 'Enter a volume for each source you ticked';
const CONTENTS = ['Breast milk', 'Formula', 'Cow’s milk', 'Other'];
const box = (page: Page, name: string) => page.getByRole('checkbox', { name, exact: true });

/** A bottle of breast milk 60 and formula 90 ml, typed per source. */
const sourced = (more: Record<string, string | string[]> = {}) => ({
	at: inUtc(minute(-10)),
	advanced: '1',
	contents: ['breast_milk', 'formula'],
	volume_unit: 'ml',
	sources_breast_milk: '60',
	sources_formula: '90',
	...more
});

test.describe('the advanced bottle form', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('the simple form is unchanged and offers the advanced one', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id));
		await expect(field(page, 'Volume')).toBeVisible();
		await expect(field(page, 'Volume unit')).toHaveValue('ml');
		await expect(page.getByRole('checkbox')).toHaveCount(4);
		await expect(page.getByText(/^Total:/)).toHaveCount(0);
		await expect(page.getByText(SOURCES_HINT)).toHaveCount(0);
		await expect(page.locator('input[name="advanced"]')).toHaveCount(0);
		await expectAccessible(page);
		await page.getByRole('link', { name: SIMPLE_LINK }).click();
		await expect(page).toHaveURL(new RegExp(`/log/bottles\\${ADVANCED}$`));
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
	});

	test('?advanced=1 shows a volume input beside each ticked box', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await expect(page.getByRole('heading', { name: 'Log a bottle', level: 1 })).toBeVisible();
		await expect(field(page, 'Volume unit')).toBeVisible();
		await expect(field(page, 'Volume')).toHaveCount(0);
		await expect(page.getByText('Total: 0 ml')).toBeVisible();
		await expectAccessible(page);
		await untilHydrated(box(page, 'Formula'), 'checked');
		for (const name of CONTENTS) {
			await expect(field(page, `${name} volume`)).toBeHidden();
			await box(page, name).check();
			await expect(field(page, `${name} volume`)).toBeVisible();
		}
		await expectAccessible(page);
		await box(page, 'Formula').uncheck();
		await expect(field(page, 'Formula volume')).toBeHidden();
	});

	test('a breast milk 60 and formula 90 bottle is one 150 ml bottle with its sources', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await box(page, 'Breast milk').check();
		await box(page, 'Formula').check();
		await field(page, 'Breast milk volume').fill('60');
		await field(page, 'Formula volume').fill('90');
		await saveAndWait(page);
		await onTimeline(page);
		const row = page.getByRole('link', { name: /Bottle 150 ml, breast milk \+ formula/ });
		await expect(row).toBeVisible();
		const path = await pathOf(row);

		await page.goto(path);
		await untilHydrated(field(page, 'Formula volume'));
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expect(field(page, 'Breast milk volume')).toHaveValue('60');
		await expect(field(page, 'Formula volume')).toHaveValue('90');
		await expect(field(page, 'Cow’s milk volume')).toBeHidden();
		await expect(box(page, 'Other')).not.toBeChecked();
		await expect(page.getByText('Total: 150 ml')).toBeVisible();
		await expectAccessible(page);

		await field(page, 'Formula volume').fill('95');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByText(/Bottle 155 ml, breast milk \+ formula/)).toBeVisible();
		await page.goto(path);
		await expect(field(page, 'Breast milk volume')).toHaveValue('60');
		await expect(field(page, 'Formula volume')).toHaveValue('95');
	});

	test('editing only the note of an advanced bottle sends neither sources nor volume', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'bottles', sourced());
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await field(page, 'Note').fill('only the note');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByText(/Bottle 150 ml, breast milk \+ formula/)).toBeVisible();
		await page.goto(path);
		await expect(field(page, 'Breast milk volume')).toHaveValue('60');
		await expect(field(page, 'Formula volume')).toHaveValue('90');
		await expect(page.getByText('Total: 150 ml')).toBeVisible();
	});

	test('a ticked source with a blank volume shows the message and keeps what was typed', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await box(page, 'Breast milk').check();
		await box(page, 'Formula').check();
		await field(page, 'Breast milk volume').fill('60');
		await field(page, 'Note').fill('keep me');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Formula volume'), SOURCE_MESSAGE);
		await expectFieldError(field(page, 'Breast milk volume'), SOURCE_MESSAGE);
		await expect(page.getByRole('alert').filter({ hasText: SOURCE_MESSAGE })).toHaveCount(1);
		await expect(field(page, 'Breast milk volume')).toHaveValue('60');
		await expect(box(page, 'Formula')).toBeChecked();
		await expect(field(page, 'Note')).toHaveValue('keep me');
		await expect(page.getByText('Total: 60 ml')).toBeVisible();
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expectAccessible(page);

		await field(page, 'Formula volume').fill('30');
		await saveAndWait(page);
		await onTimeline(page);
		expect(await countOnTimeline(page, kid.id, 'bottles')).toBe(1);
	});

	test('a total over the range is refused on the sources, keeping the values', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await box(page, 'Breast milk').check();
		await box(page, 'Formula').check();
		await field(page, 'Breast milk volume').fill('600');
		await field(page, 'Formula volume').fill('600');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Formula volume'), 'The total must be from 1 to 1000 ml');
		await expect(page.getByText('Total: 1200 ml')).toBeVisible();
		await expect(field(page, 'Breast milk volume')).toHaveValue('600');
		await expectAccessible(page);
		expect(await countOnTimeline(page, kid.id, 'bottles')).toBe(0);
	});

	test('no box ticked is refused on the boxes, as in the simple form', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await saveAndWait(page);
		for (const name of CONTENTS) {
			await expectFieldError(box(page, name), 'Choose at least one');
		}
		await expectAccessible(page);
	});

	test('"Use one total" over an advanced bottle saves a plain bottle and the sources are gone', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'bottles', sourced());
		await page.goto(path);
		await page.getByRole('link', { name: ONE_TOTAL }).click();
		await expect(page).toHaveURL(new RegExp(`${path}\\?advanced=0$`));
		await expect(field(page, 'Volume')).toHaveValue('150');
		await expect(field(page, 'Breast milk volume')).toHaveCount(0);
		await expect(page.getByText(SOURCES_HINT)).toBeVisible();
		// The hidden original is what makes an untouched total replace the sources.
		await expect(hidden(page, 'sources_original')).toHaveValue('breast_milk,formula');
		await expectAccessible(page);
		await saveAndWait(page);
		await onTimeline(page);

		await page.goto(path);
		await expect(page.getByRole('link', { name: SIMPLE_LINK })).toBeVisible();
		await expect(field(page, 'Volume')).toHaveValue('150');
		await expect(page.getByText(SOURCES_HINT)).toHaveCount(0);
	});

	test('the simple form over an advanced bottle sends the changed total', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'bottles', sourced());
		await page.goto(path + '?advanced=0');
		await untilHydrated(field(page, 'Volume'));
		await field(page, 'Volume').fill('140');
		await saveAndWait(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(page.getByRole('link', { name: SIMPLE_LINK })).toBeVisible();
		await expect(field(page, 'Volume')).toHaveValue('140');
		await expect(box(page, 'Breast milk')).toBeChecked();
		await expect(box(page, 'Formula')).toBeChecked();
	});

	test('a bottle created simple opens simple, and can be opened advanced', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'bottles', {
			at: inUtc(minute(-10)),
			contents: ['breast_milk', 'formula'],
			volume: '120',
			volume_unit: 'ml'
		});
		await page.goto(path);
		await expect(field(page, 'Volume')).toHaveValue('120');
		await expect(field(page, 'Breast milk volume')).toHaveCount(0);
		await expect(page.getByText(SOURCES_HINT)).toHaveCount(0);
		await page.getByRole('link', { name: SIMPLE_LINK }).click();
		await untilHydrated(field(page, 'Breast milk volume'));
		await expect(page).toHaveURL(new RegExp(`${path}\\${ADVANCED}$`));
		await expect(box(page, 'Formula')).toBeChecked();
		await expect(field(page, 'Formula volume')).toHaveValue('');
		await expect(page.getByText('Total: 0 ml')).toBeVisible();
		await field(page, 'Breast milk volume').fill('50');
		await field(page, 'Formula volume').fill('70');
		await saveAndWait(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(field(page, 'Breast milk volume')).toHaveValue('50');
		await expect(field(page, 'Formula volume')).toHaveValue('70');
		await expect(page.getByText('Total: 120 ml')).toBeVisible();
	});

	test('a caregiver can log an advanced bottle', async ({ page, browser, ana, cleo }) => {
		const kid = await caredKid(browser, cleo, ana);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await box(page, 'Formula').check();
		await field(page, 'Formula volume').fill('80');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByText(/Bottle 80 ml, formula/)).toBeVisible();
	});

	test('a failed save over a bottle with sources stays advanced and keeps the values', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'bottles', sourced());
		await page.goto(path);
		await untilHydrated(field(page, 'Breast milk volume'));
		await box(page, 'Other').check();
		await saveAndWait(page);
		await expectFieldError(field(page, 'Other volume'), SOURCE_MESSAGE);
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expect(field(page, 'Breast milk volume')).toHaveValue('60');
		await expect(field(page, 'Formula volume')).toHaveValue('90');
		await expect(field(page, 'Volume')).toHaveCount(0);

		await field(page, 'Other volume').fill('30');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByText(/Bottle 180 ml/)).toBeVisible();
		await page.goto(path);
		await expect(field(page, 'Other volume')).toHaveValue('30');
	});

	test('a source typed and then unticked is not sent', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('bottles', kid.id) + ADVANCED);
		await box(page, 'Formula').check();
		await box(page, 'Other').check();
		await field(page, 'Formula volume').fill('90');
		await field(page, 'Other volume').fill('30');
		await box(page, 'Other').uncheck();
		await saveAndWait(page);
		await onTimeline(page);
		const row = page.getByRole('link', { name: /Bottle 90 ml, formula/ });
		await expect(row).toBeVisible();
		await page.goto(await pathOf(row));
		await expect(box(page, 'Formula')).toBeChecked();
		await expect(box(page, 'Other')).not.toBeChecked();
		await expect(field(page, 'Formula volume')).toHaveValue('90');
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long note does not overflow the page at phone width', async ({ page }) => {
			const kid = await addKid(page);
			const path = await seed(
				page,
				kid.id,
				'bottles',
				sourced({
					contents: ['breast_milk', 'formula', 'cow_milk', 'other'],
					sources_cow_milk: '20',
					sources_other: '10',
					note: 'n'.repeat(200)
				})
			);
			await page.goto(path);
			await expect(page.getByText('Total: 180 ml')).toBeVisible();
			expect(await overflows(page)).toBe(false);
			await page.goto(logUrl('bottles', kid.id) + ADVANCED);
			await untilHydrated(box(page, 'Formula'), 'checked');
			for (const name of CONTENTS) await box(page, name).check();
			await field(page, 'Note').fill('n'.repeat(200));
			expect(await overflows(page)).toBe(false);
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('create, fail on a blank source, fix it, then edit', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('bottles', kid.id));
			await page.getByRole('link', { name: SIMPLE_LINK }).click();
			await expect(page).toHaveURL(new RegExp(`\\${ADVANCED}$`));
			await box(page, 'Breast milk').check();
			await box(page, 'Formula').check();
			await field(page, 'Breast milk volume').fill('60');
			await field(page, 'Note').fill('no script');
			await saveAndWait(page);
			await expectFieldError(field(page, 'Formula volume'), SOURCE_MESSAGE);
			await expect(field(page, 'Breast milk volume')).toHaveValue('60');
			await expect(field(page, 'Note')).toHaveValue('no script');
			await expect(page.getByText('Total: 60 ml')).toBeVisible();

			await field(page, 'Formula volume').fill('90');
			await saveAndWait(page);
			await onTimeline(page);
			const row = page.getByRole('link', { name: /Bottle 150 ml, breast milk \+ formula/ });
			await expect(row).toBeVisible();
			const path = await pathOf(row);

			await page.goto(path);
			await expect(field(page, 'Formula volume')).toHaveValue('90');
			await expect(page.getByText('Total: 150 ml')).toBeVisible();
			await field(page, 'Formula volume').fill('100');
			await saveAndWait(page);
			await onTimeline(page);
			await page.goto(path);
			await expect(field(page, 'Breast milk volume')).toHaveValue('60');
			await expect(field(page, 'Formula volume')).toHaveValue('100');

			await page.getByRole('link', { name: ONE_TOTAL }).click();
			await expect(field(page, 'Volume')).toHaveValue('160');
			await saveAndWait(page);
			await onTimeline(page);
			await page.goto(path);
			await expect(page.getByRole('link', { name: SIMPLE_LINK })).toBeVisible();
			await expect(field(page, 'Volume')).toHaveValue('160');
		});

		test('a failed simple save over an advanced bottle stays simple and keeps the hint', async ({
			page
		}) => {
			const kid = await addKid(page);
			const path = await seed(page, kid.id, 'bottles', sourced());
			await page.goto(path + '?advanced=0');
			await field(page, 'Volume').fill('');
			await saveAndWait(page);
			// The post went to ?/save: the query string is gone, the form must not turn advanced.
			await expectFieldError(field(page, 'Volume'), 'Enter a volume');
			await expect(field(page, 'Breast milk volume')).toHaveCount(0);
			await expect(page.getByText(SOURCES_HINT)).toBeVisible();
			await expect(page.getByRole('link', { name: SIMPLE_LINK })).toBeVisible();

			await field(page, 'Volume').fill('140');
			await saveAndWait(page);
			await onTimeline(page);
			await page.goto(path);
			await expect(page.getByRole('link', { name: SIMPLE_LINK })).toBeVisible();
			await expect(field(page, 'Volume')).toHaveValue('140');
		});

		test('the link back to one total works from a failed post', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('bottles', kid.id) + ADVANCED);
			await box(page, 'Formula').check();
			await saveAndWait(page);
			await expectFieldError(field(page, 'Formula volume'), SOURCE_MESSAGE);
			await page.getByRole('link', { name: ONE_TOTAL }).click();
			await expect(field(page, 'Volume')).toBeVisible();
			await expect(field(page, 'Formula volume')).toHaveCount(0);
		});
	});
});

test('a parent with fl oz types fl oz per source and reads them back exactly', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await setUnits(page, { Volume: 'fl oz' });
	await page.goto(logUrl('bottles', kid.id) + ADVANCED);
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
	await untilHydrated(box(page, 'Formula'), 'checked');
	await box(page, 'Formula').check();
	await box(page, 'Other').check();
	await field(page, 'Formula volume').fill('2,5');
	await field(page, 'Other volume').fill('3.25');
	await saveAndWait(page);
	await onTimeline(page);
	const row = page.getByRole('link', { name: /Bottle 5\.75 fl oz/ });
	await expect(row).toBeVisible();
	await page.goto(await pathOf(row));
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
	await expect(field(page, 'Formula volume')).toHaveValue('2.5');
	await expect(field(page, 'Other volume')).toHaveValue('3.25');
	await expect(page.getByText('Total: 5.75 fl oz')).toBeVisible();
});

// ---- The nursing weigh-ins ----

const WEIGH_LINK = 'Advanced: weigh before and after';
const HIDE_LINK = 'Hide weigh-ins';
const BEFORE = 'Weight before';
const AFTER = 'Weight after';
const SCALE_HINT =
	'In your weight unit. These weights stay with this session; they are not added to growth. A single-feed reading from a home scale can be off by several grams.';
const BASIS =
	'The volume assumes about 1.03 g per ml, an approximation in the range commonly used (1.0–1.03 g/ml); not measured. A single-feed reading from a home scale can be off by several grams.';
const JUDGEMENT = /good|low|enough|concern|normal/i;

const weight = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const kilograms = (page: Page, name: string) => weight(page, name).getByLabel('Kilograms');

/** A finished session ten and five minutes a side, weighed in kilograms. */
const weighed = (before: string, after: string, more: Record<string, string> = {}) => ({
	started_at: inUtc(NURSING_START),
	ended_at: inUtc(NURSING_END),
	left_minutes: '10',
	right_minutes: '5',
	advanced: '1',
	weight_before_unit: 'kg',
	weight_before_kg: before,
	weight_after_unit: 'kg',
	weight_after_kg: after,
	...more
});

// A finished session on the create page with its weigh-ins open, the minutes typed.
async function logFinished(page: Page, kid: string, before: string, after: string) {
	await page.goto(logUrl('nursing', kid) + ADVANCED);
	await untilHydrated(field(page, 'Started at'));
	await field(page, 'Started at').fill(inUtc(NURSING_START));
	await field(page, 'Ended at').fill(inUtc(NURSING_END));
	await field(page, 'Left minutes').fill('10');
	await field(page, 'Right minutes').fill('5');
	if (before) await kilograms(page, BEFORE).fill(before);
	if (after) await kilograms(page, AFTER).fill(after);
	await saveAndWait(page);
	await onTimeline(page);
	const row = page.getByRole('link', { name: /Nursing L 10 min · R 5 min/ });
	await expect(row).toBeVisible();
	return await pathOf(row);
}

test.describe('the nursing weigh-ins', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('the simple form is unchanged and offers the weigh-ins', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('nursing', kid.id));
		await expect(page.getByRole('group', { name: BEFORE })).toHaveCount(0);
		await expect(page.locator('input[name="advanced"]')).toHaveCount(0);
		await expectAccessible(page);
		await page.getByRole('link', { name: WEIGH_LINK }).click();
		await expect(page).toHaveURL(new RegExp(`/log/nursing\\${ADVANCED}$`));
		await expect(page.getByRole('link', { name: HIDE_LINK })).toBeVisible();
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toHaveCount(0);
	});

	test('each weight shows the inputs of its unit, with the hint under both', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('nursing', kid.id) + ADVANCED);
		await expect(weight(page, BEFORE)).toBeVisible();
		await expect(weight(page, AFTER)).toBeVisible();
		await expect(field(page, 'Weight before unit')).toHaveValue('kg');
		await expect(kilograms(page, BEFORE)).toBeVisible();
		await expect(weight(page, BEFORE).getByLabel('Pounds')).toBeHidden();
		await expect(page.getByText(SCALE_HINT, { exact: true })).toBeVisible();
		await expect(page.getByText(/Weight gain|No estimate/)).toHaveCount(0);
		await expectAccessible(page);
		await untilHydrated(field(page, 'Started at'));
		await field(page, 'Weight before unit').selectOption('lb');
		await expect(weight(page, BEFORE).getByLabel('Pounds')).toBeVisible();
		await expect(weight(page, BEFORE).getByLabel('Ounces')).toBeVisible();
		await expect(kilograms(page, BEFORE)).toBeHidden();
		await expect(kilograms(page, AFTER)).toBeVisible();
		await expectAccessible(page);
	});

	test('a finished session weighed 3.4 and 3.46 kg shows its estimate on the timeline and the edit page', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await logFinished(page, kid.id, '3.4', '3.46');
		await expect(page.getByRole('link', { name: /Nursing L 10 min · R 5 min/ })).toContainText(
			'weight gain 60 g, about 58 ml'
		);

		await page.goto(path);
		await expect(page.getByRole('link', { name: HIDE_LINK })).toBeVisible();
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('3.46');
		await expect(
			page.getByText(`Weight gain 60 g, about 58 ml. ${BASIS}`, { exact: true })
		).toBeVisible();
		await expect(page.locator('main')).not.toContainText(JUDGEMENT);
		await expectAccessible(page);
	});

	test('an after weight below the before weight is stored with no estimate and no message', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await logFinished(page, kid.id, '3.4', '3.3');
		await expect(page.getByRole('link', { name: /Nursing L 10 min/ })).not.toContainText('weight');
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('3.3');
		await expect(page.getByText('No estimate', { exact: true })).toBeVisible();
		await expect(page.getByText(/Weight gain|The volume assumes/)).toHaveCount(0);
		await expect(page.getByRole('alert')).toHaveCount(0);
		await expect(page.locator('main')).not.toContainText(JUDGEMENT);
		await expectAccessible(page);
	});

	test('a before weight alone shows no estimate paragraph', async ({ page }) => {
		const kid = await addKid(page);
		const path = await logFinished(page, kid.id, '3.4', '');
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('');
		await expect(page.getByText(/Weight gain|No estimate|The volume assumes/)).toHaveCount(0);
	});

	test('clearing a weight sends null for it, removes it, and drops the estimate', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await logFinished(page, kid.id, '3.4', '3.46');
		await page.goto(path);
		await untilHydrated(kilograms(page, AFTER));
		await kilograms(page, AFTER).fill('');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByRole('link', { name: /Nursing L 10 min/ })).not.toContainText('weight');
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('');
		await expect(page.getByText(/Weight gain|No estimate/)).toHaveCount(0);
	});

	test('hiding the weigh-ins keeps the stored weights', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'nursing', weighed('3.4', '3.46'));
		await page.goto(path);
		await page.getByRole('link', { name: HIDE_LINK }).click();
		await untilHydrated(field(page, 'Note'));
		await expect(page.getByRole('link', { name: WEIGH_LINK })).toBeVisible();
		await expect(page.getByRole('group', { name: BEFORE })).toHaveCount(0);
		await field(page, 'Note').fill('plain edit');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByRole('link', { name: /Nursing L 10 min/ })).toContainText(
			'weight gain 60 g, about 58 ml'
		);
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('3.46');
		await expect(field(page, 'Note')).toHaveValue('plain edit');
	});

	test('a running session takes a before weight, ends from the home, then gets its after weight', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('nursing', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Started at'));
		await page.getByRole('radio', { name: 'Left' }).check();
		await kilograms(page, BEFORE).fill('3.4');
		await saveAndWait(page);
		await onTimeline(page);
		const path = await runningPath(page, kid.id, 'nursing');

		await submit(running(page).getByRole('button', { name: 'End nursing' }));
		await expect(running(page)).toHaveCount(0);

		await page.goto(path);
		await untilHydrated(kilograms(page, AFTER));
		await expect(field(page, 'Left minutes')).toBeVisible();
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('');
		await expect(page.getByText(/Weight gain|No estimate/)).toHaveCount(0);
		await kilograms(page, AFTER).fill('3.46');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(page.getByRole('link', { name: /Nursing/ })).toContainText(
			'weight gain 60 g, about 58 ml'
		);
	});

	test('a running session edit shows the before weight and no estimate', async ({ page }) => {
		const kid = await addKid(page);
		const path = await startTimer(page, kid.id, 'nursing', 20, {
			side: 'right',
			advanced: '1',
			weight_before_unit: 'kg',
			weight_before_kg: '3.4',
			weight_after_unit: 'kg'
		});
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(page.getByLabel('Left minutes')).toHaveCount(0);
		await expect(page.getByText(/Weight gain|No estimate/)).toHaveCount(0);
		await expectAccessible(page);
	});

	test('a weight out of range shows the message on the weight and keeps every value', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('nursing', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Started at'));
		await field(page, 'Started at').fill(inUtc(NURSING_START));
		await field(page, 'Ended at').fill(inUtc(NURSING_END));
		await field(page, 'Left minutes').fill('10');
		await kilograms(page, BEFORE).fill('0.1');
		await kilograms(page, AFTER).fill('3,46');
		await field(page, 'Note').fill('kept');
		await saveAndWait(page);
		await expectFieldError(kilograms(page, BEFORE), 'Enter a weight');
		await expect(kilograms(page, AFTER)).toHaveValue('3,46');
		await expect(kilograms(page, BEFORE)).toHaveValue('0.1');
		await expect(field(page, 'Left minutes')).toHaveValue('10');
		await expect(field(page, 'Note')).toHaveValue('kept');
		await expect(page.getByRole('link', { name: HIDE_LINK })).toBeVisible();
		await expectAccessible(page);

		await kilograms(page, BEFORE).fill('3.4');
		await saveAndWait(page);
		await onTimeline(page);
		const row = page.getByRole('link', { name: /Nursing L 10 min/ });
		await expect(row).toContainText('weight gain 60 g');
		await page.goto(await pathOf(row));
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('3.46');
	});

	test('a weighed session adds nothing to the growth page', async ({ page }) => {
		const kid = await addKid(page);
		await logFinished(page, kid.id, '3.4', '3.46');
		await page.goto(`/kids/${kid.id}/growth?measure=weight`);
		await expect(page.getByText('No measurements yet')).toBeVisible();
	});

	test('a caregiver can record weigh-ins', async ({ page, browser, ana, cleo }) => {
		const kid = await caredKid(browser, cleo, ana);
		await page.goto(logUrl('nursing', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Started at'));
		await page.getByRole('radio', { name: 'Right' }).check();
		await kilograms(page, BEFORE).fill('4.1');
		await saveAndWait(page);
		await page.waitForURL(/\/timeline/);
		const path = await runningPath(page, kid.id, 'nursing');
		await page.goto(path);
		await untilHydrated(kilograms(page, AFTER));
		await expect(kilograms(page, BEFORE)).toHaveValue('4.1');
		await kilograms(page, AFTER).fill('4.15');
		await saveAndWait(page);
		await page.waitForURL(/\/timeline/);
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('4.1');
		await expect(kilograms(page, AFTER)).toHaveValue('4.15');
	});

	test('a nursing edit opened advanced stays advanced after a stale timer result', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await startTimer(page, kid.id, 'nursing', 20, {
			side: 'right',
			advanced: '1',
			weight_before_unit: 'kg',
			weight_before_kg: '3.4',
			weight_after_unit: 'kg'
		});
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await expect(page.getByLabel('Left minutes')).toHaveCount(0);
		const other = await endElsewhere(page, kid.id, 'nursing');
		await other.close();
		await field(page, 'Note').fill('typed while running');
		await saveAndWait(page);
		await expect(page.getByText('This timer has ended')).toBeVisible();
		await expect(field(page, 'Left minutes')).toBeVisible();
		await expect(hidden(page, 'advanced')).toHaveValue('1');
		await expect(page.getByRole('link', { name: HIDE_LINK })).toBeVisible();
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(hidden(page, 'weight_before_kg_original')).toHaveValue('3.4');

		await kilograms(page, AFTER).fill('3.46');
		await saveAndWait(page);
		await onTimeline(page);
		await page.goto(path);
		await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
		await expect(kilograms(page, AFTER)).toHaveValue('3.46');
		await expect(field(page, 'Note')).toHaveValue('');
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long note does not overflow the page at phone width', async ({ page }) => {
			const kid = await addKid(page);
			const path = await seed(
				page,
				kid.id,
				'nursing',
				weighed('3.4', '3.46', { note: 'n'.repeat(200) })
			);
			await page.goto(path);
			await untilHydrated(field(page, 'Note'));
			await expect(page.getByText(/^Weight gain 60 g/)).toBeVisible();
			expect(await overflows(page)).toBe(false);
			await field(page, 'Weight before unit').selectOption('lb');
			expect(await overflows(page)).toBe(false);
			await page.goto(logUrl('nursing', kid.id) + ADVANCED);
			await untilHydrated(field(page, 'Note'));
			await field(page, 'Weight after unit').selectOption('lb');
			await field(page, 'Note').fill('n'.repeat(200));
			expect(await overflows(page)).toBe(false);
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('create, fail on a weight out of range, fix it, then edit and clear', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('nursing', kid.id));
			await page.getByRole('link', { name: WEIGH_LINK }).click();
			await expect(page).toHaveURL(new RegExp(`/log/nursing\\${ADVANCED}$`));
			await field(page, 'Started at').fill(inUtc(NURSING_START));
			await field(page, 'Ended at').fill(inUtc(NURSING_END));
			await field(page, 'Left minutes').fill('10');
			await kilograms(page, BEFORE).fill('0.1');
			await kilograms(page, AFTER).fill('3.46');
			await field(page, 'Note').fill('no script');
			await saveAndWait(page);
			await expectFieldError(kilograms(page, BEFORE), 'Enter a weight');
			await expect(kilograms(page, AFTER)).toHaveValue('3.46');
			await expect(field(page, 'Note')).toHaveValue('no script');
			await expect(page.getByRole('link', { name: HIDE_LINK })).toBeVisible();

			await kilograms(page, BEFORE).fill('3.4');
			await saveAndWait(page);
			await onTimeline(page);
			const row = page.getByRole('link', { name: /Nursing L 10 min/ });
			await expect(row).toContainText('weight gain 60 g, about 58 ml');
			const path = await pathOf(row);

			await page.goto(path);
			await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
			await expect(
				page.getByText(`Weight gain 60 g, about 58 ml. ${BASIS}`, { exact: true })
			).toBeVisible();
			await kilograms(page, AFTER).fill('');
			await saveAndWait(page);
			await onTimeline(page);
			await page.goto(path);
			await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
			await expect(kilograms(page, AFTER)).toHaveValue('');
		});

		test('a failed save on an edit keeps the form advanced, and the link back works', async ({
			page
		}) => {
			const kid = await addKid(page);
			const path = await seed(page, kid.id, 'nursing', weighed('3.4', ''));
			await page.goto(path);
			await kilograms(page, AFTER).fill('abc');
			await saveAndWait(page);
			await expectFieldError(kilograms(page, AFTER), 'Enter a weight');
			await expect(kilograms(page, BEFORE)).toHaveValue('3.4');
			await page.getByRole('link', { name: HIDE_LINK }).click();
			await expect(page.getByRole('group', { name: BEFORE })).toHaveCount(0);
			await expect(page.getByRole('link', { name: WEIGH_LINK })).toBeVisible();
		});
	});
});

test('an imperial parent types pounds and ounces, reads them back and sees ounces', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await setUnits(page, { Weight: 'lb', Volume: 'fl oz' });
	await page.goto(logUrl('nursing', kid.id) + ADVANCED);
	await expect(field(page, 'Weight before unit')).toHaveValue('lb');
	await expect(weight(page, BEFORE).getByLabel('Pounds')).toBeVisible();
	await expect(kilograms(page, BEFORE)).toBeHidden();
	await untilHydrated(field(page, 'Started at'));
	await field(page, 'Started at').fill(inUtc(NURSING_START));
	await field(page, 'Ended at').fill(inUtc(NURSING_END));
	await field(page, 'Left minutes').fill('10');
	await weight(page, BEFORE).getByLabel('Pounds').fill('7');
	await weight(page, BEFORE).getByLabel('Ounces').fill('8');
	await weight(page, AFTER).getByLabel('Pounds').fill('7');
	await weight(page, AFTER).getByLabel('Ounces').fill('10,5');
	await saveAndWait(page);
	await onTimeline(page);
	const row = page.getByRole('link', { name: /Nursing L 10 min/ });
	await expect(row).toContainText('weight gain 2.5 oz, about 2.33 fl oz');
	const path = await pathOf(row);

	await page.goto(path);
	await untilHydrated(field(page, 'Note'));
	await expect(weight(page, BEFORE).getByLabel('Pounds')).toHaveValue('7');
	await expect(weight(page, BEFORE).getByLabel('Ounces')).toHaveValue('8');
	await expect(weight(page, AFTER).getByLabel('Pounds')).toHaveValue('7');
	await expect(weight(page, AFTER).getByLabel('Ounces')).toHaveValue('10.5');
	await expect(field(page, 'Weight after unit')).toHaveValue('lb');
	await expect(
		page.getByText(`Weight gain 2.5 oz, about 2.33 fl oz. ${BASIS}`, { exact: true })
	).toBeVisible();
	await field(page, 'Note').fill('weighed');
	await saveAndWait(page);
	await onTimeline(page);
	await page.goto(path);
	await expect(weight(page, AFTER).getByLabel('Ounces')).toHaveValue('10.5');
	await expect(field(page, 'Note')).toHaveValue('weighed');
});

// ---- The advanced pumping form: a volume per side. Every save waits for its response ----

const SIDES_LINK = 'Advanced: volume per side';
const SIDES_HINT = 'Saving one total replaces the volumes per side';
const SIDES_MESSAGE = 'Enter a volume for at least one side';
const PUMP_START = minute(-30);
const pumped = (sides: Record<string, string>, more: Record<string, string> = {}) => ({
	started_at: inUtc(PUMP_START),
	duration_minutes: '15',
	advanced: '1',
	volume_unit: 'ml',
	...Object.fromEntries(Object.entries(sides).map(([side, v]) => [`sides_${side}`, v])),
	...more
});

async function logSides(page: Page, kid: string, left: string, right: string) {
	await page.goto(logUrl('pumping', kid) + ADVANCED);
	await untilHydrated(field(page, 'Minutes'));
	await field(page, 'Minutes').fill('15');
	await field(page, 'Left volume').fill(left);
	await field(page, 'Right volume').fill(right);
	await saveAndWait(page);
}

const pumpingRow = (page: Page, name: RegExp) => page.getByRole('link', { name });

test.describe('the advanced pumping form', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('the simple form is unchanged and offers the advanced one', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('pumping', kid.id));
		await expect(field(page, 'Volume')).toBeVisible();
		await expect(field(page, 'Volume unit')).toHaveValue('ml');
		await expect(page.getByRole('radio')).toHaveCount(3);
		await expect(field(page, 'Left volume')).toHaveCount(0);
		await expect(page.getByText(/^Total:/)).toHaveCount(0);
		await expect(page.getByText(SIDES_HINT)).toHaveCount(0);
		await expect(page.locator('input[name="advanced"]')).toHaveCount(0);
		await expectAccessible(page);
		await page.getByRole('link', { name: SIDES_LINK }).click();
		await expect(page).toHaveURL(new RegExp(`/log/pumping\\${ADVANCED}$`));
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
	});

	test('?advanced=1 shows one input per side, one unit and no side radio', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('pumping', kid.id) + ADVANCED);
		await expect(page.getByRole('heading', { name: 'Log pumping', level: 1 })).toBeVisible();
		await expect(field(page, 'Volume unit')).toBeVisible();
		await expect(field(page, 'Left volume')).toBeVisible();
		await expect(field(page, 'Right volume')).toBeVisible();
		await expect(field(page, 'Volume')).toHaveCount(0);
		await expect(page.getByRole('radio')).toHaveCount(0);
		await expect(page.getByText('Total: 0 ml')).toBeVisible();
		await expect(hidden(page, 'advanced')).toHaveValue('1');
		await expectAccessible(page);
	});

	test('left 60 and right 50 is one 110 ml session with its sides', async ({ page }) => {
		const kid = await addKid(page);
		await logSides(page, kid.id, '60', '50');
		await onTimeline(page);
		const row = pumpingRow(page, /Pumping 15 min, 110 ml \(L 60 ml · R 50 ml\)/);
		await expect(row).toBeVisible();
		const path = await pathOf(row);

		await page.goto(path);
		await untilHydrated(field(page, 'Right volume'));
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expect(field(page, 'Left volume')).toHaveValue('60');
		await expect(field(page, 'Right volume')).toHaveValue('50');
		await expect(page.getByRole('radio')).toHaveCount(0);
		await expect(page.getByText('Total: 110 ml')).toBeVisible();
		await expectAccessible(page);

		await field(page, 'Right volume').fill('55');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 115 ml \(L 60 ml · R 55 ml\)/)).toBeVisible();
	});

	test('left only saves as left, and the other side stays blank on edit', async ({ page }) => {
		const kid = await addKid(page);
		await logSides(page, kid.id, '60', '');
		await onTimeline(page);
		const row = pumpingRow(page, /Pumping 15 min, 60 ml \(L 60 ml\)/);
		await expect(row).toBeVisible();
		const path = await pathOf(row);

		await page.goto(path);
		await untilHydrated(field(page, 'Right volume'));
		await expect(field(page, 'Left volume')).toHaveValue('60');
		await expect(field(page, 'Right volume')).toHaveValue('');
		await expect(page.getByText('Total: 60 ml')).toBeVisible();
		await field(page, 'Right volume').fill('40');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 100 ml \(L 60 ml · R 40 ml\)/)).toBeVisible();
		// Both sides now: the one-total form says so.
		await page.goto(path + '?advanced=0');
		await expect(page.getByRole('radio', { name: 'Both' })).toBeChecked();
	});

	test('editing only the note of an advanced session sends neither sides nor volume', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'pumping', pumped({ left: '60', right: '50' }));
		await page.goto(path);
		await untilHydrated(field(page, 'Note'));
		await field(page, 'Note').fill('only the note');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 110 ml \(L 60 ml · R 50 ml\)/)).toBeVisible();
		await page.goto(path);
		await expect(field(page, 'Left volume')).toHaveValue('60');
		await expect(field(page, 'Right volume')).toHaveValue('50');
	});

	test('both sides blank shows the message and keeps what was typed', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('pumping', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Minutes'));
		await field(page, 'Minutes').fill('15');
		await field(page, 'Note').fill('keep me');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Left volume'), SIDES_MESSAGE);
		await expectFieldError(field(page, 'Right volume'), SIDES_MESSAGE);
		await expect(page.getByRole('alert').filter({ hasText: SIDES_MESSAGE })).toHaveCount(1);
		await expect(field(page, 'Minutes')).toHaveValue('15');
		await expect(field(page, 'Note')).toHaveValue('keep me');
		await expect(page.getByText('Total: 0 ml')).toBeVisible();
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expectAccessible(page);

		await field(page, 'Right volume').fill('30');
		await saveAndWait(page);
		await onTimeline(page);
		expect(await countOnTimeline(page, kid.id, 'pumping')).toBe(1);
	});

	test('text that is not a volume is refused with the values kept', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('pumping', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Minutes'));
		await field(page, 'Minutes').fill('15');
		await field(page, 'Left volume').fill('1e3');
		await field(page, 'Right volume').fill('50');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Left volume'), SIDES_MESSAGE);
		await expect(field(page, 'Left volume')).toHaveValue('1e3');
		await expect(page.getByText('Total: 50 ml')).toBeVisible();
		expect(await countOnTimeline(page, kid.id, 'pumping')).toBe(0);
	});

	test('a total over the range is refused on the sides, keeping the values', async ({ page }) => {
		const kid = await addKid(page);
		await logSides(page, kid.id, '1500', '600');
		await expectFieldError(field(page, 'Right volume'), 'The total must be from 1 to 2000 ml');
		await expect(page.getByText('Total: 2100 ml')).toBeVisible();
		await expect(field(page, 'Left volume')).toHaveValue('1500');
		await expectAccessible(page);
		expect(await countOnTimeline(page, kid.id, 'pumping')).toBe(0);
	});

	test('a side typed and then blanked is not sent', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('pumping', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Minutes'));
		await field(page, 'Minutes').fill('15');
		await field(page, 'Left volume').fill('60');
		await field(page, 'Right volume').fill('50');
		await field(page, 'Right volume').fill('');
		await saveAndWait(page);
		await onTimeline(page);
		const row = pumpingRow(page, /Pumping 15 min, 60 ml \(L 60 ml\)$/);
		await expect(row).toBeVisible();
		await page.goto((await pathOf(row)) + '?advanced=0');
		await expect(page.getByRole('radio', { name: 'Left' })).toBeChecked();
	});

	test('"Use one total" over an advanced session saves a plain session and the sides are gone', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'pumping', pumped({ left: '60', right: '50' }));
		await page.goto(path);
		await page.getByRole('link', { name: ONE_TOTAL }).click();
		await expect(page).toHaveURL(new RegExp(`${path}\\?advanced=0$`));
		await expect(field(page, 'Volume')).toHaveValue('110');
		await expect(field(page, 'Left volume')).toHaveCount(0);
		await expect(page.getByRole('radio', { name: 'Both' })).toBeChecked();
		await expect(page.getByText(SIDES_HINT)).toBeVisible();
		// The hidden original is what makes an untouched total replace the sides.
		await expect(hidden(page, 'sides_original')).toHaveValue('left,right');
		await expectAccessible(page);
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 110 ml \(both\)/)).toBeVisible();

		await page.goto(path);
		await expect(page.getByRole('link', { name: SIDES_LINK })).toBeVisible();
		await expect(field(page, 'Volume')).toHaveValue('110');
		await expect(page.getByText(SIDES_HINT)).toHaveCount(0);
	});

	test('the simple form over an advanced session sends the changed total and side', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'pumping', pumped({ left: '60', right: '50' }));
		await page.goto(path + '?advanced=0');
		// Filled before hydration, the total is appended to the SSR one; Svelte drops this attribute after it.
		await untilHydrated(field(page, 'Volume'));
		await field(page, 'Volume').fill('90');
		await page.getByRole('radio', { name: 'Left' }).check();
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 90 ml \(left\)/)).toBeVisible();
		await page.goto(path);
		await expect(page.getByRole('link', { name: SIDES_LINK })).toBeVisible();
		await expect(page.getByRole('radio', { name: 'Left' })).toBeChecked();
	});

	test('a failed save over a session with sides stays advanced and keeps the values', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'pumping', pumped({ left: '60', right: '50' }));
		await page.goto(path);
		await untilHydrated(field(page, 'Left volume'));
		await field(page, 'Left volume').fill('abc');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Left volume'), SIDES_MESSAGE);
		await expect(page.getByRole('link', { name: ONE_TOTAL })).toBeVisible();
		await expect(field(page, 'Left volume')).toHaveValue('abc');
		await expect(field(page, 'Right volume')).toHaveValue('50');
		await expect(field(page, 'Volume')).toHaveCount(0);
		await expect(page.getByRole('radio')).toHaveCount(0);

		await field(page, 'Left volume').fill('65');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 115 ml \(L 65 ml · R 50 ml\)/)).toBeVisible();
	});

	test('a session created simple opens simple, and can be opened advanced', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'pumping', {
			started_at: inUtc(PUMP_START),
			duration_minutes: '15',
			volume: '120',
			volume_unit: 'ml',
			side: 'right'
		});
		await page.goto(path);
		await expect(field(page, 'Volume')).toHaveValue('120');
		await expect(page.getByRole('radio', { name: 'Right' })).toBeChecked();
		await expect(field(page, 'Left volume')).toHaveCount(0);
		await expect(page.getByText(SIDES_HINT)).toHaveCount(0);
		await page.getByRole('link', { name: SIDES_LINK }).click();
		await untilHydrated(field(page, 'Left volume'));
		await expect(page).toHaveURL(new RegExp(`${path}\\${ADVANCED}$`));
		await expect(field(page, 'Left volume')).toHaveValue('');
		await expect(page.getByText('Total: 0 ml')).toBeVisible();
		await field(page, 'Left volume').fill('50');
		await field(page, 'Right volume').fill('70');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 15 min, 120 ml \(L 50 ml · R 70 ml\)/)).toBeVisible();
	});

	test('a caregiver can log an advanced session', async ({ page, browser, ana, cleo }) => {
		const kid = await caredKid(browser, cleo, ana);
		await page.goto(logUrl('pumping', kid.id) + ADVANCED);
		await untilHydrated(field(page, 'Minutes'));
		await field(page, 'Minutes').fill('10');
		await field(page, 'Right volume').fill('80');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(pumpingRow(page, /Pumping 10 min, 80 ml \(R 80 ml\)/)).toBeVisible();
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long note does not overflow the page at phone width', async ({ page }) => {
			const kid = await addKid(page);
			const path = await seed(
				page,
				kid.id,
				'pumping',
				pumped({ left: '60', right: '50' }, { note: 'n'.repeat(200) })
			);
			await page.goto(path);
			await expect(page.getByText('Total: 110 ml')).toBeVisible();
			expect(await overflows(page)).toBe(false);
			await page.goto(logUrl('pumping', kid.id) + ADVANCED);
			await untilHydrated(field(page, 'Note'));
			await field(page, 'Note').fill('n'.repeat(200));
			expect(await overflows(page)).toBe(false);
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('create, fail on both sides blank, fix it, then edit and switch to one total', async ({
			page
		}) => {
			const kid = await addKid(page);
			await page.goto(logUrl('pumping', kid.id));
			await page.getByRole('link', { name: SIDES_LINK }).click();
			await expect(page).toHaveURL(new RegExp(`\\${ADVANCED}$`));
			await field(page, 'Minutes').fill('15');
			await field(page, 'Note').fill('no script');
			await saveAndWait(page);
			await expectFieldError(field(page, 'Left volume'), SIDES_MESSAGE);
			await expect(field(page, 'Minutes')).toHaveValue('15');
			await expect(field(page, 'Note')).toHaveValue('no script');
			await expect(page.getByText('Total: 0 ml')).toBeVisible();

			await field(page, 'Left volume').fill('60');
			await field(page, 'Right volume').fill('50');
			await saveAndWait(page);
			await onTimeline(page);
			const row = pumpingRow(page, /Pumping 15 min, 110 ml \(L 60 ml · R 50 ml\)/);
			await expect(row).toBeVisible();
			const path = await pathOf(row);

			await page.goto(path);
			await expect(field(page, 'Right volume')).toHaveValue('50');
			await expect(page.getByText('Total: 110 ml')).toBeVisible();
			await field(page, 'Right volume').fill('');
			await saveAndWait(page);
			await onTimeline(page);
			await expect(pumpingRow(page, /Pumping 15 min, 60 ml \(L 60 ml\)/)).toBeVisible();

			await page.goto(path);
			await page.getByRole('link', { name: ONE_TOTAL }).click();
			await expect(field(page, 'Volume')).toHaveValue('60');
			await saveAndWait(page);
			await onTimeline(page);
			await expect(pumpingRow(page, /Pumping 15 min, 60 ml \(left\)/)).toBeVisible();
		});

		test('a failed simple save over an advanced session stays simple and keeps the hint', async ({
			page
		}) => {
			const kid = await addKid(page);
			const path = await seed(page, kid.id, 'pumping', pumped({ left: '60', right: '50' }));
			await page.goto(path + '?advanced=0');
			await field(page, 'Volume').fill('');
			await saveAndWait(page);
			// The post went to ?/save: the query string is gone, the form must not turn advanced.
			await expectFieldError(field(page, 'Volume'), 'Enter a volume');
			await expect(field(page, 'Left volume')).toHaveCount(0);
			await expect(page.getByText(SIDES_HINT)).toBeVisible();
			await expect(page.getByRole('link', { name: SIDES_LINK })).toBeVisible();

			await field(page, 'Volume').fill('90');
			await saveAndWait(page);
			await onTimeline(page);
			await expect(pumpingRow(page, /Pumping 15 min, 90 ml \(both\)/)).toBeVisible();
		});

		test('the link back to one total works from a failed post', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('pumping', kid.id) + ADVANCED);
			await field(page, 'Minutes').fill('15');
			await saveAndWait(page);
			await expectFieldError(field(page, 'Left volume'), SIDES_MESSAGE);
			await page.getByRole('link', { name: ONE_TOTAL }).click();
			await expect(field(page, 'Volume')).toBeVisible();
			await expect(field(page, 'Left volume')).toHaveCount(0);
		});
	});
});

test('a parent with fl oz types fl oz per side and reads them back exactly', async ({ page }) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await setUnits(page, { Volume: 'fl oz' });
	await logSides(page, kid.id, '2,5', '3.25');
	await onTimeline(page);
	const row = pumpingRow(page, /\(L 2\.5 fl oz · R 3\.25 fl oz\)/);
	await expect(row).toBeVisible();
	await expect(row).toContainText('5.75 fl oz');
	await page.goto(await pathOf(row));
	await expect(field(page, 'Volume unit')).toHaveValue('floz');
	await expect(field(page, 'Left volume')).toHaveValue('2.5');
	await expect(field(page, 'Right volume')).toHaveValue('3.25');
	await expect(page.getByText('Total: 5.75 fl oz')).toBeVisible();
});

// ---- The sickness tracker: a symptom, and for a fever its temperature and method ----

const TEMP_MESSAGE = 'Enter a temperature from 30 to 45 °C (86 to 113 °F), with up to two decimals';
const pick = (page: Page, symptom: string) => field(page, 'Symptom').selectOption(symptom);
// Hydration overwrites a control changed before it; Svelte drops the SSR value attribute after it.
const hydrated = (page: Page) => untilHydrated(field(page, 'Temperature'));
const fever = (more: Record<string, string> = {}) => ({
	at: inUtc(minute(-10)),
	symptom: 'fever',
	temperature: '38.4',
	temperature_unit: 'c',
	method: 'ear',
	...more
});
const symptomRow = (page: Page, name: RegExp) => page.getByRole('link', { name });

test.describe('the sickness tracker', () => {
	test.use({ storageState: async ({ ana }, use) => use(ana.state) });

	test('a changed temperature is sent alone, with its unit', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'symptoms', fever());
		await page.goto(path);
		await hydrated(page);
		await field(page, 'Temperature').fill('39');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /Fever 39 °C \(ear\)/)).toBeVisible();

		await page.goto(path);
		await hydrated(page);
		await expect(field(page, 'Method')).toHaveValue('ear');
		await field(page, 'Method').selectOption('oral');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /Fever 39 °C \(oral\)/)).toBeVisible();
	});

	test('a cough with a severity is logged with no temperature, and the severity can be cleared', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await hydrated(page);
		await pick(page, 'cough');
		await expect(field(page, 'Temperature')).toBeHidden();
		await page.getByRole('radio', { name: 'Moderate' }).check();
		await saveAndWait(page);
		await onTimeline(page);
		const row = symptomRow(page, /^\d\d:\d\d Cough, moderate/);
		await expect(row).toBeVisible();
		const path = await pathOf(row);

		await page.goto(path);
		await hydrated(page);
		await expect(page.getByRole('radio', { name: 'Moderate' })).toBeChecked();
		await expect(field(page, 'Temperature')).toHaveValue('');
		await expectAccessible(page);
		await page.getByRole('radio', { name: 'Not set' }).check();
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /^\d\d:\d\d Cough$/)).toBeVisible();
		await page.goto(path);
		await expect(page.getByRole('radio', { name: 'Not set' })).toBeChecked();
	});

	test('other requires its text, and keeps what was typed until it has it', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await hydrated(page);
		await pick(page, 'other');
		await expect(field(page, 'Other symptom')).toBeVisible();
		await expect(field(page, 'Temperature')).toBeHidden();
		await field(page, 'Note').fill('kept');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Other symptom'), 'Enter what the symptom is');
		await expect(field(page, 'Symptom')).toHaveValue('other');
		await expect(field(page, 'Note')).toHaveValue('kept');
		await expectAccessible(page);

		await field(page, 'Other symptom').fill('hiccups');
		await saveAndWait(page);
		await onTimeline(page);
		const row = symptomRow(page, /^\d\d:\d\d Other: hiccups/);
		await expect(row).toBeVisible();
		await expect(row).toContainText('kept');
		// The refused save stored nothing.
		expect(await countOnTimeline(page, kid.id, 'symptoms')).toBe(1);
	});

	test('a temperature out of range keeps every typed value, on the amount and its unit', async ({
		page
	}) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await hydrated(page);
		await pick(page, 'fever');
		await field(page, 'Temperature').fill('50');
		await field(page, 'Method').selectOption('rectal');
		await field(page, 'Note').fill('keep me');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Temperature'), TEMP_MESSAGE);
		await expect(field(page, 'Temperature unit')).toHaveAttribute('aria-invalid', 'true');
		await expect(field(page, 'Temperature unit')).toHaveAccessibleDescription(TEMP_MESSAGE);
		await expect(page.getByRole('alert')).toHaveText([
			'Check the fields with a message.',
			TEMP_MESSAGE
		]);
		await expect(field(page, 'Symptom')).toHaveValue('fever');
		await expect(field(page, 'Temperature')).toHaveValue('50');
		await expect(field(page, 'Method')).toHaveValue('rectal');
		await expect(field(page, 'Note')).toHaveValue('keep me');
		await expectAccessible(page);

		await field(page, 'Temperature').fill('38,5');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /Fever 38\.5 °C \(rectal\)/)).toBeVisible();
	});

	test('text that is not a temperature is refused by the form, never sent', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await hydrated(page);
		await pick(page, 'fever');
		await field(page, 'Method').selectOption('oral');
		for (const typed of ['1e3', '0x10', '--1', '38.456', '']) {
			await field(page, 'Temperature').fill(typed);
			await saveAndWait(page);
			await expectFieldError(field(page, 'Temperature'), TEMP_MESSAGE);
			await expect(field(page, 'Temperature')).toHaveValue(typed);
			if (typed !== '') {
				await expect(page.getByRole('alert').filter({ hasText: TEMP_MESSAGE })).not.toContainText(
					typed
				);
			}
		}
		expect(await countOnTimeline(page, kid.id, 'symptoms')).toBe(0);
	});

	test('a fever without a method is refused on the method', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await hydrated(page);
		await pick(page, 'fever');
		await field(page, 'Temperature').fill('38');
		await saveAndWait(page);
		await expectFieldError(field(page, 'Method'), 'Choose how the temperature was taken');
		await expect(field(page, 'Temperature')).toHaveValue('38');
		await expectAccessible(page);
	});

	test('no symptom chosen is refused on the symptom', async ({ page }) => {
		const kid = await addKid(page);
		await page.goto(logUrl('symptoms', kid.id));
		await saveAndWait(page);
		await expectFieldError(field(page, 'Symptom'), 'Choose a symptom');
		// The refused select has the border of a refused field.
		const [select, message] = await Promise.all([
			field(page, 'Symptom').evaluate((e) => getComputedStyle(e).borderTopColor),
			page
				.getByRole('alert')
				.getByText('Choose a symptom')
				.evaluate((e) => getComputedStyle(e).color)
		]);
		expect(select).toBe(message);
		await expectAccessible(page);
	});

	test('a fever edited into a cough, then a fever, then other, then a cough sends the nulls each time', async ({
		page
	}) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'symptoms', fever());
		const edit = async () => {
			await page.goto(path);
			await hydrated(page);
			await expect(page.getByRole('heading', { name: 'Edit symptom', level: 1 })).toBeVisible();
		};

		await edit();
		await pick(page, 'cough');
		await page.getByRole('radio', { name: 'Mild' }).check();
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /^\d\d:\d\d Cough, mild$/)).toBeVisible();
		await edit();
		await expect(field(page, 'Temperature')).toHaveValue('');
		await expect(field(page, 'Method')).toHaveValue('');

		await pick(page, 'fever');
		await field(page, 'Temperature').fill('39');
		await field(page, 'Method').selectOption('oral');
		await saveAndWait(page);
		await onTimeline(page);
		// The cough's severity stays: a fever may have one too, and the form left it as it was.
		await expect(symptomRow(page, /^\d\d:\d\d Fever 39 °C \(oral\), mild$/)).toBeVisible();

		await edit();
		await pick(page, 'other');
		await field(page, 'Other symptom').fill('hiccups');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /^\d\d:\d\d Other: hiccups/)).toBeVisible();
		await edit();
		await expect(field(page, 'Temperature')).toHaveValue('');
		await expect(field(page, 'Method')).toHaveValue('');

		await expect(field(page, 'Other symptom')).toHaveValue('hiccups');
		await pick(page, 'cough');
		await saveAndWait(page);
		await onTimeline(page);
		await expect(symptomRow(page, /^\d\d:\d\d Cough, mild$/)).toBeVisible();
		await edit();
		await pick(page, 'other');
		await expect(field(page, 'Other symptom')).toHaveValue('');
		await expect(field(page, 'Temperature')).toHaveValue('');
	});

	test('a symptom is deleted behind the confirm', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'symptoms', fever());
		await page.goto(path);
		await hydrated(page);
		await expect(page.getByRole('button', { name: 'Yes, delete this entry' })).toBeHidden();
		await page.getByText('Delete this entry', { exact: true }).click();
		await submit(page.getByRole('button', { name: 'Yes, delete this entry' }));
		await onTimeline(page);
		expect((await page.goto(path))?.status()).toBe(404);
	});

	test('a caregiver can log, edit and delete a fever', async ({ page, browser, ana, cleo }) => {
		const kid = await caredKid(browser, cleo, ana);
		await logEditDeleteFever(page, kid.id);
	});

	test('an unknown kid, an unknown entry and another kid’s entry get the same 404 page as no grant', async ({
		page,
		browser,
		cleo,
		dan
	}) => {
		const kid = await addKid(page);
		const mine = await seed(page, kid.id, 'symptoms', fever());
		const cleos = await pageAs(browser, cleo);
		const theirKid = await addKid(cleos);
		const others = await seed(cleos, theirKid.id, 'symptoms', fever());
		await cleos.context().close();
		const dans = await pageAs(browser, dan);
		const unknown = await expectNotFoundPage(dans, logUrl('symptoms', 'k-unknown'));
		expect(await expectNotFoundPage(dans, logUrl('symptoms', kid.id))).toBe(unknown);
		expect(await expectNotFoundPage(dans, mine)).toBe(unknown);
		await dans.context().close();

		const ours = await expectNotFoundPage(page, `${logUrl('symptoms', kid.id)}/e-000000009999`);
		expect(await expectNotFoundPage(page, others)).toBe(ours);
		expect(
			await expectNotFoundPage(page, `${logUrl('diapers', kid.id)}/${mine.split('/').at(-1)}`)
		).toBe(ours);
	});

	test.describe('at phone width', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('a long other text and a long note do not overflow the page at phone width', async ({
			page
		}) => {
			const kid = await addKid(page);
			const longText = 'w'.repeat(80);
			const at = minute(-10);
			const path = await seed(page, kid.id, 'symptoms', {
				at: inUtc(at),
				symptom: 'other',
				other_text: longText,
				note: 'n'.repeat(200)
			});
			await page.goto(path);
			await expect(field(page, 'Other symptom')).toHaveValue(longText);
			expect(await overflows(page)).toBe(false);

			await page.goto(logUrl('symptoms', kid.id));
			await hydrated(page);
			await pick(page, 'other');
			await field(page, 'Other symptom').fill(longText);
			await field(page, 'Note').fill('n'.repeat(200));
			expect(await overflows(page)).toBe(false);
			await pick(page, 'fever');
			await field(page, 'Temperature').fill('101.12');
			await field(page, 'Temperature unit').selectOption('f');
			expect(await overflows(page)).toBe(false);

			const date = day(at);
			await page.goto(`/kids/${kid.id}/timeline?from=${date}&to=${date}`);
			await expect(
				page.getByRole('link', { name: new RegExp(`Other: ${longText}`) })
			).toBeVisible();
			expect(await overflows(page)).toBe(false);
		});
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		test('create a fever, fail on the method, fix it, edit it into a cough and delete it', async ({
			page
		}) => {
			const kid = await addKid(page);
			await page.goto(logUrl('symptoms', kid.id));
			await expect(field(page, 'Temperature')).toBeHidden();
			await pick(page, 'fever');
			await field(page, 'Temperature').fill('38,4');
			await field(page, 'Note').fill('no script');
			await saveAndWait(page);
			await expectFieldError(field(page, 'Method'), 'Choose how the temperature was taken');
			await expect(field(page, 'Symptom')).toHaveValue('fever');
			await expect(field(page, 'Temperature')).toBeVisible();
			await expect(field(page, 'Temperature')).toHaveValue('38,4');
			await expect(field(page, 'Note')).toHaveValue('no script');

			await field(page, 'Method').selectOption('ear');
			await saveAndWait(page);
			await onTimeline(page);
			const row = symptomRow(page, /Fever 38\.4 °C \(ear\)/);
			await expect(row).toBeVisible();
			await expect(row).toContainText('no script');
			const path = await pathOf(row);

			await page.goto(path);
			await expect(field(page, 'Temperature')).toBeVisible();
			await expect(field(page, 'Temperature')).toHaveValue('38.4');
			await field(page, 'Note').fill('edited');
			await saveAndWait(page);
			await onTimeline(page);
			await page.goto(path);
			await expect(field(page, 'Temperature')).toHaveValue('38.4');
			await expect(field(page, 'Temperature unit')).toHaveValue('c');
			await expect(field(page, 'Note')).toHaveValue('edited');

			await pick(page, 'cough');
			await saveAndWait(page);
			await onTimeline(page);
			await expect(symptomRow(page, /^\d\d:\d\d Cough/)).toBeVisible();

			await page.goto(path);
			await expect(page.getByRole('button', { name: 'Yes, delete this entry' })).toBeHidden();
			await page.getByText('Delete this entry', { exact: true }).click();
			await submit(page.getByRole('button', { name: 'Yes, delete this entry' }));
			await onTimeline(page);
			expect((await page.goto(path))?.status()).toBe(404);
		});

		test('other shows its text field and requires it', async ({ page }) => {
			const kid = await addKid(page);
			await page.goto(logUrl('symptoms', kid.id));
			await pick(page, 'other');
			await saveAndWait(page);
			await expectFieldError(field(page, 'Other symptom'), 'Enter what the symptom is');
			await expect(field(page, 'Other symptom')).toBeVisible();
		});
	});

	test('the tummy-time forms ask only for the times and a note, like sleep', async ({ page }) => {
		const kid = await addKid(page);
		const path = await seed(page, kid.id, 'tummy', {
			started_at: inUtc(minute(-40)),
			ended_at: inUtc(minute(-20))
		});
		await page.goto(logUrl('tummy', kid.id));
		await expect(page.getByRole('heading', { name: 'Log tummy time', level: 1 })).toBeVisible();
		await expect(page.getByText('Leave blank to start a timer')).toBeVisible();
		await expect(page.getByRole('radio')).toHaveCount(0);
		await page.goto(path);
		await expect(page.getByRole('heading', { name: 'Edit tummy time', level: 1 })).toBeVisible();
		await expect(field(page, 'Started at')).toBeVisible();
		await expect(page.getByLabel(/Left minutes|Right minutes/)).toHaveCount(0);
		await expectAccessible(page);
	});
});

test.describe('the sickness tracker as Cleo', () => {
	test.use({ storageState: async ({ cleo }, use) => use(cleo.state) });

	test('a guardian can log, edit and delete a fever', async ({ page }) => {
		const kid = await addKid(page);
		await logEditDeleteFever(page, kid.id);
	});
});

async function logEditDeleteFever(page: Page, kid: string) {
	await page.goto(logUrl('symptoms', kid));
	await hydrated(page);
	await pick(page, 'fever');
	await field(page, 'Temperature').fill('38.2');
	await field(page, 'Method').selectOption('forehead');
	await saveAndWait(page);
	await onTimeline(page);
	const row = symptomRow(page, /Fever 38\.2 °C \(forehead\)/);
	await expect(row).toBeVisible();
	const path = await pathOf(row);

	await page.goto(path);
	await hydrated(page);
	await field(page, 'Temperature').fill('38.6');
	await saveAndWait(page);
	await onTimeline(page);
	await expect(symptomRow(page, /Fever 38\.6 °C \(forehead\)/)).toBeVisible();

	await page.goto(path);
	await hydrated(page);
	await page.getByText('Delete this entry', { exact: true }).click();
	await submit(page.getByRole('button', { name: 'Yes, delete this entry' }));
	await onTimeline(page);
	expect((await page.goto(path))?.status()).toBe(404);
}

test('a fever is logged with its temperature and method, and read back in °F by an imperial parent', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	await setUnits(page, { Temperature: '°F' });
	await page.goto(logUrl('symptoms', kid.id));
	await hydrated(page);
	await expect(page.getByRole('heading', { name: 'Log a symptom', level: 1 })).toBeVisible();
	await expect(field(page, 'Left minutes')).toHaveCount(0);
	await expect(field(page, 'Temperature')).toBeHidden();
	await expect(field(page, 'Method')).toBeHidden();
	await expect(field(page, 'Other symptom')).toBeHidden();
	await expect(page.getByRole('radio', { name: 'Not set' })).toBeChecked();
	await expectAccessible(page);

	await pick(page, 'fever');
	await expect(field(page, 'Temperature')).toBeVisible();
	await expect(field(page, 'Temperature unit')).toHaveValue('f');
	await expect(field(page, 'Other symptom')).toBeHidden();
	await expectAccessible(page);
	await field(page, 'Temperature').fill('101,3');
	await field(page, 'Method').selectOption('ear');
	await field(page, 'Note').fill('fussy');
	await saveAndWait(page);
	await onTimeline(page);
	const row = symptomRow(page, /^\d\d:\d\d Fever 101\.3 °F \(ear\)/);
	await expect(row).toBeVisible();
	const path = await pathOf(row);

	await page.goto(path);
	await expect(page.getByRole('heading', { name: 'Edit symptom', level: 1 })).toBeVisible();
	await expect(field(page, 'Symptom')).toHaveValue('fever');
	await expect(field(page, 'Temperature')).toHaveValue('101.3');
	await expect(field(page, 'Temperature unit')).toHaveValue('f');
	await expect(field(page, 'Method')).toHaveValue('ear');
	await expect(field(page, 'Note')).toHaveValue('fussy');
	await expectAccessible(page);

	await setUnits(page, { Temperature: '°C' });
	await page.goto(path);
	await expect(field(page, 'Temperature')).toHaveValue('38.5');
	await expect(field(page, 'Temperature unit')).toHaveValue('c');
});

test('a Celsius fever reads back in °F, and editing only the note keeps what was typed', async ({
	page
}) => {
	await signedInParent(page);
	const kid = await addKid(page);
	const at = inUtc(minute(-10));
	const path = await seed(page, kid.id, 'symptoms', fever({ at }));
	await setUnits(page, { Temperature: '°F' });
	await page.goto(path);
	await hydrated(page);
	await expect(field(page, 'Temperature')).toHaveValue('101.12');
	await expect(field(page, 'Temperature unit')).toHaveValue('f');
	await field(page, 'Note').fill('warm');
	await saveAndWait(page);
	await onTimeline(page);
	await expect(symptomRow(page, /Fever 101\.12 °F \(ear\)/)).toBeVisible();
	// Sent again as 101.12 °F, the fever would read 38.42 °C: the degrees typed are kept, and so is the time.
	await setUnits(page, { Temperature: '°C' });
	await page.goto(path);
	await expect(field(page, 'Temperature')).toHaveValue('38.4');
	await expect(field(page, 'Temperature unit')).toHaveValue('c');
	await expect(field(page, 'Time')).toHaveValue(at);
	await expect(field(page, 'Note')).toHaveValue('warm');
});
