import { randomBytes } from 'node:crypto';
import { expect, type Browser, type Locator, type Page } from '@playwright/test';
import { ownAddress, person, signIn } from './env';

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
	await page.context().setExtraHTTPHeaders(ownAddress(`sign in ${who.username} ${randomBytes(4).toString('hex')}`));
	await page.goto('/login');
	await page.getByLabel('Username').fill(who.username);
	await page.getByLabel('Password').fill(who.password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL((u) => u.pathname !== '/login');
}

/** Gives username access to a child from its guardian's Access page. */
export async function share(
	guardian: Page,
	kidId: string,
	username: string,
	role: 'Caregiver' | 'Guardian'
) {
	await guardian.goto(`/kids/${kidId}/access`);
	await guardian.waitForLoadState('networkidle');
	await guardian.getByLabel('Username').fill(username);
	await guardian.getByRole('radio', { name: role, exact: true }).check();
	await submit(guardian.getByRole('button', { name: 'Give access', exact: true }));
}

/** The one-time link the admin's row action shows (New reset link, New invite link), as a path. */
export async function newLink(admin: Page, username: string, kind: 'reset' | 'invite') {
	await admin.goto('/admin/parents');
	await parentRow(admin, username)
		.getByRole('button', { name: new RegExp(`^New ${kind} link`) })
		.click();
	const link = await admin
		.getByRole('region', { name: `${kind === 'reset' ? 'Reset' : 'Invite'} link for ${username}` })
		.getByLabel('One-time link')
		.inputValue();
	return new URL(link).pathname;
}

/** The admin disables a parent from their row. */
export async function disableParent(admin: Page, username: string) {
	await admin.goto('/admin/parents');
	await parentRow(admin, username).locator('summary', { hasText: 'Disable' }).click();
	await submit(parentRow(admin, username).getByRole('button', { name: 'Disable' }));
}

/** The 404 page for path, as text, to compare with another: no grant reads exactly as an unknown child. */
export async function expectNotFoundPage(page: Page, path: string) {
	const response = await page.goto(path);
	expect(response?.status(), path).toBe(404);
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
	return page.locator('body').innerText();
}

/** Where a parent lands: a child's home, or the welcome when they have no child. */
export async function expectLanding(
	page: Page,
	landing: { kid: { id: string; name: string } } | { welcome: string }
) {
	if ('welcome' in landing) {
		await expect(page.getByRole('heading', { name: `Welcome, ${landing.welcome}` })).toBeVisible();
		return;
	}
	await expect(page).toHaveURL(new RegExp(`/kids/${landing.kid.id}$`));
	await expect(page.getByRole('heading', { name: landing.kid.name, level: 1 })).toBeVisible();
}

/** Hydration resets prefilled controls, then drops the server-rendered value or checked attribute: edit after it. */
export const untilHydrated = (input: Locator, attribute: 'value' | 'checked' = 'value') =>
	expect(input).not.toHaveAttribute(attribute);
