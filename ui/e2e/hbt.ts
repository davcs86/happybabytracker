import { randomBytes } from 'node:crypto';
import {
	expect,
	test as base,
	type Browser,
	type BrowserContext,
	type BrowserContextOptions,
	type Locator,
	type Page
} from '@playwright/test';
import { expectAccessible } from './accessible';
import { origin, ownAddress, person, signIn } from './env';

// The legacy specs' helpers, on the kit harness: people and children are made through the app itself, as the admin
// and a parent make them, never as fixed accounts.

/** A username no account holds: the API's rule (3 to 32 of a–z, 0–9, dot, underscore, hyphen). */
export const freshUsername = (prefix = 'p') => `${prefix}-${randomBytes(4).toString('hex')}`;

/** A one-time link: an invite or a reset, its token 43 base64url characters. */
export const LINK = /\/(invite|reset)\/[A-Za-z0-9_-]{43}$/;

// Waits for the action's response: an assertion the previous submit already satisfied cannot.
export async function submit(button: Locator) {
	const page = button.page();
	const response = page.waitForResponse(
		(r) => r.request().method() === 'POST' && new URL(r.url()).search.startsWith('?/')
	);
	await button.click();
	await (await response).finished();
	// A toast under the pointer stays until the pointer leaves it.
	await page.mouse.move(0, 0);
}

// A field error is the field's accessible description and marks the field invalid.
export async function expectFieldError(field: Locator, message: string) {
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	const escaped = message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	await expect(field).toHaveAccessibleDescription(new RegExp(escaped));
}

/** The admin's parents list, signed in as the run's admin (scripts/ui-e2e.sh's person holds the admin role). */
export async function asAdmin(page: Page) {
	await signIn(page, person);
	await page.goto('/admin/parents');
	await expect(page.getByRole('heading', { name: 'Parents', level: 1 })).toBeVisible();
}

export const parentRow = (page: Page, username: string) =>
	page.getByRole('listitem').filter({ has: page.getByText(username, { exact: true }) });

// The create form sits in a disclosure that a refused submit leaves open.
export async function addParent(page: Page, username: string, displayName: string) {
	if (!(await page.getByLabel('Username').isVisible())) {
		await page.locator('summary', { hasText: 'Create parent' }).click();
	}
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Display name').fill(displayName);
	await submit(page.getByRole('button', { name: 'Create parent' }));
}

/** The one-time link as it is shown once: in its sheet, or without JavaScript in its region. */
export const shownLink = (page: Page) => page.getByRole('textbox', { name: 'One-time link' });

/** A context's storage with no cookie: no one signed in. */
const NO_STATE = { cookies: [], origins: [] };

/** A new parent the admin creates, and the invite link shown once. */
export async function createParent(
	browser: Browser,
	displayName = 'Parent',
	options: BrowserContextOptions = {}
) {
	// A context starts from the test's storage state: under a parent's (test.use), the admin's sign-in would end it.
	const context = await browser.newContext({ ...options, storageState: NO_STATE });
	const page = await context.newPage();
	await asAdmin(page);
	const username = freshUsername();
	await addParent(page, username, displayName);
	const link = await shownLink(page).inputValue();
	await context.close();
	return { username, displayName, link: new URL(link).pathname };
}

/** A parent who redeemed their invite with a password, signed in on page. */
export async function signedInParent(
	page: Page,
	displayName = 'Parent',
	options: BrowserContextOptions = {}
) {
	const browser = page.context().browser();
	if (!browser) throw new Error('no browser');
	const parent = await createParent(browser, displayName, options);
	const password = randomBytes(12).toString('hex');
	// The API limits redemptions per client address: each parent redeems from an address of its own.
	await page.context().setExtraHTTPHeaders(ownAddress(`redeem ${parent.username}`));
	await page.goto(parent.link);
	await page.getByLabel('New password').fill(password);
	await page.getByLabel('Repeat the password').fill(password);
	await page.getByRole('button', { name: 'Set password' }).click();
	await page.waitForURL((u) => !u.pathname.startsWith('/invite/'));
	return { ...parent, password };
}

/** A child the signed-in parent adds through Add a child, as its guardian; its id from the page it lands on. */
export async function addKid(
	page: Page,
	kid: { name: string; birthDate: string; sex?: 'Female' | 'Male'; timeZone?: string } = {
		name: `Kid ${randomBytes(2).toString('hex')}`,
		birthDate: '2026-06-01'
	}
) {
	await page.goto('/kids/new');
	await page.getByLabel('Name').fill(kid.name);
	await page.getByLabel('Birth date').fill(kid.birthDate);
	await page.getByLabel(kid.sex ?? 'Female', { exact: true }).check();
	if (kid.timeZone) await page.getByLabel('Time zone').selectOption(kid.timeZone);
	await page.getByRole('button', { name: 'Add child' }).click();
	await page.waitForURL((u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new');
	const id = new URL(page.url()).pathname.split('/')[2];
	return { ...kid, id };
}

/** A parent made once and shared by tests (B9c): its sign-in kept as storage state, for `test.use` or a context. */
export type SharedParent = Awaited<ReturnType<typeof signedInParent>> & {
	state: Awaited<ReturnType<BrowserContext['storageState']>>;
};

export async function sharedParent(
	browser: Browser,
	displayName = 'Parent',
	options: BrowserContextOptions = {}
): Promise<SharedParent> {
	const context = await browser.newContext({ ...options, storageState: NO_STATE });
	const page = await context.newPage();
	const parent = await signedInParent(page, displayName, options);
	// Signed in: the parent's welcome, not the sign-in page.
	await page.goto('/');
	await expect(page.getByRole('heading', { name: `Welcome, ${displayName}` })).toBeVisible();
	const state = await context.storageState();
	await context.close();
	return { ...parent, state };
}

const parents: Partial<Record<string, SharedParent>> = {};
const parentNamed = async (name: string, browser: Browser, options: BrowserContextOptions) =>
	(parents[name] ??= await sharedParent(browser, name, options));

/**
 * `test` with three parents made once per worker, on first use, and kept for the worker's later tests: Ana, Cleo and
 * Dan. A test that uses one makes its own child, so tests sharing a parent never see each other's entries. They are
 * made before the test's own context, so the context options are passed: newContext has no defaults yet.
 */
export const parentsTest = base.extend<{
	ana: SharedParent;
	cleo: SharedParent;
	dan: SharedParent;
}>({
	ana: async ({ browser, baseURL, extraHTTPHeaders }, use) =>
		use(await parentNamed('Ana', browser, { baseURL, extraHTTPHeaders })),
	cleo: async ({ browser, baseURL, extraHTTPHeaders }, use) =>
		use(await parentNamed('Cleo', browser, { baseURL, extraHTTPHeaders })),
	dan: async ({ browser, baseURL, extraHTTPHeaders }, use) =>
		use(await parentNamed('Dan', browser, { baseURL, extraHTTPHeaders }))
});

/** A page signed in as a shared parent, in a context of its own; close it with `page.context().close()`. */
export async function pageAs(browser: Browser, parent: SharedParent) {
	const context = await browser.newContext({ storageState: parent.state });
	return context.newPage();
}

/**
 * Posts a page's form action as a browser without JavaScript sends it: each field by the form's name, repeated for a
 * list (a bottle's contents), an undefined one left out. path names the action (`…?/save`); redirects are not
 * followed, and the response is returned as it came.
 */
export async function postForm(
	page: Page,
	path: string,
	fields: Record<string, string | string[] | undefined>
) {
	const body = new URLSearchParams();
	for (const [name, value] of Object.entries(fields)) {
		for (const v of [value ?? []].flat()) body.append(name, v);
	}
	return page.request.post(path, {
		data: body.toString(),
		// text/html: a browser's form post, answered with the 303; */* would get the JSON an enhanced form reads.
		headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html', origin },
		maxRedirects: 0
	});
}

/** postForm for an action that saves: it must answer with a 303, and where that goes is returned. */
export async function postRedirect(
	page: Page,
	path: string,
	fields: Record<string, string | string[] | undefined>
) {
	const response = await postForm(page, path, fields);
	expect(response.status(), `${path} did not save`).toBe(303);
	return response.headers()['location'];
}

/**
 * The query without what was saved, which only a page without JavaScript carries (lib/server/saved.ts): the title of
 * such a test, or of the group it is in, says so. Elsewhere it stays, and the address is not the one expected.
 */
export const searchOf = (url: URL) =>
	base.info().titlePath.some((title) => title.includes('without JavaScript'))
		? url.search.replace(/[?&]saved=[^&]+$/, '')
		: url.search;

/** Logs an entry through the tracker form's plain POST; returns the timeline day the save redirects to. */
export const logEntry = (
	page: Page,
	kidId: string,
	kind: string,
	fields: Record<string, string | string[]>
) => postRedirect(page, `/kids/${kidId}/log/${kind}?/save`, fields);

/** The signed-in parent's units, saved through the account's Details section. */
export async function setUnits(
	page: Page,
	units: Partial<Record<'Weight' | 'Length' | 'Volume' | 'Temperature', string>>
) {
	await page.goto('/account/profile');
	await page.waitForLoadState('networkidle');
	for (const [label, value] of Object.entries(units)) {
		await page.getByLabel(label, { exact: true }).selectOption({ label: value });
	}
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Saved' })).toBeVisible();
}

/** A child's tracker modules, ticked or not on its Modules page and saved. */
export async function setModules(page: Page, kidId: string, modules: Record<string, boolean>) {
	await page.goto(`/kids/${kidId}/modules`);
	await page.waitForLoadState('networkidle');
	for (const [name, on] of Object.entries(modules)) {
		await page.getByRole('checkbox', { name, exact: true }).setChecked(on);
	}
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
}

/** A date n days before today, in UTC, as a date input takes it: for a child's age. */
export function daysAgo(n: number) {
	return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

/** Gives username access to the child, as its guardian does on the Access page. */
export async function share(
	page: Page,
	kidId: string,
	username: string,
	role: 'Caregiver' | 'Guardian'
) {
	await page.goto(`/kids/${kidId}/access`);
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Username').fill(username);
	await page.getByRole('radio', { name: role, exact: true }).check();
	await submit(page.getByRole('button', { name: 'Give access', exact: true }));
	await expect(page.getByRole('alert')).toHaveCount(0);
}

// Hydration resets prefilled controls, then drops the SSR value or checked attribute: edit them after.
export const untilHydrated = (input: Locator, attribute: 'value' | 'checked' = 'value') =>
	expect(input).not.toHaveAttribute(attribute);

/** The 404 page at path: its status, heading and axe; its text, to compare one 404 with another. */
export async function expectNotFoundPage(page: Page, path: string) {
	const response = await page.goto(path);
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
	await expectAccessible(page);
	return page.locator('body').innerText();
}

// A form link opens a sheet once the page has hydrated; a click before that loads the page, so load again.
export async function openSheet(
	page: Page,
	from: string,
	link: (page: Page) => Locator,
	name: string | RegExp
) {
	const sheet = page.getByRole('dialog', { name }).and(page.locator('[data-state="open"]'));
	await expect(async () => {
		await page.goto(from);
		await link(page).click();
		await expect(sheet).toBeVisible({ timeout: 1500 });
	}).toPass();
	return sheet;
}

/** Each answer to a form and each load of a page's data comes ms later, as over a phone's connection. */
export const slowly = (page: Page, ms: number) =>
	page.route(
		(url) => url.search.startsWith('?/') || url.pathname.endsWith('/__data.json'),
		async (route) => {
			await new Promise((done) => setTimeout(done, ms));
			// The page may have been left meanwhile.
			await route.continue().catch(() => {});
		}
	);

/** Two taps of a finger on one spot: the second is on whatever stands there by then. */
export async function tapTwice(page: Page, button: Locator, gap: number) {
	await button.scrollIntoViewIfNeeded();
	const box = (await button.boundingBox())!;
	const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await tap();
	await page.waitForTimeout(gap);
	await tap();
}

/** Puts the page out of sight or back in it, as a locked phone does. */
export const sight = (page: Page, hidden: boolean) =>
	page.evaluate((hidden) => {
		Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
		document.dispatchEvent(new Event('visibilitychange'));
	}, hidden);
/** The page is seen again after six minutes out of sight, by the test's page.clock. */
export async function seenAgain(page: Page) {
	await sight(page, true);
	await page.clock.runFor(6 * 60_000);
	await sight(page, false);
}

/** The page is no wider than the viewport: nothing overflows sideways. */
export const overflows = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

/** A link's target as a path: the raw href is relative before hydration and absolute after it. */
export const pathOf = (link: Locator) =>
	link.evaluate((a) => new URL((a as HTMLAnchorElement).href).pathname);

// B9c's helpers, for the remaining legacy specs.

/** The admin's parents list in a context of its own, for a test that acts as a parent meanwhile. */
export async function adminPage(browser: Browser) {
	const context = await browser.newContext();
	const page = await context.newPage();
	await asAdmin(page);
	return page;
}

/** A parent who redeemed their invite, signed in on a page of their own (closed with page.context().close()). */
export async function otherParent(browser: Browser, displayName = 'Parent') {
	const page = await (await browser.newContext()).newPage();
	return { page, ...(await signedInParent(page, displayName)) };
}

/** Signs a parent in through the kit's form, as a person does, from a client address of its own. */
export async function signInParent(page: Page, who: { username: string; password: string }) {
	await page
		.context()
		.setExtraHTTPHeaders(ownAddress(`sign in ${who.username} ${randomBytes(4).toString('hex')}`));
	await page.goto('/login');
	await page.getByLabel('Username').fill(who.username);
	await page.getByLabel('Password').fill(who.password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL((u) => u.pathname !== '/login');
}

/** The one-time link the admin's row action shows (New reset link, New invite link), as a path. */
export async function newLink(admin: Page, username: string, kind: 'reset' | 'invite') {
	await admin.goto('/admin/parents');
	await parentRow(admin, username)
		.getByRole('button', { name: new RegExp(`^New ${kind} link`) })
		.click();
	return new URL(await shownLink(admin).inputValue()).pathname;
}

/** The question that Disable in a parent's row opens. */
export async function askDisable(admin: Page, username: string) {
	await admin.waitForLoadState('networkidle');
	await parentRow(admin, username).locator('summary', { hasText: 'Disable' }).click();
	const dialog = admin.getByRole('alertdialog', { name: 'Disable parent' });
	await expect(dialog).toBeVisible();
	// A second click within half a second would not answer the question that the first one opened.
	await admin.waitForTimeout(600);
	return dialog;
}

/** The admin disables a parent from their row. */
export async function disableParent(admin: Page, username: string) {
	await admin.goto('/admin/parents');
	const dialog = await askDisable(admin, username);
	await submit(dialog.getByRole('button', { name: /^Disable / }));
	await expect(dialog).toHaveCount(0);
}

/** Where a parent lands: a child's home, or the welcome when they have no child; without JavaScript after a save too. */
export async function expectLanding(
	page: Page,
	landing: { kid: { id: string; name: string } } | { welcome: string }
) {
	if ('welcome' in landing) {
		await expect(page.getByRole('heading', { name: `Welcome, ${landing.welcome}` })).toBeVisible();
		return;
	}
	await page.waitForURL((u) => u.pathname === `/kids/${landing.kid.id}` && searchOf(u) === '');
	await expect(page.getByRole('heading', { name: landing.kid.name, level: 1 })).toBeVisible();
}

// B9c-2's helpers (the health-record specs).

/** A parent made once for a spec file (sharedParent): sign any test's page in with asParent. */
export type ParentSession = SharedParent;
export const parentSession = (browser: Browser, displayName = 'Parent') =>
	sharedParent(browser, displayName);

/** Signs page in as a parent made by parentSession or sharedParent, in place of whoever was signed in. */
export async function asParent(page: Page, parent: SharedParent) {
	// Leaves the page: an answer still under way would set the last parent's cookie again.
	await page.goto('about:blank');
	await page.context().clearCookies();
	await page.context().addCookies(parent.state.cookies);
}

export type NewKid = {
	name?: string;
	birthDate?: string;
	sex?: 'female' | 'male';
	timeZone?: string;
	gestation?: { weeks: number; days: number };
	growthSource?: string;
	vaccineSchema?: string;
};

/** A child the signed-in parent adds through the Add a child form's plain post, as its guardian. */
export async function newKid(page: Page, kid: NewKid = {}) {
	const made = {
		name: kid.name ?? `Kid ${randomBytes(2).toString('hex')}`,
		birthDate: kid.birthDate ?? '2026-06-01',
		timeZone: kid.timeZone ?? 'UTC'
	};
	const location = await postRedirect(page, '/kids/new', {
		name: made.name,
		birth_date: made.birthDate,
		sex: kid.sex ?? 'female',
		time_zone: made.timeZone,
		...(kid.gestation
			? {
					born_early: 'on',
					gestation_weeks: String(kid.gestation.weeks),
					gestation_days: String(kid.gestation.days)
				}
			: {}),
		growth_source: kid.growthSource ?? 'who',
		vaccine_schema: kid.vaccineSchema ?? ''
	});
	const id = /^\/kids\/([^/?#]+)\?saved=/.exec(location)?.[1];
	if (!id) throw new Error(`Add a child went to ${location}`);
	return { ...made, id };
}

/** The legacy suite's phone project. */
export const PHONE = { width: 390, height: 844 };
