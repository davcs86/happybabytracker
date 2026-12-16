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
