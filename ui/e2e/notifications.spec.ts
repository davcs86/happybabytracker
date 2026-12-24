import { createECDH, randomBytes } from 'node:crypto';
import { expect, test, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { sessionCookie } from './env';
import {
	addKid,
	expectNotFoundPage,
	otherParent,
	share,
	signedInParent,
	signInParent,
	slowly,
	submit,
	tapTwice,
	untilHydrated
} from './hbt';

// The notifications page (legacy notifications.spec.ts) against the real API, with the browser's PushManager
// replaced by a fake. scripts/smoke-contract.sh's SMOKE_ENV turns Web Push (endpoints checked for syntax only) and
// ntfy on for the harness, so the page shows this device, the other devices and the ntfy topic. The legacy stub's
// request log is read back through the pages and the browser's own requests to the subscribe route; the API's
// state (devices, kids, topic) through the page after a reload.
//
// The off states (Web Push off, ntfy off, a topic stored while ntfy is off) need a harness with them off: see
// docs/test-map.md.

const PAGE = '/account/notifications';
const SUBSCRIBE = `${PAGE}/subscribe`;
const DEVICE_COOKIE = 'hbt_push_device';
const OFF_SENTENCE = 'Web Push is not configured on this server.';
const OTHER_KEY_SENTENCE = 'Turn notifications off and on again on this device.';
const RESEND_FAILED = 'This device could not be checked with the server. Reload the page to try again.';
const IOS_SENTENCE =
	'On iPhone and iPad, add this app to your Home Screen first, then open it from there to turn on notifications';
const NTFY_SENTENCE =
	'ntfy keeps each message for up to 72 hours on its server, so your child’s name is stored there in plain text for that long';
const TOPIC = /^hbt-[0-9A-Za-z]{22}$/;
const SIGN_OUT_SENTENCE =
	'Signing out of this app does not stop notifications on this phone or browser: turn them off first with Turn off ntfy or Turn off on this device.';
const NEW_TOPIC_CONFIRM =
	'The current topic stops working. Subscribe to the new topic in the ntfy app again.';
const IPHONE_UA =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const MAC_UA =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';

type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** A browser subscription's keys: a P-256 public key and 16 random bytes, as the API checks them. */
function fakePushKeys() {
	const ecdh = createECDH('prime256v1');
	ecdh.generateKeys();
	return {
		p256dh: ecdh.getPublicKey().toString('base64url'),
		auth: randomBytes(16).toString('base64url')
	};
}

type FakeState = { visible?: boolean; key?: string; endpoint?: string; noOptions?: boolean };

/** How the browser ends a subscription: after ms, or not at all. */
type Ending = { ms?: number; fails?: boolean };

// A browser subscription that survives navigations (localStorage) and records the key it was made with.
async function fakePush(context: BrowserContext, n = 'browser', ending: Ending = {}): Promise<Sub> {
	const sub = {
		endpoint: `https://push.example/send/${n}-${randomBytes(4).toString('hex')}-endpoint-secret`,
		keys: fakePushKeys()
	};
	await context.grantPermissions(['notifications']);
	const init = { ...sub, ending };
	await context.addInitScript((sub: typeof init) => {
		if (typeof PushManager === 'undefined') return;
		// The headless shell reports 'denied' whatever the context grants: report the grant made above.
		Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
		Notification.requestPermission = async () => 'granted';
		const read = () => {
			const raw = localStorage.getItem('fake-push');
			return raw ? (JSON.parse(raw) as FakeState) : null;
		};
		const bump = (name: string) =>
			localStorage.setItem(name, String(Number(localStorage.getItem(name) ?? 0) + 1));
		const make = (s: FakeState) => {
			const endpoint = s.endpoint ?? sub.endpoint;
			const key = s.key ? Uint8Array.from(atob(s.key), (c) => c.charCodeAt(0)).buffer : null;
			return {
				endpoint,
				...(s.noOptions
					? {}
					: { options: { userVisibleOnly: s.visible ?? true, applicationServerKey: key } }),
				toJSON: () => ({ endpoint, expirationTime: null, keys: sub.keys }),
				unsubscribe: async () => {
					await new Promise((done) => setTimeout(done, sub.ending.ms ?? 0));
					if (sub.ending.fails) throw new DOMException('no connection', 'NetworkError');
					localStorage.removeItem('fake-push');
					bump('fake-push-unsubscribed');
					return true;
				}
			} as unknown as PushSubscription;
		};
		PushManager.prototype.subscribe = async function (options?: PushSubscriptionOptionsInit) {
			const key = btoa(
				String.fromCharCode(...new Uint8Array(options?.applicationServerKey as ArrayBuffer))
			);
			const existing = read();
			// As Chrome does: another key while a subscription exists is refused.
			if (existing?.key && existing.key !== key) {
				throw new DOMException('another key', 'InvalidStateError');
			}
			const state = { visible: options?.userVisibleOnly, key, endpoint: sub.endpoint };
			localStorage.setItem('fake-push', JSON.stringify(state));
			return make(state);
		};
		PushManager.prototype.getSubscription = async function () {
			bump('fake-push-gets');
			const s = read();
			return s ? make(s) : null;
		};
	}, init);
	return sub;
}

const fakeState = async (page: Page) =>
	JSON.parse((await page.evaluate(() => localStorage.getItem('fake-push'))) ?? 'null') as FakeState;
const setFakeState = (page: Page, state: FakeState) =>
	page.evaluate((s) => localStorage.setItem('fake-push', JSON.stringify(s)), state);
const fakeCount = async (page: Page, name: string) =>
	Number((await page.evaluate((n) => localStorage.getItem(n), name)) ?? 0);
const b64 = (base64url: string) => Buffer.from(base64url, 'base64url').toString('base64');

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const enableButton = (page: Page) =>
	page.getByRole('button', { name: 'Turn on notifications on this device' });
const deviceCookie = async (context: BrowserContext) =>
	(await context.cookies()).find((c) => c.name === DEVICE_COOKIE);

/** Every request the browser sends to the subscribe route, with its JSON body: the page's push writes. */
function subscribeLog(page: Page) {
	const sent: { method: string; body: unknown }[] = [];
	page.on('request', (r) => {
		if (new URL(r.url()).pathname !== SUBSCRIBE) return;
		let body: unknown = null;
		try {
			body = r.postDataJSON();
		} catch {
			body = r.postData();
		}
		sent.push({ method: r.method(), body });
	});
	return sent;
}

async function open(page: Page) {
	await page.goto(PAGE);
	await expect(page.getByRole('heading', { name: 'Notifications', level: 1 })).toBeVisible();
}

// The page's own invalidateAll re-renders its forms from the server: forge a field and submit in one task.
async function submitForged(field: Locator, value: string) {
	const page = field.page();
	const response = page.waitForResponse(
		(r) => r.request().method() === 'POST' && new URL(r.url()).search.startsWith('?/')
	);
	await field.evaluate((el, value) => {
		const input = el as HTMLInputElement;
		input.value = value;
		if (input.type === 'checkbox') input.checked = true;
		input.form?.requestSubmit();
	}, value);
	await (await response).finished();
}

// The enable button is enabled once the page has hydrated.
async function openHydrated(page: Page) {
	await open(page);
	await expect(enableButton(page)).toBeEnabled();
}

async function enable(page: Page) {
	const response = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
	await enableButton(page).click();
	expect((await response).status()).toBe(204);
	await expect(region(page, 'This device').getByLabel('Device name')).toBeVisible();
}

/** The page and its data never carry the subscription's endpoint or keys. */
async function expectNoSecret(page: Page, sub: Sub) {
	const data = await page.request.get(`${PAGE}/__data.json`);
	expect(data.status()).toBe(200);
	for (const text of [await page.content(), await data.text()]) {
		for (const secret of [sub.endpoint, 'endpoint-secret', sub.keys.p256dh, sub.keys.auth]) {
			expect(text).not.toContain(secret);
		}
	}
}

/** The server's VAPID public key, as the page's data hands it to the browser. */
async function serverKey(page: Page) {
	const data = await (await page.request.get(`${PAGE}/__data.json`)).text();
	const key = /"([A-Za-z0-9_-]{87})"/.exec(data)?.[1];
	expect(key, 'a 65-byte P-256 public key in the page data').toBeTruthy();
	return key!;
}

/** Ana guards Mia and Ivy; Cleo guards Leo and shares him with Ana as a caregiver: legacy's seeded people. */
async function family(page: Page, browser: Browser) {
	const cleo = await otherParent(browser, 'Cleo');
	const leo = await addKid(cleo.page, { name: 'Leo', birthDate: '2025-08-20', sex: 'Male' });
	const ana = await signedInParent(page, 'Ana');
	await share(cleo.page, leo.id, ana.username, 'Caregiver');
	await cleo.page.context().close();
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	const ivy = await addKid(page, { name: 'Ivy', birthDate: '2026-09-01', sex: 'Female' });
	return { ana, mia, ivy, leo };
}

test.describe('Web Push on', () => {
	test('the sentence about signing out stands once, under the cards', async ({ page }) => {
		await signedInParent(page);
		await open(page);
		const sentence = page.getByText('Signing out of this app does not stop');
		await expect(sentence).toHaveCount(1);
		await expect(sentence).toHaveText(SIGN_OUT_SENTENCE);
		for (const card of ['This device', 'ntfy']) {
			const box = (await region(page, card).boundingBox())!;
			expect((await sentence.boundingBox())!.y).toBeGreaterThan(box.y + box.height);
		}
		await submit(region(page, 'ntfy').getByRole('button', { name: 'Turn on ntfy' }));
		await region(page, 'ntfy').locator('summary', { hasText: 'New topic' }).click();
		await expect(sentence).toHaveCount(1);
		await expect(page.getByRole('alert').filter({ hasText: 'Signing out' })).toHaveCount(0);
		await expectAccessible(page);
	});

	test('enable subscribes with the server key, posts the subscription and lists this device', async ({
		page,
		context
	}) => {
		const sub = await fakePush(context);
		await signedInParent(page);
		const sent = subscribeLog(page);
		await page.goto('/account');
		await page.getByRole('link', { name: 'Manage notifications' }).click();
		await expect(page).toHaveURL(new RegExp(`${PAGE}$`));
		await expect(enableButton(page)).toBeEnabled();
		await expect(page.getByText(IOS_SENTENCE)).toHaveCount(0);
		await expect(page.getByText(OFF_SENTENCE)).toHaveCount(0);
		await expectAccessible(page);

		const response = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
		await enableButton(page).click();
		expect((await response).status()).toBe(204);
		await expect(region(page, 'This device').getByLabel('Device name')).toHaveValue('This device');
		await expect(enableButton(page)).toHaveCount(0);

		// No label: the API names a new device "This device" and keeps a known one's name.
		expect(sent.filter((r) => r.method === 'POST').map((r) => r.body)).toEqual([sub]);
		const key = await serverKey(page);
		expect(await fakeState(page)).toEqual({ visible: true, key: b64(key), endpoint: sub.endpoint });

		const cookie = await deviceCookie(context);
		expect(cookie).toMatchObject({ path: PAGE, httpOnly: true, sameSite: 'Strict' });
		expect(cookie?.value).toMatch(/^[A-Za-z0-9-]{1,64}$/);
		expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000 + 300 * 24 * 3600);
		await expectNoSecret(page, sub);
		await expectAccessible(page);

		// Each visit with permission granted sends the subscription again under the same name.
		await region(page, 'This device').getByLabel('Device name').fill('Kitchen tablet');
		await submit(region(page, 'This device').getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		const resent = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
		await page.reload();
		expect((await resent).status()).toBe(204);
		const posts = sent.filter((r) => r.method === 'POST').map((r) => r.body);
		expect(posts).toHaveLength(2);
		expect(posts[1]).toMatchObject(sub);
		await expect(region(page, 'This device').getByLabel('Device name')).toHaveValue(
			'Kitchen tablet'
		);
		// Still one device, this one.
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
		expect((await deviceCookie(context))?.value).toBe(cookie?.value);
		await expectNoSecret(page, sub);
	});

	test('kid toggles opt this device in and out, and turning it off removes it', async ({
		page,
		context,
		browser
	}) => {
		await fakePush(context);
		const { mia, ivy, leo } = await family(page, browser);
		const sent = subscribeLog(page);
		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		for (const kid of [mia, ivy, leo]) await expect(here.getByLabel(kid.name)).not.toBeChecked();

		await here.getByLabel(mia.name).check();
		await here.getByLabel(leo.name).check();
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		await page.reload();
		await untilHydrated(here.getByLabel(mia.name), 'checked');
		await expect(here.getByLabel(mia.name)).toBeChecked();
		await expect(here.getByLabel(leo.name)).toBeChecked();
		await expect(here.getByLabel(ivy.name)).not.toBeChecked();
		await expectAccessible(page);

		await expect(enableButton(page)).toHaveCount(0);
		await here.getByLabel(mia.name).uncheck();
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		await page.reload();
		await untilHydrated(here.getByLabel(leo.name), 'checked');
		await expect(here.getByLabel(leo.name)).toBeChecked();
		await expect(here.getByLabel(mia.name)).not.toBeChecked();

		await submit(here.getByRole('button', { name: 'Turn off on this device' }));
		await expect(enableButton(page)).toBeEnabled();
		expect(await deviceCookie(context)).toBeUndefined();
		expect(await page.evaluate(() => localStorage.getItem('fake-push'))).toBeNull();
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
		// Turned off, a reload sends nothing.
		const before = sent.length;
		await page.reload();
		await expect(enableButton(page)).toBeEnabled();
		expect(sent.slice(before)).toEqual([]);
	});

	test('Turn on is offered only once the browser has ended its subscription', async ({
		page,
		context
	}) => {
		await fakePush(context, 'browser', { ms: 1500 });
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		await region(page, 'This device')
			.getByRole('button', { name: 'Turn off on this device' })
			.click();
		await expect(enableButton(page)).toBeEnabled();
		expect(await fakeState(page)).toBeNull();
		// On again at once: the browser keeps the new subscription, and the server has it.
		await enable(page);
		await page.waitForTimeout(2000);
		expect(await fakeState(page)).toMatchObject({ visible: true });
		await page.reload();
		await expect(region(page, 'This device').getByLabel('Device name')).toBeVisible();
	});

	test('a second tap on Remove removes no other device', async ({ page, browser }) => {
		test.slow();
		const ana = await signedInParent(page, 'Ana');
		for (const n of ['one', 'two', 'three']) {
			const context = await browser.newContext();
			await fakePush(context, n);
			const phone = await context.newPage();
			await signInParent(phone, ana);
			await openHydrated(phone);
			await enable(phone);
			await context.close();
		}
		await open(page);
		await page.waitForLoadState('networkidle');
		const remove = page.getByRole('button', { name: /^Remove / });
		await expect(remove).toHaveCount(3);
		await slowly(page, 40);
		await tapTwice(page, remove.first(), 500);
		await expect(remove).toHaveCount(2);
		await page.waitForTimeout(1500);
		await page.reload();
		await expect(remove).toHaveCount(2);
	});

	test('a browser that cannot end its subscription is said to, and can be turned on again', async ({
		page,
		context
	}) => {
		await fakePush(context, 'browser', { fails: true });
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		await here.getByRole('button', { name: 'Turn off on this device' }).click();
		await expect(here.getByRole('alert')).toHaveText(
			'Notifications are off, but this browser could not remove its own subscription. Nothing is sent to it.'
		);
		await expectAccessible(page);
		await enable(page);
		await expect(here.getByRole('alert')).toHaveCount(0);
	});

	test("another parent's device and a kid without a grant are the 404 page", async ({
		page,
		context,
		browser
	}) => {
		// Dan turns notifications on in his own browser.
		const danContext = await browser.newContext();
		await fakePush(danContext, 'dan');
		const danPage = await danContext.newPage();
		await signedInParent(danPage, 'Dan');
		await openHydrated(danPage);
		await enable(danPage);
		await region(danPage, 'This device').getByLabel('Device name').fill('Dan');
		await submit(region(danPage, 'This device').getByRole('button', { name: 'Save' }));
		const dans = (await deviceCookie(danContext))!.value;

		await fakePush(context);
		const { mia } = await family(page, browser);
		const unknown = await expectNotFoundPage(page, '/kids/00000000-0000-0000-0000-000000000000');

		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		await submitForged(here.locator('input[name="device"]').first(), dans);
		await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
		expect(await page.locator('body').innerText()).toBe(unknown);

		// This device is registered now: the re-send on load marks hydration.
		let resent = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
		await open(page);
		await resent;
		await submitForged(here.getByLabel(mia.name), '00000000-0000-0000-0000-000000000000');
		await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
		expect(await page.locator('body').innerText()).toBe(unknown);

		for (const id of [dans, 'not/an id']) {
			resent = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
			await open(page);
			await resent;
			await submitForged(here.locator('form[action="?/remove"] input[name="device"]'), id);
			await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
			expect(await page.locator('body').innerText()).toBe(unknown);
		}
		// Dan's device is untouched, and Ana still has hers.
		await open(danPage);
		await expect(region(danPage, 'This device').getByLabel('Device name')).toHaveValue('Dan');
		await danContext.close();
		await open(page);
		await expect(here.getByLabel('Device name')).toBeVisible();
	});

	test('a registration by another parent on this browser moves the device and the cookie follows', async ({
		page,
		context,
		browser
	}) => {
		await fakePush(context);
		const ana = await signedInParent(page, 'Ana');
		await openHydrated(page);
		await enable(page);
		const first = (await deviceCookie(context))?.value;
		expect(first).toBeTruthy();

		const cleo = await otherParent(browser, 'Cleo');
		await cleo.page.context().close();
		await context.clearCookies({ name: sessionCookie });
		const sent = subscribeLog(page);
		await signInParent(page, { username: cleo.username, password: cleo.password });
		await openHydrated(page);
		// Ana's device is not Cleo's: nothing is sent until Cleo turns it on.
		expect(sent).toEqual([]);
		await enable(page);
		const moved = (await deviceCookie(context))?.value;
		expect(moved).toBeTruthy();
		expect(moved).not.toBe(first);
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);

		// Ana, elsewhere, has no device left.
		const anaContext = await browser.newContext();
		const anaPage = await anaContext.newPage();
		await signInParent(anaPage, ana);
		await open(anaPage);
		await expect(anaPage.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
		await anaContext.close();
	});

	test('notifications refused by the browser send nothing', async ({ page }) => {
		await signedInParent(page);
		await page.addInitScript(() => {
			Notification.requestPermission = async () => 'denied';
		});
		const sent = subscribeLog(page);
		await openHydrated(page);
		await enableButton(page).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Notifications are blocked for this site. Allow them in the browser’s settings, then try again.'
		);
		expect(sent).toEqual([]);
		await expectAccessible(page);
	});

	test('a prompt dismissed without a choice says so and sends nothing', async ({ page }) => {
		await signedInParent(page);
		await page.addInitScript(() => {
			Notification.requestPermission = async () => 'default';
		});
		const sent = subscribeLog(page);
		await openHydrated(page);
		await enableButton(page).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Notifications were not turned on. You can try again.'
		);
		expect(sent).toEqual([]);
	});

	test('a browser subscription made under another key is replaced on enable', async ({
		page,
		context
	}) => {
		const sub = await fakePush(context);
		await signedInParent(page);
		const sent = subscribeLog(page);
		await setFakeState(page, { visible: true, key: b64(fakePushKeys().p256dh) });
		await openHydrated(page);
		await enable(page);
		expect(await fakeCount(page, 'fake-push-unsubscribed')).toBe(1);
		const key = await serverKey(page);
		expect(await fakeState(page)).toEqual({ visible: true, key: b64(key), endpoint: sub.endpoint });
		expect(sent.filter((r) => r.method === 'POST').map((r) => r.body)).toEqual([sub]);
	});

	test('a subscription under another key is not sent again on load', async ({ page, context }) => {
		await fakePush(context);
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		await setFakeState(page, { ...(await fakeState(page)), key: b64(fakePushKeys().p256dh) });
		const sent = subscribeLog(page);
		const gets = await fakeCount(page, 'fake-push-gets');
		await open(page);
		// The page has read the subscription; a send would start before this round trip returns.
		await expect.poll(() => fakeCount(page, 'fake-push-gets')).toBeGreaterThan(gets);
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		expect(sent).toEqual([]);
		await expect(region(page, 'This device').getByRole('alert')).toHaveText(OTHER_KEY_SENTENCE);
	});

	test('a subscription without options is sent again on load', async ({ page, context }) => {
		await fakePush(context);
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		await setFakeState(page, { ...(await fakeState(page)), noOptions: true });
		const resent = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
		await open(page);
		expect((await resent).status()).toBe(204);
		await expect(region(page, 'This device').getByRole('alert')).toHaveCount(0);
	});

	test('a re-send that fails on a visit has its own sentence', async ({ page, context }) => {
		await fakePush(context);
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		await page.route(`**${SUBSCRIBE}`, (route) =>
			route.fulfill({ status: 502, contentType: 'application/json', body: '{}' })
		);
		await open(page);
		await expect(region(page, 'This device').getByRole('alert')).toHaveText(RESEND_FAILED);
	});

	test('a refused kid on the device form shows its message', async ({ page, context }) => {
		await fakePush(context);
		await signedInParent(page);
		const mia = await addKid(page);
		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		const box = here.getByLabel(mia.name);
		await box.evaluate((el: HTMLInputElement) => (el.value = 'not an id'));
		await box.check();
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.getByRole('alert')).toHaveText('Choose from your children');
	});

	test('turning on again after the cookie is gone keeps the chosen name', async ({
		page,
		context
	}) => {
		const sub = await fakePush(context);
		await signedInParent(page);
		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		await here.getByLabel('Device name').fill('Kitchen tablet');
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		const before = (await deviceCookie(context))?.value;

		await context.clearCookies({ name: DEVICE_COOKIE });
		const sent = subscribeLog(page);
		await openHydrated(page);
		await enable(page);
		await expect(here.getByLabel('Device name')).toHaveValue('Kitchen tablet');
		expect(sent.filter((r) => r.method === 'POST').map((r) => r.body)).toEqual([sub]);
		// The same device, not a second one.
		expect((await deviceCookie(context))?.value).toBe(before);
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
	});

	test('a renewed subscription keeps the name and the kids, and the old device goes', async ({
		page,
		context,
		browser
	}) => {
		const sub = await fakePush(context);
		const { mia, ivy, leo } = await family(page, browser);
		await openHydrated(page);
		await enable(page);
		const here = region(page, 'This device');
		await here.getByLabel('Device name').fill('Night phone');
		await here.getByLabel(mia.name).check();
		await here.getByLabel(leo.name).check();
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		const old = (await deviceCookie(context))?.value;

		await setFakeState(page, { ...(await fakeState(page)), endpoint: `${sub.endpoint}-renewed` });
		const resent = page.waitForResponse((r) => new URL(r.url()).pathname === SUBSCRIBE);
		await open(page);
		expect((await resent).status()).toBe(204);
		const renewed = (await deviceCookie(context))?.value;
		expect(renewed).toBeTruthy();
		expect(renewed).not.toBe(old);
		await page.reload();
		await untilHydrated(here.getByLabel(mia.name), 'checked');
		await expect(here.getByLabel('Device name')).toHaveValue('Night phone');
		await expect(here.getByLabel(mia.name)).toBeChecked();
		await expect(here.getByLabel(leo.name)).toBeChecked();
		await expect(here.getByLabel(ivy.name)).not.toBeChecked();
		// The old device is gone: no other device is listed.
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
	});

	test('the subscribe route takes JSON only', async ({ page, context }) => {
		const sub = await fakePush(context);
		await signedInParent(page);
		await open(page);
		const sent = subscribeLog(page);
		const status = await page.evaluate(
			async ({ path, body }) =>
				(
					await fetch(path, {
						method: 'POST',
						headers: { 'content-type': 'text/plain' },
						body: JSON.stringify(body)
					})
				).status,
			{ path: SUBSCRIBE, body: sub }
		);
		expect(status).toBe(415);
		// The refused request is the only one, and no device came of it.
		expect(sent).toHaveLength(1);
		await page.reload();
		await expect(region(page, 'This device').getByLabel('Device name')).toHaveCount(0);
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);
	});

	test.describe('on an iPhone outside the Home Screen', () => {
		test.use({ userAgent: IPHONE_UA });

		test('the Home Screen sentence shows instead of the enable button', async ({ page }) => {
			await signedInParent(page);
			await open(page);
			await expect(page.getByText(IOS_SENTENCE)).toBeVisible();
			await expect(enableButton(page)).toHaveCount(0);
			await expectAccessible(page);
		});
	});

	test.describe('on an iPad that reports a Mac', () => {
		test.use({ userAgent: MAC_UA });

		test('a touch screen shows the sentence, opened from the Home Screen it does not', async ({
			page
		}) => {
			await page.addInitScript(() => {
				Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => 5 });
			});
			await signedInParent(page);
			await open(page);
			await expect(page.getByText(IOS_SENTENCE)).toBeVisible();

			await page.addInitScript(() => {
				Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });
			});
			await openHydrated(page);
			await expect(page.getByText(IOS_SENTENCE)).toHaveCount(0);
		});

		test('without a touch screen it is a Mac', async ({ page }) => {
			await signedInParent(page);
			await openHydrated(page);
			await expect(page.getByText(IOS_SENTENCE)).toHaveCount(0);
		});
	});
});

test.describe('ntfy', () => {
	test('on: the topic and the 72-hour sentence, kid toggles, a new topic, then off', async ({
		page,
		context,
		browser
	}) => {
		await fakePush(context);
		const { ivy, leo, mia } = await family(page, browser);
		await openHydrated(page);
		const ntfy = region(page, 'ntfy');
		const topicOf = async () => (await ntfy.locator('dd').nth(1).innerText()).trim();
		await expect(ntfy.getByText(NTFY_SENTENCE)).toBeVisible();
		await submit(ntfy.getByRole('button', { name: 'Turn on ntfy' }));
		const topic = await topicOf();
		expect(topic).toMatch(TOPIC);
		await expect(ntfy.getByText(topic)).toBeVisible();
		await expect(ntfy.getByText('http://127.0.0.1:9')).toBeVisible();
		await expect(ntfy.getByText(NTFY_SENTENCE)).toBeVisible();
		await expectAccessible(page);

		// Every child is ticked; with none ticked the card says that nothing is sent.
		const none = ntfy.getByText('No child is chosen, so no reminders are sent.');
		await untilHydrated(ntfy.getByLabel(ivy.name), 'checked');
		await expect(ntfy.getByLabel(ivy.name)).toBeChecked();
		await expect(ntfy.getByLabel(leo.name)).toBeChecked();
		await expect(none).toBeHidden();
		for (const kid of [ivy, leo, mia]) await ntfy.getByLabel(kid.name).uncheck();
		await submit(ntfy.getByRole('button', { name: 'Save' }));
		await expect(page.locator('[data-sonner-toast]')).toHaveText('Saved');
		await page.reload();
		await expect(none).toBeVisible();
		await expectAccessible(page);
		await untilHydrated(ntfy.getByLabel(leo.name), 'checked');
		await ntfy.getByLabel(leo.name).check();
		await expect(none).toBeHidden();
		await submit(ntfy.getByRole('button', { name: 'Save' }));
		await page.reload();
		await untilHydrated(ntfy.getByLabel(leo.name), 'checked');
		await expect(ntfy.getByLabel(leo.name)).toBeChecked();
		await expect(ntfy.getByLabel(ivy.name)).not.toBeChecked();

		// The confirm button exists only inside the opened details.
		const confirm = ntfy.getByRole('button', { name: 'Yes, create a new topic' });
		await expect(confirm).toBeHidden();
		await ntfy.locator('summary', { hasText: 'New topic' }).click();
		await expect(ntfy.getByText(NEW_TOPIC_CONFIRM)).toBeVisible();
		await expectAccessible(page);
		expect(await topicOf()).toBe(topic);
		await submit(confirm);
		await expect(ntfy.getByText(topic)).toHaveCount(0);
		const fresh = await topicOf();
		expect(fresh).toMatch(TOPIC);
		expect(fresh).not.toBe(topic);
		await expect(ntfy.getByText(fresh)).toBeVisible();
		// A second tap would replace the topic just subscribed to.
		await expect(confirm).toBeHidden();
		await expectAccessible(page);

		await submit(ntfy.getByRole('button', { name: 'Turn off ntfy' }));
		await expect(ntfy.getByText(fresh)).toHaveCount(0);
		await expect(ntfy.getByRole('button', { name: 'Turn on ntfy' })).toBeVisible();
		// Off forgets the choice: turned on again, every child is ticked.
		await submit(ntfy.getByRole('button', { name: 'Turn on ntfy' }));
		await expect(ntfy.getByLabel(ivy.name)).toBeChecked();
		await expect(ntfy.getByLabel(leo.name)).toBeChecked();
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the page renders and the label, kid toggles, remove and ntfy work', async ({
		page,
		browser
	}) => {
		// Two devices registered with JavaScript in another browser of Ana's; this browser holds the first's cookie.
		const { ana, mia, ivy, leo } = await family(page, browser);
		const jsContext = await browser.newContext({ javaScriptEnabled: true });
		const sub = await fakePush(jsContext, 'phone');
		const js = await jsContext.newPage();
		await signInParent(js, ana);
		await openHydrated(js);
		await enable(js);
		await region(js, 'This device').getByLabel('Device name').fill('Phone');
		await submit(region(js, 'This device').getByRole('button', { name: 'Save' }));
		const device = (await deviceCookie(jsContext))!;
		await jsContext.close();
		const laptopContext = await browser.newContext({ javaScriptEnabled: true });
		await fakePush(laptopContext, 'laptop');
		const laptop = await laptopContext.newPage();
		await signInParent(laptop, ana);
		await openHydrated(laptop);
		await enable(laptop);
		await region(laptop, 'This device').getByLabel('Device name').fill('Laptop');
		await submit(region(laptop, 'This device').getByRole('button', { name: 'Save' }));
		await laptopContext.close();
		await page.context().addCookies([{ ...device, sameSite: 'Strict' }]);

		await open(page);
		await expect(enableButton(page)).toHaveCount(0);
		await expect(page.getByText(SIGN_OUT_SENTENCE, { exact: true })).toHaveCount(1);
		await expectNoSecret(page, sub);

		const here = region(page, 'This device');
		await here.getByLabel('Device name').fill('Night phone');
		await here.getByLabel(mia.name).check();
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(page.getByRole('status')).toHaveText('Saved');
		await open(page);
		await expect(here.getByLabel('Device name')).toHaveValue('Night phone');
		await expect(here.getByLabel(mia.name)).toBeChecked();

		await here.getByLabel('Device name').fill('');
		await submit(here.getByRole('button', { name: 'Save' }));
		await expect(here.getByLabel('Device name')).toHaveAttribute('aria-invalid', 'true');
		await expect(here.getByLabel('Device name')).toHaveAccessibleDescription(
			/Enter a name of 1 to 40 characters/
		);

		const others = page.getByRole('list', { name: 'Your other devices' });
		await expect(others).toContainText('Laptop');
		await submit(others.getByRole('button', { name: /Remove/ }));
		await expect(page.getByText('Laptop')).toHaveCount(0);

		await submit(here.getByRole('button', { name: 'Turn off on this device' }));
		await expect(page.getByText('Turning on notifications needs JavaScript')).toBeVisible();
		await expect(enableButton(page)).toHaveCount(0);
		await expect(page.getByRole('list', { name: 'Your other devices' })).toHaveCount(0);

		const ntfy = region(page, 'ntfy');
		const topicOf = async () => (await ntfy.locator('dd').nth(1).innerText()).trim();
		await submit(ntfy.getByRole('button', { name: 'Turn on ntfy' }));
		const topic = await topicOf();
		expect(topic).toMatch(TOPIC);
		await expect(ntfy.getByText(NTFY_SENTENCE)).toBeVisible();
		for (const kid of [mia, ivy, leo]) {
			await expect(ntfy.getByLabel(kid.name)).toBeChecked();
			await ntfy.getByLabel(kid.name).uncheck();
		}
		await expect(ntfy.getByText('No child is chosen, so no reminders are sent.')).toBeVisible();
		await submit(ntfy.getByRole('button', { name: 'Save' }));
		await open(page);
		await expect(ntfy.getByLabel(mia.name)).not.toBeChecked();
		await expect(ntfy.getByRole('button', { name: 'Yes, create a new topic' })).toBeHidden();
		await ntfy.locator('summary', { hasText: 'New topic' }).click();
		await expect(ntfy.getByText(NEW_TOPIC_CONFIRM)).toBeVisible();
		await submit(ntfy.getByRole('button', { name: 'Yes, create a new topic' }));
		const fresh = await topicOf();
		expect(fresh).not.toBe(topic);
		await expect(ntfy.getByText(fresh)).toBeVisible();
		await submit(ntfy.getByRole('button', { name: 'Turn off ntfy' }));
		await expect(ntfy.getByText(fresh)).toHaveCount(0);
		await expect(ntfy.getByRole('button', { name: 'Turn on ntfy' })).toBeVisible();
	});
});
