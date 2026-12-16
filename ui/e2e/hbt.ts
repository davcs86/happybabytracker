import { randomBytes } from 'node:crypto';
import {
	expect,
	type Browser,
	type BrowserContext,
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

/** A new parent the admin creates, and the invite link shown once. */
export async function createParent(browser: Browser, displayName = 'Parent') {
	const context = await browser.newContext();
	const page = await context.newPage();
	await asAdmin(page);
	const username = freshUsername();
	await addParent(page, username, displayName);
	const link = await page
		.getByRole('region', { name: `Invite link for ${username}` })
		.getByLabel('One-time link')
		.inputValue();
	await context.close();
	return { username, displayName, link: new URL(link).pathname };
}

/** A parent who redeemed their invite with a password, signed in on page. */
export async function signedInParent(page: Page, displayName = 'Parent') {
	const browser = page.context().browser();
	if (!browser) throw new Error('no browser');
	const parent = await createParent(browser, displayName);
	const password = randomBytes(12).toString('hex');
	// The API limits redemptions per client address: each parent redeems from an address of its own.
	await page.context().setExtraHTTPHeaders(ownAddress(`redeem ${parent.username}`));
	await page.goto(parent.link);
	await page.getByLabel('New password').fill(password);
	await page.getByLabel('Confirm password').fill(password);
	await page.getByRole('button', { name: 'Set password' }).click();
	await page.waitForURL((u) => !u.pathname.startsWith('/invite/'));
	return { ...parent, password };
}

/** A child the signed-in parent adds through Add a child, as its guardian; its id from the page it lands on. */
export async function addKid(
	page: Page,
	kid: { name: string; birthDate: string; sex?: 'Female' | 'Male' } = {
		name: `Kid ${randomBytes(2).toString('hex')}`,
		birthDate: '2026-06-01'
	}
) {
	await page.goto('/kids/new');
	await page.getByLabel('Name').fill(kid.name);
	await page.getByLabel('Birth date').fill(kid.birthDate);
	await page.getByLabel(kid.sex ?? 'Female', { exact: true }).check();
	await page.getByRole('button', { name: 'Add child' }).click();
	await page.waitForURL((u) => /^\/kids\/[^/]+$/.test(u.pathname) && u.pathname !== '/kids/new');
	const id = new URL(page.url()).pathname.split('/')[2];
	return { ...kid, id };
}

// Records made through the app's own form actions, posted as a browser without JavaScript posts them: a quick way to
// set up a test's data through the UI server, the adapter and the real API (B9c).

/** Posts fields to a form action (path includes `?/action`) with page's session; redirects are not followed. */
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
		// text/html: a page's form, not use:enhance's JSON.
		headers: {
			origin,
			accept: 'text/html',
			'content-type': 'application/x-www-form-urlencoded'
		},
		maxRedirects: 0
	});
}

/** Posts a form action that answers with a redirect, and returns where it sends the browser. */
export async function postRedirect(
	page: Page,
	path: string,
	fields: Record<string, string | string[] | undefined>
) {
	const r = await postForm(page, path, fields);
	expect(r.status(), `${path}: ${r.status()}`).toBe(303);
	return r.headers()['location'];
}

/** A parent made once for a spec file: sign any test's page in with asParent, without another invite. */
export type ParentSession = Awaited<ReturnType<typeof signedInParent>> & {
	cookies: Awaited<ReturnType<BrowserContext['cookies']>>;
};

export async function parentSession(
	browser: Browser,
	displayName = 'Parent'
): Promise<ParentSession> {
	const context = await browser.newContext();
	const parent = await signedInParent(await context.newPage(), displayName);
	const cookies = await context.cookies();
	await context.close();
	return { ...parent, cookies };
}

/** Signs page in as a parent made by parentSession. */
export async function asParent(page: Page, parent: ParentSession) {
	await page.context().clearCookies();
	await page.context().addCookies(parent.cookies);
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

/** A child the signed-in parent adds through the Add a child form, as its guardian. */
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
	const id = /^\/kids\/([^/?#]+)$/.exec(location)?.[1];
	if (!id) throw new Error(`Add a child went to ${location}`);
	return { ...made, id };
}

/** The guardian on page gives username access to the child, through the access page's form. */
export async function share(
	page: Page,
	kidId: string,
	username: string,
	role: 'caregiver' | 'guardian'
) {
	const r = await postForm(page, `/kids/${kidId}/access?/add`, { username, role });
	expect(r.status()).toBe(200);
}

/** The guardian on page turns a module on or off through the modules page. */
export async function setModule(page: Page, kidId: string, label: string, enabled: boolean) {
	await page.goto(`/kids/${kidId}/modules`);
	const box = page.getByLabel(label, { exact: true });
	await box.setChecked(enabled);
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('status').filter({ hasText: /saved/i }).first()).toBeVisible();
}

// The legacy specs' page helpers (helpers.ts at eed1177), for the ported health-record specs (B9c).

// Hydration resets prefilled controls, then drops the SSR value or checked attribute: edit them after.
export const untilHydrated = (input: Locator, attribute: 'value' | 'checked' = 'value') =>
	expect(input).not.toHaveAttribute(attribute);

/** The 404 page, its status and its text: an unknown and an ungranted record read the same. */
export async function expectNotFoundPage(page: Page, path: string) {
	const response = await page.goto(path);
	expect(response?.status(), path).toBe(404);
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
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

/** Whether the page scrolls sideways. */
export const overflows = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

/** The legacy suite's phone project. */
export const PHONE = { width: 390, height: 844 };
