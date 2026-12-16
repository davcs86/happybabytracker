import { randomBytes } from 'node:crypto';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import {
	atProvider,
	lastAuthorize,
	origin,
	ownAddress,
	roleGroup,
	sessionCookie,
	ssoPerson,
	type SsoPerson
} from './env';
import {
	adminPage,
	createParent,
	disableParent,
	expectLanding,
	newLink,
	otherParent
} from './hbt';

// An invite finished by single sign-on (legacy sso-invite.spec.ts) on the kit's tenant SSO purpose: the invite page's
// ?/sso starts oidc.start(event, {tenant: 'invite'}, '/invite/<token>/confirm'), the kit's stub provider (scripts/
// ui-e2e.sh) proves who the person is, and the confirm page opens the sealed claims once and calls B8's
// RedeemInviteSSO, which spends the invite, links, admits and signs the parent in, in one transaction.
//
// The harness runs AUTH_MODE both, so every invite page offers a password and single sign-on; the legacy oidc-only
// and local-only pages are listed in docs/test-map.md. The legacy confirmation step (Confirm, Cancel, "You are
// linking …") is not here: the confirm page redeems as it loads (B9b).

const SSO = 'Continue with single sign-on';
const DID_NOT_COMPLETE = 'Single sign-on did not complete';
const NO_LONGER_VALID = 'This invite link is no longer valid. Ask for a new one.';
const ALREADY_LINKED = 'That single sign-on account is already linked to an account';
const CLAIMS_COOKIE = '__Secure-happybabytracker_sso_invite';

/** Someone the provider knows, in the group of the parent role: whom an invite admits. */
const parentPerson = (): SsoPerson => ssoPerson(roleGroup('parent'));

const session = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === sessionCookie);
const claimsCookie = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === CLAIMS_COOKIE);

/** A parent the admin just made, Bo, and the browser that opens the invite (its own address: redemptions are
 * limited per address). */
async function invitee(page: Page, browser: Browser) {
	const bo = await createParent(browser, 'Bo');
	await page.context().setExtraHTTPHeaders(ownAddress(`sso invite ${bo.username}`));
	return bo;
}

async function continueWithSso(page: Page) {
	await page.getByRole('button', { name: SSO }).click();
}

/**
 * Starts single sign-on on the invite as its button does, follows the provider's redirect, and returns the app's
 * callback URL without visiting it: what happens next (a change to the invite) happens before the answer arrives.
 */
async function toProviderAnswer(page: Page, link: string): Promise<string> {
	const start = await page.request.post(`${link}?/sso`, {
		form: {},
		headers: { origin, accept: 'text/html' },
		maxRedirects: 0
	});
	expect(start.status()).toBe(303);
	const authorize = await page.request.get(start.headers().location, { maxRedirects: 0 });
	expect(authorize.status()).toBe(302);
	return authorize.headers().location;
}

async function expectDidNotComplete(page: Page, message: string | null, back: [string, string]) {
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(DID_NOT_COMPLETE);
	if (message === null) await expect(page.getByRole('alert')).toHaveCount(0);
	else await expect(page.getByRole('alert')).toHaveText(message);
	await expect(page.getByRole('link', { name: back[0] })).toHaveAttribute('href', back[1]);
}

const TO_SIGN_IN: [string, string] = ['Go to sign in', '/login'];
const toInvite = (link: string): [string, string] => ['Back to the invite', link];

test('single sign-on finishes the invite: a fresh sign-in at the provider, then the invitee is signed in', async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	const who = parentPerson();
	await atProvider(who);
	await page.goto(bo.link);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set your password');
	await expect(page.getByLabel('Username')).toHaveValue(bo.username);
	await expect(page.getByLabel('Username')).toHaveAttribute('readonly', '');
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
	expect(await session(page)).toBeUndefined();

	await continueWithSso(page);
	await expectLanding(page, { welcome: 'Bo' });
	// The provider was asked for a sign-in made now, not one it remembers.
	const asked = await lastAuthorize();
	expect([asked.prompt, asked.max_age]).toEqual(['login', '1']);
	// The kit's session cookie (its attributes are the kit's: kit-server cookie.test.ts), on the parent's 30 days.
	const cookie = await session(page);
	expect(cookie).toMatchObject({ httpOnly: true, path: '/' });
	const days = ((cookie?.expires ?? 0) - Date.now() / 1000) / 86400;
	expect(days).toBeGreaterThan(29.9);
	expect(days).toBeLessThanOrEqual(30);
	// The provider's answer was opened once, and is gone.
	expect(await claimsCookie(page)).toBeUndefined();

	await page.goto('/account');
	const current = page
		.getByRole('list', { name: 'Sessions' })
		.getByRole('listitem')
		.filter({ hasText: 'Active now' });
	expect(await current.innerText()).toMatch(/^Chrome on Linux\b/);

	// The identity is held: a later single sign-on finds Bo.
	await page.context().clearCookies();
	await atProvider(who);
	await page.goto('/login');
	await page.getByRole('button', { name: 'Sign in with SSO' }).click();
	await expectLanding(page, { welcome: 'Bo' });
});

test('both are offered; the password path still works', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	await page.goto(bo.link);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set your password');
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
	const password = randomBytes(12).toString('hex');
	await page.getByLabel('New password').fill(password);
	await page.getByLabel('Confirm password').fill(password);
	await page.getByRole('button', { name: 'Set password' }).click();
	await expectLanding(page, { welcome: 'Bo' });
});

test("the provider's answer opens once: a second visit to the confirm page completes nothing", async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	await atProvider(parentPerson());
	const callback = await toProviderAnswer(page, bo.link);
	const answered = await page.request.get(callback, { maxRedirects: 0 });
	expect(answered.status()).toBe(303);
	expect(answered.headers().location).toBe(`${bo.link}/confirm`);
	const sealed = await claimsCookie(page);
	expect(sealed).toMatchObject({ path: `${bo.link}/confirm`, httpOnly: true, secure: true });
	await page.goto(`${bo.link}/confirm`);
	await expectLanding(page, { welcome: 'Bo' });
	const first = await session(page);

	await page.context().addCookies([sealed!]);
	await page.goto(`${bo.link}/confirm`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing to confirm');
	expect((await session(page))?.value).toBe(first?.value);
	expect(await claimsCookie(page)).toBeUndefined();
	await page.goto('/account');
	await expect(page.getByRole('list', { name: 'Sessions' }).getByRole('listitem')).toHaveCount(1);
});

// Legacy "Confirm without the pending cookie" and "GET /auth/confirm": the confirm page with no answer to open.
test('the confirm page without an answer from the provider has nothing to confirm', async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	const res = await page.goto(`${bo.link}/confirm`);
	expect(res?.status()).toBe(200);
	expect(res?.headers()['cache-control']).toBe('no-store');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing to confirm');
	await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', '/login');
	expect(await session(page)).toBeUndefined();
	// The invite is untouched.
	await page.goto(bo.link);
	await expect(page.getByLabel('Username')).toHaveValue(bo.username);
});

test.describe("the invite changes between the start and the provider's answer", () => {
	/** Starts single sign-on on Bo's invite and, before the provider's answer reaches the app, runs change. */
	async function startThenChange(page: Page, bo: { link: string }, change: () => Promise<void>) {
		await atProvider(parentPerson());
		const callback = await toProviderAnswer(page, bo.link);
		await change();
		await page.goto(callback);
		await page.waitForURL(/\/confirm/);
	}

	test('the admin reissues it: no session, and the new link stays usable', async ({
		page,
		browser
	}) => {
		const bo = await invitee(page, browser);
		let reissued = '';
		await startThenChange(page, bo, async () => {
			const admin = await adminPage(browser);
			reissued = await newLink(admin, bo.username, 'invite');
			await admin.context().close();
		});
		await expectDidNotComplete(page, NO_LONGER_VALID, TO_SIGN_IN);
		expect(await session(page)).toBeUndefined();

		await page.goto(reissued);
		await expect(page.getByLabel('Username')).toHaveValue(bo.username);
		await expect(page.getByRole('button', { name: 'Set password' })).toBeVisible();
	});

	test('it is used by password in another browser', async ({ page, browser }) => {
		const bo = await invitee(page, browser);
		await startThenChange(page, bo, async () => {
			const other = await browser.newContext({
				extraHTTPHeaders: ownAddress(`password ${bo.username}`)
			});
			const otherPage = await other.newPage();
			await otherPage.goto(bo.link);
			const password = randomBytes(12).toString('hex');
			await otherPage.getByLabel('New password').fill(password);
			await otherPage.getByLabel('Confirm password').fill(password);
			await otherPage.getByRole('button', { name: 'Set password' }).click();
			await expectLanding(otherPage, { welcome: 'Bo' });
			await other.close();
		});
		await expectDidNotComplete(page, NO_LONGER_VALID, TO_SIGN_IN);
		expect(await session(page)).toBeUndefined();
	});

	test('the parent is disabled', async ({ page, browser }) => {
		const bo = await invitee(page, browser);
		await startThenChange(page, bo, async () => {
			const admin = await adminPage(browser);
			await disableParent(admin, bo.username);
			await admin.context().close();
		});
		await expectDidNotComplete(page, NO_LONGER_VALID, TO_SIGN_IN);
		expect(await session(page)).toBeUndefined();
	});
});

test('a reset token started as an invite stops at the confirm page', async ({ page, browser }) => {
	const ana = await otherParent(browser, 'Ana');
	await ana.page.context().close();
	const admin = await adminPage(browser);
	const reset = (await newLink(admin, ana.username, 'reset')).replace('/reset/', '/invite/');
	await admin.context().close();
	await atProvider(parentPerson());
	await page.goto(reset);
	await expect(page.getByRole('alert')).toContainText('This link is no longer valid');
	await expect(page.getByRole('button', { name: SSO })).toHaveCount(0);
	// The page offers no button for it: post the form by hand, as a crafted page would.
	await page.evaluate(() => {
		const form = document.createElement('form');
		form.method = 'POST';
		form.action = '?/sso';
		document.body.append(form);
		form.submit();
	});
	await page.waitForURL(/\/confirm/);
	await expectDidNotComplete(page, NO_LONGER_VALID, TO_SIGN_IN);
	expect(await session(page)).toBeUndefined();
	expect(await claimsCookie(page)).toBeUndefined();
});

test('a provider that sends no preferred_username still finishes the invite', async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	// No username key at all: the stub's ID token then carries no preferred_username claim.
	const { username: _, ...nameless } = parentPerson();
	await atProvider(nameless as SsoPerson);
	await page.goto(bo.link);
	await continueWithSso(page);
	await expectLanding(page, { welcome: 'Bo' });
});

test('a single sign-on account linked to someone else is refused', async ({ page, browser }) => {
	const who = parentPerson();
	const first = await browser.newContext();
	const firstPage = await first.newPage();
	const ana = await invitee(firstPage, browser);
	await atProvider(who);
	await firstPage.goto(ana.link);
	await continueWithSso(firstPage);
	await expectLanding(firstPage, { welcome: 'Bo' });
	await first.close();

	const bo = await invitee(page, browser);
	await atProvider(who);
	await page.goto(bo.link);
	await continueWithSso(page);
	await expectDidNotComplete(page, ALREADY_LINKED, toInvite(bo.link));
	expect(await session(page)).toBeUndefined();
	await expectAccessible(page);
	// Any refusal leaves the invite usable.
	await page.getByRole('link', { name: 'Back to the invite' }).click();
	await expect(page.getByLabel('Username')).toHaveValue(bo.username);
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the invite finishes by single sign-on', async ({ page, browser }) => {
		const bo = await invitee(page, browser);
		await atProvider(parentPerson());
		await page.goto(bo.link);
		await continueWithSso(page);
		await expectLanding(page, { welcome: 'Bo' });
	});
});

for (const colorScheme of ['light', 'dark'] as const) {
	test.describe(`accessibility, ${colorScheme}`, () => {
		test.use({ colorScheme });

		test('the invite page', async ({ page, browser }) => {
			const bo = await invitee(page, browser);
			await page.goto(bo.link);
			await expect(page.getByRole('button', { name: SSO })).toBeVisible();
			await expectAccessible(page);
		});

		test('the confirm page with nothing to confirm', async ({ page, browser }) => {
			const bo = await invitee(page, browser);
			await page.goto(`${bo.link}/confirm`);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing to confirm');
			await expectAccessible(page);
		});

		test('a refusal', async ({ page, browser }) => {
			// A person in no role group of this app is not admitted as a parent.
			const bo = await invitee(page, browser);
			await atProvider(ssoPerson('elsewhere'));
			await page.goto(bo.link);
			await continueWithSso(page);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(DID_NOT_COMPLETE);
			await expectAccessible(page);
		});
	});
}
