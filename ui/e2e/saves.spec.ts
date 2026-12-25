import { expect, test, type Page, type Route } from '@playwright/test';
import { expectAccessible } from './accessible';
import {
	asParent,
	newKid,
	openSheet,
	otherParent,
	parentSession,
	pathOf,
	postRedirect,
	setUnits,
	share,
	signedInParent,
	slowly,
	tapTwice,
	type NewKid,
	type ParentSession
} from './hbt';

// What becomes of a save while its answer is late, lost or refused, and what the page says of one that worked
// (lib/saved.svelte.ts). An answer is held or cut between the real server and the browser, never made up.

let ana: ParentSession;
let cleo: ParentSession;
let uma: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	uma = await parentSession(browser, 'Uma');
});

const NO_ANSWER = 'No answer. We can’t tell whether it worked. Check before you try again.';
const ALREADY_SAVED =
	'This was already saved, with the values from before your change. You can change it in the list.';
const toasts = (page: Page) => page.locator('[data-sonner-toast]');
const toast = (page: Page, text: string) => toasts(page).filter({ hasText: text });
const action = (name: string) => (url: URL) => url.search.startsWith(`?/${name}`);

async function anasKid(page: Page, kid: NewKid = {}) {
	await asParent(page, ana);
	return newKid(page, kid);
}
async function openBottle(page: Page, kid: { id: string }) {
	const link = (p: Page) =>
		p.getByRole('region', { name: 'Quick log' }).getByRole('link', { name: 'Bottle' });
	const sheet = await openSheet(page, `/kids/${kid.id}`, link, 'Log a bottle');
	await sheet.getByRole('checkbox', { name: 'Formula' }).check();
	const volume = sheet.getByLabel('Volume', { exact: true });
	await volume.fill('95');
	return { sheet, volume, save: sheet.getByRole('button', { name: 'Save', exact: true }) };
}
const openHome = async (page: Page, kid: { id: string }) => {
	await page.goto(`/kids/${kid.id}`);
	await page.waitForLoadState('networkidle');
};
const bottles = async (page: Page, kid: { id: string }) =>
	(await (await page.request.get(`/kids/${kid.id}/timeline`)).text()).match(
		/aria-label="[^"]*Bottle 95 ml/g
	)?.length ?? 0;

/** Lets the first such post arrive, holds its answer until release(), and counts the posts. */
async function hold(page: Page, name: string) {
	let release = () => {};
	const released = new Promise<void>((done) => (release = done));
	const posts = { count: 0 };
	await page.route(action(name), async (route) => {
		posts.count++;
		const response = await route.fetch();
		await released;
		await route.fulfill({ response });
	});
	return { posts, release };
}
/** Lets such a post arrive, and cuts the connection once the server has answered. */
const lose = async (route: Route) => {
	await route.fetch();
	await route.abort('connectionreset');
};
const refuse = (route: Route) => route.abort('connectionrefused');

test('a second tap on Save while the answer is under way stores one bottle', async ({ page }) => {
	const kid = await anasKid(page);
	const { sheet, save } = await openBottle(page, kid);
	const { posts, release } = await hold(page, 'save');
	await save.click();
	await expect(save).toHaveAttribute('aria-busy', 'true');
	await expect(save).toHaveAttribute('aria-disabled', 'true');
	await save.click({ force: true });
	await save.press('Enter');
	release();
	await expect(toast(page, 'Bottle logged · 95 ml')).toBeVisible();
	await expect(sheet).toHaveCount(0);
	expect(posts.count).toBe(1);
	expect(await bottles(page, kid)).toBe(1);
});

test('a second tap on a timer sends one start and one end, and the end says how long', async ({
	page
}) => {
	const kid = await anasKid(page);
	await openHome(page, kid);
	for (const [button, name, said] of [
		['Sleep', 'start', ''],
		['End sleep', 'end', 'Slept ']
	]) {
		const { posts, release } = await hold(page, name);
		const tap = page.getByRole('main').getByRole('button', { name: button, exact: true });
		await tap.click();
		await expect(tap).toHaveAttribute('aria-busy', 'true');
		await tap.click({ force: true });
		release();
		await expect(tap).toHaveCount(0);
		expect(posts.count).toBe(1);
		if (said) await expect(toast(page, said)).toBeVisible();
	}
});

test('two taps on a timer, 200 to 700 ms apart, start one and end one, and nobody else is named', async ({
	page
}) => {
	test.slow();
	const kid = await anasKid(page);
	await slowly(page, 60);
	const main = page.getByRole('main');
	const running = page.getByRole('region', { name: 'Running now' });
	const said: string[] = [];
	for (const gap of [200, 300, 400, 500, 600, 700]) {
		await openHome(page, kid);
		await tapTwice(page, main.getByRole('button', { name: 'Sleep', exact: true }), gap);
		await expect(running.getByRole('listitem')).toHaveCount(1);
		await page.waitForLoadState('networkidle');
		// Nor has the second tap ended what the first has started.
		await page.waitForTimeout(1000);
		await expect(running.getByRole('listitem')).toHaveCount(1);
		said.push(...(await toasts(page).allInnerTexts()));
		await openHome(page, kid);
		await tapTwice(page, main.getByRole('button', { name: 'End sleep' }), gap);
		await expect(running).toHaveCount(0);
		await page.waitForLoadState('networkidle');
		await page.waitForTimeout(1000);
		await expect(running).toHaveCount(0);
		said.push(...(await toasts(page).allInnerTexts()));
	}
	expect(said.map((text) => text.trim().replace(/^Slept .*/, 'Slept'))).toEqual(
		Array.from({ length: 12 }, (_, i) => (i % 2 ? 'Slept' : 'Sleep started'))
	);
});

test('a timer that is running or has ended already is said without naming anybody', async ({
	page
}) => {
	const kid = await anasKid(page);
	await openHome(page, kid);
	const other = await page.context().newPage();
	await openHome(other, kid);
	// The same person on a second page: nobody else did anything.
	for (const [button, said, repeated] of [
		['Sleep', 'Sleep started', 'This was already started. It’s shown now.'],
		['End sleep', 'Slept ', 'This was already ended. It’s updated now.']
	]) {
		for (const [where, text] of [
			[page, said],
			[other, repeated]
		] as const) {
			await where.getByRole('main').getByRole('button', { name: button, exact: true }).click();
			await expect(toast(where, text)).toBeVisible();
			await where.waitForLoadState('networkidle');
		}
	}
});

test('a timer that could not be ended keeps the page and says so in its card', async ({ page }) => {
	const kid = await anasKid(page);
	await postRedirect(page, `/kids/${kid.id}/log/sleep?/save`, { started_at: '', ended_at: '' });
	await openHome(page, kid);
	const card = page.getByRole('region', { name: 'Running now' }).getByRole('listitem');
	await page.route(action('end'), refuse);
	await card.getByRole('button', { name: 'End sleep' }).click();
	await expect(card.getByRole('alert')).toHaveText(NO_ANSWER);
	await expect(page).toHaveURL(`/kids/${kid.id}`);
	// The same button is the retry, and the alert goes with it.
	await page.unrouteAll();
	await card.getByRole('button', { name: 'End sleep' }).click();
	await expect(toast(page, 'Slept ')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('without a connection a save says so, and stays with what was typed', async ({
	page,
	context
}) => {
	const kid = await anasKid(page);
	const { sheet, volume, save } = await openBottle(page, kid);
	await context.setOffline(true);
	await save.click();
	await expect(sheet.getByRole('alert')).toHaveText(
		'Couldn’t save. No connection, so this wasn’t saved. Try again when you’re back online.'
	);
	// The line under the sheet's title gives the alert its room.
	const alert = (await sheet.getByRole('alert').boundingBox())!;
	const line = (await sheet.getByText(/^Times are in /).boundingBox())!;
	expect(line.y - alert.y - alert.height).toBeGreaterThanOrEqual(12);
	await expect(volume).toHaveValue('95');
	await context.setOffline(false);
	await save.click();
	await expect(toast(page, 'Bottle logged · 95 ml')).toBeVisible();
	expect(await bottles(page, kid)).toBe(1);
});

test('a bottle whose answer was lost is not told as not saved, and is on Home once the sheet has closed', async ({
	page
}) => {
	const kid = await anasKid(page);
	const { sheet, volume, save } = await openBottle(page, kid);
	await page.route(action('save'), lose);
	await save.click();
	await expect(sheet.getByRole('alert')).toHaveText(NO_ANSWER);
	await expect(volume).toHaveValue('95');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Today' })).toContainText('95 ml');
	expect(await bottles(page, kid)).toBe(1);
});

// The forms that add an entry, the least each one takes, and the list and the path that show what it stored.
const ADDS: Record<
	string,
	{ list: string; entry: string; fill: (page: Page) => Promise<unknown> }
> = {
	'log/diapers': {
		list: 'timeline',
		entry: 'log/diapers',
		fill: (page) => page.getByRole('radio', { name: 'Wet' }).check()
	},
	'growth/new': {
		list: 'growth',
		entry: 'growth',
		fill: (page) => page.getByRole('textbox', { name: 'Head circumference' }).fill('40')
	},
	'medication/new': {
		list: 'medication',
		entry: 'medication',
		fill: async (page) => {
			await page.getByLabel('Name', { exact: true }).fill('Vitamin D');
			await page.getByLabel('Dose', { exact: true }).fill('400 IU');
		}
	},
	'milestones/new': {
		list: 'milestones',
		entry: 'milestones',
		fill: (page) => page.locator('[name="text"]').fill('Waves')
	},
	'vaccines/new': {
		list: 'vaccines',
		entry: 'vaccines',
		fill: (page) => page.locator('[name="antigens"][value="typhoid"]').check()
	},
	'visits/new': {
		list: 'visits',
		entry: 'visits',
		fill: (page) => page.locator('[name="kind"][value="other"]').check()
	}
};
for (const [form, { list, entry, fill }] of Object.entries(ADDS)) {
	test(`saved again after its answer was lost, ${form} stores one entry`, async ({ page }) => {
		const kid = await anasKid(page);
		await page.goto(`/kids/${kid.id}/${form}`);
		await page.waitForLoadState('networkidle');
		await fill(page);
		const save = page.getByRole('main').getByRole('button', { name: 'Save', exact: true });
		await page.route(action('save'), lose);
		await save.click();
		await expect(page.getByRole('main').getByRole('alert')).toHaveText(NO_ANSWER);
		await page.unrouteAll({ behavior: 'wait' });
		await save.click();
		await expect(page).not.toHaveURL((url) => url.pathname.endsWith(form));
		const html = await (await page.request.get(`/kids/${kid.id}/${list}`)).text();
		const stored = html.matchAll(new RegExp(`href="[^"]*/${entry}/([0-9a-f-]{36})["?]`, 'g'));
		expect(new Set([...stored].map(([, id]) => id)).size).toBe(1);
	});
}

for (const [when, changed, cleos] of [
	['after its answer was lost', false, false],
	['after its answer was lost and a change', true, false],
	['after its answer was lost and an outcome of Cleo', false, true],
	['after its answer was lost, an outcome of Cleo and a change', true, true]
] as const) {
	test(`a visit recorded again ${when} adds its course once`, async ({ page, browser }) => {
		const kid = await anasKid(page);
		if (cleos) await share(page, kid.id, cleo.username, 'Caregiver');
		const visits = `/kids/${kid.id}/visits`;
		await postRedirect(page, `${visits}/new?/save`, {
			starts_at: new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 16),
			duration_min: '30',
			kind: 'well_child'
		});
		const html = await (await page.request.get(visits)).text();
		const [visit] = html.match(new RegExp(`${visits}/[0-9a-f-]{36}`))!;
		const link = (p: Page) => p.getByRole('link', { name: 'Record the visit' });
		const sheet = await openSheet(page, visit, link, 'After the visit');
		await sheet.getByRole('checkbox', { name: 'Add a medication', exact: true }).check();
		const course = sheet.getByRole('group', { name: 'Medication 1', exact: true });
		await course.getByLabel('Name', { exact: true }).fill('Amoxicillin');
		await course.getByLabel('Dose', { exact: true }).fill('5 ml');
		const save = sheet.getByRole('button', { name: 'Save', exact: true });
		await page.route(action('save'), lose);
		await save.click();
		await expect(sheet.getByRole('alert')).toHaveText(NO_ANSWER);
		await page.unrouteAll({ behavior: 'wait' });
		if (cleos) {
			const context = await browser.newContext({ storageState: cleo.state });
			await postRedirect(await context.newPage(), `${visit}/outcome?/save`, {
				'idempotency-key': crypto.randomUUID(),
				revision: '1',
				outcome_notes: 'Ear infection'
			});
			await context.close();
		}
		if (changed) await course.getByLabel('Dose', { exact: true }).fill('7 ml');
		await save.click();
		if (changed) {
			await expect(sheet.getByRole('alert')).toHaveText(ALREADY_SAVED);
			await expect(course.getByLabel('Dose', { exact: true })).toHaveValue('7 ml');
		} else {
			await expect(toast(page, 'Visit recorded')).toBeVisible();
			await expect(sheet).toHaveCount(0);
		}
		if (cleos) {
			await page.goto(visit);
			await expect(page.getByRole('main')).toContainText('Ear infection');
		}
		await page.goto(`/kids/${kid.id}/medication`);
		await expect(page.getByRole('heading', { level: 3, name: 'Amoxicillin' })).toHaveCount(1);
		await expect(page.getByRole('main')).toContainText('5 ml');
	});
}

test('a bottle saved again after a change says that it was saved before, with the old values', async ({
	page
}) => {
	const kid = await anasKid(page);
	const { sheet, volume, save } = await openBottle(page, kid);
	await page.route(action('save'), lose);
	await save.click();
	await expect(sheet.getByRole('alert')).toHaveText(NO_ANSWER);
	await page.unrouteAll({ behavior: 'wait' });
	await volume.fill('120');
	await save.click();
	await expect(sheet.getByRole('alert')).toHaveText(ALREADY_SAVED);
	await expect(volume).toHaveValue('120');
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(page.getByRole('region', { name: 'Today' })).toContainText('95 ml');
	expect(await bottles(page, kid)).toBe(1);
	// The next sheet adds a bottle of its own.
	const next = await openBottle(page, kid);
	await next.save.click();
	await expect(toast(page, 'Bottle logged · 95 ml')).toBeVisible();
	expect(await bottles(page, kid)).toBe(2);
});

test('the advanced form of a bottle keeps its sheet when it is refused', async ({ page }) => {
	const kid = await anasKid(page);
	await openHome(page, kid);
	const link = (p: Page) => p.getByRole('link', { name: 'Bottle' });
	const sheet = await openSheet(page, `/kids/${kid.id}`, link, 'Log a bottle');
	await sheet.getByRole('link', { name: 'Advanced: volume per source' }).click();
	await expect(sheet.locator('input[name="advanced"]')).toHaveCount(1);
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(sheet.getByRole('alert').first()).toHaveText('Check the fields with a message.');
	await expect(sheet).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: 'Log a bottle' })).toHaveCount(0);
});

test('a refusal in a long sheet has its first field in view and in focus', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const kid = await anasKid(page);
	const link = (p: Page) => p.getByRole('link', { name: 'Edit details' });
	const sheet = await openSheet(page, `/kids/${kid.id}/profile`, link, 'Edit details');
	const name = sheet.getByLabel('Name', { exact: true });
	await name.fill(' ');
	await sheet.getByLabel('Birth date').fill('2099-01-01');
	await sheet.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(name).toBeFocused();
	await expect(name).toBeInViewport();
	// Every refused field has its message, not only the first.
	await expect(name).toHaveAccessibleDescription(/Enter a name of 1 to 64 characters/);
	await expect(sheet.getByLabel('Birth date')).toHaveAccessibleDescription(
		/Enter a birth date from 1900-01-01 to today/
	);
});

test('a bottle too large and too far ahead has both messages at once', async ({ page }) => {
	const kid = await anasKid(page);
	const { sheet, volume, save } = await openBottle(page, kid);
	await volume.fill('99999');
	const ahead = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 16);
	await sheet.locator('input[name="at"]').fill(ahead);
	await save.click();
	await expect(volume).toHaveAttribute('aria-invalid', 'true');
	await expect(sheet.locator('input[name="at"]')).toHaveAttribute('aria-invalid', 'true');
});

test('nothing is sent once somebody else has signed in on this device', async ({ page }) => {
	const kid = await anasKid(page);
	const { sheet, volume, save } = await openBottle(page, kid);
	await page.context().addCookies(cleo.state.cookies);
	await save.click();
	const alert = sheet.getByRole('alert');
	await expect(alert).toHaveText(
		/^\s*Couldn’t save\.\s*Someone else is signed in on this device\.\s*Reload\s*$/
	);
	await expect(alert.getByRole('link')).toHaveCount(0);
	await expect(volume).toHaveValue('95');
	await page.context().addCookies(ana.state.cookies);
	await save.click();
	await expect(toast(page, 'Bottle logged · 95 ml')).toBeVisible();
	expect(await bottles(page, kid)).toBe(1);
});

/** A bottle deleted from its sheet over the Timeline: its toast has the Undo. */
async function deleteBottle(page: Page, kid: { id: string }) {
	await postRedirect(page, `/kids/${kid.id}/log/bottles?/save`, {
		contents: ['formula'],
		volume: '95',
		volume_unit: 'ml'
	});
	const link = (p: Page) => p.getByRole('main').getByRole('link', { name: /Bottle 95 ml/ });
	const sheet = await openSheet(page, `/kids/${kid.id}/timeline`, link, /bottle/i);
	await sheet.getByText('Delete this entry', { exact: true }).click();
	await sheet.getByRole('button', { name: 'Yes, delete this entry' }).click();
	await expect(toast(page, 'Entry deleted')).toBeVisible();
	return toast(page, 'Entry deleted').getByRole('button', { name: 'Undo' });
}

test('Undo over an open sheet leaves what is typed in it, with an answer and without', async ({
	page
}) => {
	for (const lost of [false, true]) {
		const kid = await anasKid(page);
		const undo = await deleteBottle(page, kid);
		await page.getByRole('link', { name: 'Home', exact: true }).first().click();
		await page.getByRole('main').getByRole('link', { name: 'Diaper' }).click();
		const sheet = page.getByRole('dialog', { name: 'Log a diaper' });
		await sheet.getByLabel('Note', { exact: true }).fill('typed');
		if (lost) await page.route(action('save'), lose);
		await undo.click();
		await expect(
			toasts(page).filter({ hasText: lost ? NO_ANSWER : 'Entry restored' })
		).toBeVisible();
		await expect(sheet.getByLabel('Note', { exact: true })).toHaveValue('typed');
		await page.unrouteAll();
		expect(await bottles(page, kid)).toBe(1);
	}
});

// What a person logged is what the Undo of its delete logs again: every content, and the unit that was typed.
test('Undo gives a deleted entry back as it was typed', async ({ page }) => {
	test.slow();
	await signedInParent(page, 'Undine');
	const kid = await newKid(page);
	const bottle = { volume: '3.3', volume_unit: 'floz' };
	const both = ['breast_milk', 'formula'];
	const perSource = { advanced: '1', sources_breast_milk: '1.1', sources_formula: '2.2' };
	const entries: [string, Record<string, string | string[]>, RegExp][] = [
		['bottles', { ...bottle, contents: both }, /Bottle 98 ml/],
		['bottles', { ...bottle, volume: '', contents: both, ...perSource }, /Bottle 98 ml/],
		[
			'pumping',
			{
				duration_minutes: '10',
				advanced: '1',
				volume_unit: 'floz',
				sides_left: '1.1',
				sides_right: '2.2'
			},
			/Pumping.* 98 ml/
		],
		[
			'symptoms',
			{ symptom: 'fever', temperature: '101.4', temperature_unit: 'f', method: 'rectal' },
			/38\.56/
		]
	];
	const last = async () => {
		const html = await (await page.request.get(`/kids/${kid.id}/timeline`)).text();
		return /\/kids\/[^/"]+\/log\/[a-z]+\/[A-Za-z0-9-]{8,}/.exec(html)![0];
	};
	// The amounts are read in the unit they were typed in: only there are they exact.
	const stored = async () => {
		await setUnits(page, { Volume: 'fl oz', Temperature: '°F' });
		await page.goto(await last());
		const values = await page
			.getByRole('main')
			.locator('form')
			.first()
			.evaluate((form) => [...new FormData(form as HTMLFormElement)].map(([k, v]) => `${k}=${v}`));
		await setUnits(page, { Volume: 'ml', Temperature: '°C' });
		return values;
	};
	for (const [kind, fields, shown] of entries) {
		await postRedirect(page, `/kids/${kid.id}/log/${kind}?/save`, fields);
		const before = await stored();
		const link = (p: Page) => p.getByRole('main').getByRole('link', { name: shown });
		const sheet = await openSheet(page, `/kids/${kid.id}/timeline`, link, /./);
		await sheet.getByText('Delete this entry', { exact: true }).click();
		await sheet.getByRole('button', { name: 'Yes, delete this entry' }).click();
		await toast(page, 'Entry deleted').getByRole('button', { name: 'Undo' }).click();
		await expect.soft(toast(page, 'Entry restored'), `${kind} is restored`).toBeVisible();
		if (!(await toast(page, 'Entry restored').count())) continue;
		expect.soft(await stored(), `${kind} as it was typed`).toEqual(before);
		await postRedirect(page, `${await last()}?/delete`, {});
	}
});

for (const where of ['in its sheet', 'as a page'] as const) {
	test(`Access ${where} keeps a typed username over a role change and its Undo`, async ({
		page
	}) => {
		const kid = await anasKid(page);
		await share(page, kid.id, cleo.username, 'Caregiver');
		const access = `/kids/${kid.id}/access`;
		let at = page.getByRole('main');
		if (where === 'in its sheet') {
			const link = (p: Page) => p.getByRole('link', { name: 'Manage access' });
			at = await openSheet(page, `/kids/${kid.id}/profile`, link, 'Access');
		} else {
			await page.goto(access);
			await page.waitForLoadState('networkidle');
		}
		const username = at.getByLabel('Username');
		await username.fill('typed.before');
		await at.getByRole('radio', { name: 'Guardian', exact: true }).check();
		const cleos = at.getByRole('listitem').filter({ hasText: cleo.username });
		await cleos.getByRole('button', { name: /guardian/i }).click();
		await expect(toast(page, 'Role changed')).toBeVisible();
		await expect(cleos).toContainText('Guardian');
		await expect(username).toHaveValue('typed.before');
		await toast(page, 'Role changed').getByRole('button', { name: 'Undo' }).click();
		await expect(cleos).toContainText('Caregiver');
		await expect(username).toHaveValue('typed.before');
		await expect(at.getByRole('radio', { name: 'Guardian', exact: true })).toBeChecked();
	});
}

test('Undo of a role change puts back the role of before the tap, whatever the list shows by the answer', async ({
	page
}) => {
	const kid = await anasKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	await page.goto(`/kids/${kid.id}/access`);
	await page.waitForLoadState('networkidle');
	const cleos = page.getByRole('main').getByRole('listitem').filter({ hasText: cleo.username });
	const { release } = await hold(page, 'role');
	await cleos.getByRole('button', { name: 'Make Cleo a guardian' }).click();
	// Another change loads the list, which has the new role before its answer is here.
	await page.getByLabel('Username').fill(uma.username);
	await page.getByRole('button', { name: 'Give access' }).click();
	await expect(cleos).toContainText('Guardian');
	release();
	await toast(page, 'Role changed').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Role restored')).toBeVisible();
	await expect(cleos).toContainText('Caregiver');
	await page.reload();
	await expect(cleos).toContainText('Caregiver');
});

test('a second tap on Remove access removes nobody else', async ({ page, browser }) => {
	const kid = await anasKid(page);
	for (const parent of [cleo, await otherParent(browser), await otherParent(browser)])
		await share(page, kid.id, parent.username, 'Caregiver');
	await slowly(page, 40);
	const people = page.getByRole('list', { name: 'People with access' }).getByRole('listitem');
	for (const [gap, left] of [
		[300, 3],
		[600, 2]
	]) {
		await page.goto(`/kids/${kid.id}/access`);
		await page.waitForLoadState('networkidle');
		await tapTwice(page, page.getByRole('button', { name: /^Remove .* access/ }).first(), gap);
		await expect(toast(page, 'Access removed').first()).toBeVisible();
		await page.waitForTimeout(1500);
		await page.reload();
		await expect(people, `${gap} ms`).toHaveCount(left);
	}
});

test('access that is gone already is said to be removed, and its Undo gives it back', async ({
	page
}) => {
	const kid = await anasKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	const access = `/kids/${kid.id}/access`;
	await page.goto(access);
	await page.waitForLoadState('networkidle');
	const cleos = page.getByRole('main').getByRole('listitem').filter({ hasText: cleo.username });
	const parent_id = await cleos.locator('input[name="parent_id"]').inputValue();
	await page.request.post(`${access}?/remove`, {
		form: { parent_id },
		headers: { origin: new URL(page.url()).origin }
	});
	await cleos.getByRole('button', { name: 'Remove Cleo’s access' }).click();
	await expect(toast(page, 'Access removed')).toBeVisible();
	await expect(cleos).toHaveCount(0);
	await toast(page, 'Access removed').getByRole('button', { name: 'Undo' }).click();
	await expect(cleos).toContainText('Caregiver');
	// The child itself is still a page that is not found.
	expect(
		(
			await page.request.post('/kids/00000000-0000-0000-0000-000000000000/access?/remove', {
				form: { parent_id },
				headers: { origin: new URL(page.url()).origin, accept: 'text/html' }
			})
		).status()
	).toBe(404);
});

test('giving access to a person who has it changes the role or nothing, and Undo never removes them', async ({
	page
}) => {
	const kid = await anasKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	await page.goto(`/kids/${kid.id}/access`);
	await page.waitForLoadState('networkidle');
	const cleos = page.getByRole('main').getByRole('listitem').filter({ hasText: cleo.username });
	const give = async (role: string) => {
		await page.getByLabel('Username').fill(` ${cleo.username.toUpperCase()}`);
		await page.getByRole('radio', { name: role, exact: true }).check();
		await page.getByRole('button', { name: 'Give access' }).click();
	};
	await give('Guardian');
	await expect(toast(page, 'Role changed')).toBeVisible();
	await expect(cleos).toContainText('Guardian');
	await toast(page, 'Role changed').getByRole('button', { name: 'Undo' }).click();
	await expect(toast(page, 'Role restored')).toBeVisible();
	await expect(cleos).toContainText('Caregiver');

	await give('Caregiver');
	const same = toast(page, 'Cleo already has access as a caregiver');
	await expect(same).toBeVisible();
	await expect(same.getByRole('button', { name: 'Undo' })).toHaveCount(0);
	await expect(cleos).toContainText('Caregiver');
});

test('Leave on Access asks first, with what it costs before its button', async ({ page }) => {
	const kid = await anasKid(page, { name: 'Leo' });
	await share(page, kid.id, cleo.username, 'Guardian');
	await page.goto(`/kids/${kid.id}/access`);
	await page.waitForLoadState('networkidle');
	const own = page.getByRole('main').getByRole('listitem').filter({ hasText: ana.username });
	const yes = own.getByRole('button', { name: 'Leave Leo', exact: true });
	const leave = own.getByText('Leave', { exact: true });
	const cost =
		'You will stop seeing Leo. Entries stay for everyone else, and a guardian can invite you again.';
	await expect(yes).toBeHidden();
	await leave.click();
	await expect(page).toHaveURL(`/kids/${kid.id}/access`);
	await expect(own.getByText(cost)).toBeVisible();
	await expect(yes).toBeVisible();
	await expectAccessible(page);
	await own.getByRole('link', { name: 'Cancel' }).click();
	await expect(yes).toBeHidden();
	await expect(leave).toBeFocused();
	await leave.click();
	await yes.click();
	await expect(toast(page, 'You left')).toBeVisible();
	await expect(page).not.toHaveURL(new RegExp(kid.id));
});

test('the Access sheet stays closed when its new list comes after it was closed', async ({
	page
}) => {
	const kid = await anasKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	const link = (p: Page) => p.getByRole('link', { name: 'Manage access' });
	const sheet = await openSheet(page, `/kids/${kid.id}/profile`, link, 'Access');
	let release = () => {};
	const released = new Promise<void>((done) => (release = done));
	const list = (url: URL) => url.pathname === `/kids/${kid.id}/access/__data.json`;
	await page.route(list, async (route) => {
		const response = await route.fetch();
		await released;
		await route.fulfill({ response });
	});
	const asked = page.waitForRequest((r) => list(new URL(r.url())));
	const answered = page.waitForResponse((r) => list(new URL(r.url())));
	await sheet.getByRole('button', { name: 'Make Cleo a guardian' }).click();
	await asked;
	await sheet.getByRole('button', { name: 'Close' }).click();
	await expect(sheet).toHaveCount(0);
	release();
	await (await answered).finished();
	// The page under it catches up, and the sheet does not come back with it.
	await expect(page.getByRole('listitem').filter({ hasText: cleo.username })).toContainText(
		'Guardian'
	);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('leaving a child says so on the page that it leads to', async ({ page }) => {
	const kid = await anasKid(page);
	await share(page, kid.id, cleo.username, 'Caregiver');
	await asParent(page, cleo);
	await openHome(page, kid);
	await page.getByText('Leave this child', { exact: true }).click();
	await page.getByRole('button', { name: `Yes, leave ${kid.name}` }).click();
	await expect(toast(page, 'You left')).toBeVisible();
	await expect(page).not.toHaveURL(new RegExp(kid.id));
	await expect(page).not.toHaveURL(/saved=/);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the page that a save leads to says once what was saved', async ({ page }) => {
		const kid = await anasKid(page);
		const status = page.getByRole('main').getByRole('status');
		await page.goto(`/kids/${kid.id}/growth/new`);
		await page.getByRole('textbox', { name: 'Head circumference' }).fill('40');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page).toHaveURL(/[?&]saved=/);
		await expect(status).toHaveText('Measurement added');
		// The address outlives the news: neither loading it again nor a bookmark of it says it again.
		await page.reload();
		await expect(status).toHaveCount(0);
		await page.goto(`/kids/${kid.id}?saved=Entry+added`);
		await expect(status).toHaveCount(0);

		await postRedirect(page, `/kids/${kid.id}/log/sleep?/save`, { started_at: '', ended_at: '' });
		await page.goto(`/kids/${kid.id}`);
		await page.getByRole('button', { name: 'End sleep' }).click();
		await expect(status).toHaveText(/^Slept /);
		await page.goto(`/kids/${kid.id}`);
		await expect(status).toHaveCount(0);
		// Only a word of the list is shown, never what somebody put into a link.
		await page.goto(`/kids/${kid.id}?saved=Call+me`);
		await expect(status).toHaveCount(0);
		await expect(page.getByText('Call me')).toHaveCount(0);
	});

	test('a refused bottle that is saved again and sent twice is one bottle', async ({ page }) => {
		const kid = await anasKid(page);
		const path = `/kids/${kid.id}/log/bottles`;
		await page.goto(path);
		const key = page.locator('input[name="idempotency-key"]');
		const sent = await key.inputValue();
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page.getByRole('alert').first()).toBeVisible();
		await expect(key).toHaveValue(sent);
		const fields = {
			'idempotency-key': sent,
			at: `${new Date().toISOString().slice(0, 10)}T00:00`,
			contents: 'formula',
			volume: '95',
			volume_unit: 'ml'
		};
		for (let n = 0; n < 2; n++) await postRedirect(page, `${path}?/save`, fields);
		expect(await bottles(page, kid)).toBe(1);
	});

	test('a refused course names what to do above its fields', async ({ page }) => {
		const kid = await anasKid(page);
		await page.goto(`/kids/${kid.id}/medication/new`);
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page.getByRole('alert').first()).toHaveText('Check the fields with a message.');
		await expect(page.getByLabel('Name', { exact: true })).toHaveAttribute('aria-invalid', 'true');
	});
});
