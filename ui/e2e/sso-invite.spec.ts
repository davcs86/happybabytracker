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
// Between the two, the confirm page asks "You are linking <provider account> to <invitee>" with Confirm and Cancel
// (the legacy step, restored: owner 2026-12-16), holding the claims in a sealed cookie of its own.
//
// The harness runs AUTH_MODE both, so every invite page offers a password and single sign-on; the legacy oidc-only
// and local-only pages are listed in docs/test-map.md.

const SSO = 'Continue with single sign-on';
const DID_NOT_COMPLETE = 'Single sign-on did not complete';
const NO_LONGER_VALID = 'This invite link is no longer valid. Ask for a new one.';
const ALREADY_LINKED = 'That single sign-on account is already linked to an account';
const CLAIMS_COOKIE = '__Secure-happybabytracker_sso_invite';
const PENDING_COOKIE = '__Secure-happybabytracker_invite_pending';
const FALLBACK_LABEL = 'the single sign-on account you just signed in with';

/** Someone the provider knows, in the group of the parent role: whom an invite admits. */
const parentPerson = (): SsoPerson => ssoPerson(roleGroup('parent'));

const session = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === sessionCookie);
const claimsCookie = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === CLAIMS_COOKIE);
const pendingCookie = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === PENDING_COOKIE);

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

/** The invite's single sign-on up to the confirmation: who signs in at the provider, and the page that asks. */
async function toConfirmation(page: Page, link: string, who: SsoPerson = parentPerson()) {
	await atProvider(who);
	await page.goto(link);
	await continueWithSso(page);
	await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
}

const confirm = (page: Page) => page.getByRole('button', { name: 'Confirm' }).click();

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
	// The provider was asked for a sign-in made now, not one it remembers.
	const asked = await lastAuthorize();
	expect([asked.prompt, asked.max_age]).toEqual(['login', '1']);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		`You are linking ${who.username} to ${bo.username}`
	);
	expect(await session(page)).toBeUndefined();
	// The provider's answer was opened once; it waits for Confirm in the app's own sealed cookie, for this page only.
	expect(await claimsCookie(page)).toBeUndefined();
	const pending = await pendingCookie(page);
	expect(pending).toMatchObject({
		httpOnly: true,
		secure: true,
		sameSite: 'Lax',
		path: `${bo.link}/confirm`
	});
	expect(pending!.value.length).toBeLessThan(4096);

	await confirm(page);
	await expectLanding(page, { welcome: 'Bo' });
	// The kit's session cookie (its attributes are the kit's: kit-server cookie.test.ts), on the parent's 30 days.
	const cookie = await session(page);
	expect(cookie).toMatchObject({ httpOnly: true, path: '/' });
	const days = ((cookie?.expires ?? 0) - Date.now() / 1000) / 86400;
	expect(days).toBeGreaterThan(29.9);
	expect(days).toBeLessThanOrEqual(30);
	expect(await pendingCookie(page)).toBeUndefined();

	await page.goto('/account');
	const current = page
		.getByRole('list', { name: 'Signed-in devices' })
		.getByRole('listitem')
		.filter({ hasText: 'Active now' });
	expect(await current.innerText()).toMatch(/^Chrome on Linux\b/);

	// The identity is held: a later single sign-on finds Bo.
	await page.context().clearCookies();
	await atProvider(who);
	await page.goto('/login');
	await page.getByRole('button', { name: 'Sign in with single sign-on' }).click();
	await expectLanding(page, { welcome: 'Bo' });
});

test('both are offered; the password path still works', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	await page.goto(bo.link);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Set your password');
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
	const password = randomBytes(12).toString('hex');
	await page.getByLabel('New password').fill(password);
	await page.getByLabel('Repeat the password').fill(password);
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
	await confirm(page);
	await expectLanding(page, { welcome: 'Bo' });
	const first = await session(page);

	await page.context().addCookies([sealed!]);
	await page.goto(`${bo.link}/confirm`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nothing to confirm');
	expect((await session(page))?.value).toBe(first?.value);
	expect(await claimsCookie(page)).toBeUndefined();
	await page.goto('/account');
	await expect(
		page.getByRole('list', { name: 'Signed-in devices' }).getByRole('listitem')
	).toHaveCount(1);
});

test('Cancel returns to the invite page, which is still valid', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	await toConfirmation(page, bo.link);
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page).toHaveURL(new RegExp(`${bo.link}$`));
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
	expect(await session(page)).toBeUndefined();
	expect(await pendingCookie(page)).toBeUndefined();
	expect(await claimsCookie(page)).toBeUndefined();
});

test('a second Confirm with the same cookie does not complete and adds no session', async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	await toConfirmation(page, bo.link);
	const pending = (await pendingCookie(page))!;
	await confirm(page);
	await expectLanding(page, { welcome: 'Bo' });
	const first = await session(page);

	await page.context().addCookies([pending]);
	const again = await page.request.post(`${bo.link}/confirm`, {
		form: { choice: 'confirm' },
		headers: { origin, accept: 'text/html' },
		maxRedirects: 0
	});
	expect(again.status()).toBe(200);
	expect(await again.text()).toContain(DID_NOT_COMPLETE);
	expect((await session(page))?.value).toBe(first?.value);
	expect(await pendingCookie(page)).toBeUndefined();
});

test('Confirm without the pending cookie does not complete', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	await toConfirmation(page, bo.link);
	await page.context().clearCookies({ name: PENDING_COOKIE });
	await confirm(page);
	await expectDidNotComplete(page, null, TO_SIGN_IN);
	expect(await session(page)).toBeUndefined();
});

// Legacy "GET /auth/confirm": the confirm page with no answer to open.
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

// Legacy "an auth_time 120 s before the start does not complete at the callback": the invite asks for a fresh sign-in
// (max_age), and the kit's callback refuses one the provider dates from before the start, back to the confirm page as
// sso=failed. The invite is untouched.
test('a sign-in at the provider from before the start does not complete', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	await atProvider({ ...parentPerson(), authTimeAgo: 120 });
	await page.goto(bo.link);
	await continueWithSso(page);
	await expect(page).toHaveURL(`${bo.link}/confirm?sso=failed`);
	await expectDidNotComplete(page, null, toInvite(bo.link));
	await expect(page.getByRole('button', { name: 'Confirm' })).toHaveCount(0);
	expect(await session(page)).toBeUndefined();
	expect(await claimsCookie(page)).toBeUndefined();

	await page.getByRole('link', { name: 'Back to the invite' }).click();
	await expect(page.getByLabel('Username')).toHaveValue(bo.username);
	await expect(page.getByRole('button', { name: SSO })).toBeVisible();
});

test.describe('the invite changes between the start and Confirm', () => {
	/** Takes single sign-on on Bo's invite to the confirmation, runs change, then confirms. */
	async function startThenChange(page: Page, bo: { link: string }, change: () => Promise<void>) {
		await toConfirmation(page, bo.link);
		await change();
		await confirm(page);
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
			await otherPage.getByLabel('Repeat the password').fill(password);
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
	await expect(page.getByRole('button', { name: 'Confirm' })).toHaveCount(0);
	expect(await session(page)).toBeUndefined();
	expect(await claimsCookie(page)).toBeUndefined();
	expect(await pendingCookie(page)).toBeUndefined();
});

// The kit refuses a preferred_username over 255 bytes at its callback (relying-party MAX_CLAIM_BYTES), so the
// legacy 300-character label is the longest one it accepts.
test('a 255-byte label with markup renders escaped and cut, and Confirm still works', async ({
	page,
	browser
}) => {
	const bo = await invitee(page, browser);
	const long = `<b>${'a'.repeat(252)}`;
	await toConfirmation(page, bo.link, { ...parentPerson(), username: long });
	const cut = [...long].slice(0, 64).join('');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		`You are linking ${cut} to ${bo.username}`
	);
	await expect(page.locator('h1 b')).toHaveCount(0);
	expect((await pendingCookie(page))!.value.length).toBeLessThan(4096);
	await confirm(page);
	await expectLanding(page, { welcome: 'Bo' });
});

test('no preferred_username gives the fallback label', async ({ page, browser }) => {
	const bo = await invitee(page, browser);
	// No username key at all: the stub's ID token then carries no preferred_username claim.
	const { username: _, ...nameless } = parentPerson();
	await toConfirmation(page, bo.link, nameless as SsoPerson);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		`You are linking ${FALLBACK_LABEL} to ${bo.username}`
	);
	await confirm(page);
	await expectLanding(page, { welcome: 'Bo' });
});

test('a single sign-on account linked to someone else is refused', async ({ page, browser }) => {
	const who = parentPerson();
	const first = await browser.newContext();
	const firstPage = await first.newPage();
	const ana = await invitee(firstPage, browser);
	await toConfirmation(firstPage, ana.link, who);
	await confirm(firstPage);
	await expectLanding(firstPage, { welcome: 'Bo' });
	await first.close();

	const bo = await invitee(page, browser);
	await toConfirmation(page, bo.link, who);
	await confirm(page);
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
		await toConfirmation(page, bo.link);
		await confirm(page);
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

		test('the confirmation', async ({ page, browser }) => {
			const bo = await invitee(page, browser);
			await toConfirmation(page, bo.link);
			await expectAccessible(page);
		});

		test('a refusal', async ({ page, browser }) => {
			// A person in no role group of this app is not admitted as a parent.
			const bo = await invitee(page, browser);
			await toConfirmation(page, bo.link, ssoPerson('elsewhere'));
			await confirm(page);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(DID_NOT_COMPLETE);
			await expectAccessible(page);
		});
	});
}
