import { expect, test, type Browser, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { person, signIn } from './env';
import {
	addKid,
	adminPage,
	disableParent,
	expectFieldError,
	expectLanding,
	expectNotFoundPage,
	otherParent,
	share,
	signedInParent,
	untilHydrated
} from './hbt';

// Sharing a child (legacy access.spec.ts) between two parents the admin made, against the real API. The legacy
// stub's request log is read back through the pages: a grant left or kept shows on the guardian's Access page.

const PARENT_NOT_FOUND = 'No active account has that username.';
const LAST_GUARDIAN = 'A child needs at least one guardian.';

const grant = (page: Page, displayName: string) =>
	page
		.getByRole('list', { name: 'People with access' })
		.getByRole('listitem')
		.filter({ hasText: displayName });
// Opens the question; its button is "Leave <child>".
const leaveOf = (page: Page, displayName: string) =>
	grant(page, displayName).getByText('Leave', { exact: true });

async function add(page: Page, username: string, role: 'Caregiver' | 'Guardian') {
	await page.getByLabel('Username').fill(username);
	await page.getByRole('radio', { name: role, exact: true }).check();
	await page.getByRole('button', { name: 'Give access', exact: true }).click();
}

test('grant, change role and remove', async ({ page, browser }) => {
	const theirs = await browser.newContext();
	const dan = await signedInParent(await theirs.newPage(), 'Dan');
	await theirs.close();
	await signedInParent(page, 'Ana');
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/access`);
	await add(page, `  ${dan.username.toUpperCase()} `, 'Caregiver');
	await expect(grant(page, 'Dan')).toContainText('Caregiver');
	await expect(page.getByLabel('Username')).toHaveValue('');
	await expect(page.getByRole('radio', { name: 'Caregiver', exact: true })).toBeChecked();
	await expectAccessible(page);

	await grant(page, 'Dan').getByRole('button', { name: 'Make Dan a guardian' }).click();
	await expect(grant(page, 'Dan')).toContainText('Guardian');
	await expect(grant(page, 'Dan').getByRole('button', { name: 'Make Dan a caregiver' })).toBeVisible();
	await grant(page, 'Dan')
		.getByRole('button', { name: `Remove Dan’s access to ${kid.name}` })
		.click();
	await expect(grant(page, 'Dan')).toHaveCount(0);
	await expect(grant(page, 'Ana')).toBeVisible();
	await expectAccessible(page);
});

test(`an unknown or disabled username reads "${PARENT_NOT_FOUND}"`, async ({ page, browser }) => {
	const dee = await otherParent(browser, 'Dee');
	await dee.page.context().close();
	const admin = await adminPage(browser);
	await disableParent(admin, dee.username);
	await admin.context().close();
	await signedInParent(page);
	const kid = await addKid(page);
	await page.goto(`/kids/${kid.id}/access`);
	await untilHydrated(page.getByLabel('Username'));
	for (const username of ['nobody-here', dee.username, '   ']) {
		await add(page, username, 'Caregiver');
		await expectFieldError(page.getByLabel('Username'), PARENT_NOT_FOUND);
	}
	await expectAccessible(page);
});

test('the only active guardian is told so and has no Leave; a disabled one does not count', async ({
	page,
	browser
}) => {
	await signedInParent(page, 'Ana');
	const kid = await addKid(page);
	const dee = await otherParent(browser, 'Dee');
	await dee.page.context().close();
	const only = page.getByText(
		`You are ${kid.name}’s only active guardian. Give another person guardian access`
	);
	const leave = leaveOf(page, 'Ana');
	await page.goto(`/kids/${kid.id}/access`);
	await expect(only).toBeVisible();
	await expect(leave).toHaveCount(0);
	await expectAccessible(page);

	await add(page, dee.username, 'Guardian');
	await expect(leave).toBeVisible();
	await expect(only).toHaveCount(0);

	const admin = await adminPage(browser);
	await disableParent(admin, dee.username);
	await admin.context().close();
	await page.reload();
	await expect(grant(page, 'Dee')).toContainText('Account disabled');
	await expect(only).toBeVisible();
	await expect(leave).toHaveCount(0);
	await expectAccessible(page);
});

test('a caregiver sees the child, leaves it, and it is gone', async ({ page, browser }) => {
	const theirs = await browser.newContext();
	const guardianPage = await theirs.newPage();
	await signedInParent(guardianPage, 'Gia');
	const kid = await addKid(guardianPage);
	const careContext = await browser.newContext();
	const carer = await careContext.newPage();
	const cleo = await signedInParent(carer, 'Cleo');
	await guardianPage.goto(`/kids/${kid.id}/access`);
	await add(guardianPage, cleo.username, 'Caregiver');
	await expect(grant(guardianPage, 'Cleo')).toContainText('Caregiver');
	await theirs.close();

	expect((await carer.goto(`/kids/${kid.id}/settings`))?.status()).toBe(404);
	expect((await carer.goto(`/kids/${kid.id}/access`))?.status()).toBe(404);
	// The caregiver view has no admin controls: with the leave panel open, the only buttons in the page are its own
	// and Home's timers (a caregiver logs; the legacy seed's child showed none).
	await carer.goto(`/kids/${kid.id}`);
	await expect(carer.getByRole('heading', { name: kid.name, level: 1 })).toBeVisible();
	await expect(carer.getByRole('link', { name: /^(Access|Settings|Parents|Child profile|Modules)\b/ })).toHaveCount(0);
	await carer.getByText('Leave this child', { exact: true }).click();
	await expect(
		carer.getByRole('main').getByRole('button').filter({ hasNotText: /^(Sleep|Tummy time)$/ })
	).toHaveText([`Yes, leave ${kid.name}`]);
	await expect(carer.getByRole('button', { name: /Remove|Change role|Add|Delete/ })).toHaveCount(0);
	await expectAccessible(carer);
	await carer.goto('/');
	await expect(carer.getByRole('link', { name: `Access for ${kid.name}` })).toHaveCount(0);
	await expect(carer.getByRole('link', { name: `Settings for ${kid.name}` })).toHaveCount(0);
	await expect(carer.getByRole('link', { name: 'Parents' })).toHaveCount(0);
	await carer.getByText('Leave this child', { exact: true }).click();
	await carer.getByRole('button', { name: `Yes, leave ${kid.name}` }).click();
	await carer.waitForURL('/');
	expect((await carer.goto(`/kids/${kid.id}`))?.status()).toBe(404);
	await careContext.close();
	expect(page).toBeTruthy();
});

/** Cleo guards Leo and Mia; Ana cares for Leo and guards Mia, her first child: as legacy's seeded people. */
async function family(page: Page, browser: Browser) {
	const cleo = await otherParent(browser, 'Cleo');
	const leo = await addKid(cleo.page, { name: 'Leo', birthDate: '2025-08-20', sex: 'Male' });
	const ana = await signedInParent(page, 'Ana');
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	await share(cleo.page, leo.id, ana.username, 'Caregiver');
	await expect(grant(cleo.page, 'Ana')).toContainText('Caregiver');
	return { cleo, ana, leo, mia };
}

test('a guardian sees the grants with their roles', async ({ page, browser }) => {
	const { cleo, leo } = await family(page, browser);
	await cleo.page.goto(`/kids/${leo.id}/access`);
	const p = cleo.page;
	await expect(p.getByRole('heading', { name: 'Access', level: 1 })).toBeVisible();
	await expect(grant(p, 'Cleo')).toContainText('Guardian');
	await expect(grant(p, 'Cleo')).toContainText('You');
	await expect(grant(p, 'Ana')).toContainText('Caregiver');
	// Cleo is the only guardian, and Ana is another person.
	await expect(leaveOf(p, 'Cleo')).toHaveCount(0);
	await expect(leaveOf(p, 'Ana')).toHaveCount(0);
	await expectAccessible(p);
	await p.context().close();
});

test(`once the other guardian left, a page opened before cannot leave: "${LAST_GUARDIAN}"`, async ({
	page,
	browser
}) => {
	const cleo = await otherParent(browser, 'Cleo');
	await signedInParent(page, 'Ana');
	const mia = await addKid(page, { name: 'Mia', birthDate: '2026-05-01', sex: 'Female' });
	await page.goto(`/kids/${mia.id}/access`);
	await add(page, cleo.username, 'Guardian');
	await expect(grant(page, 'Cleo')).toContainText('Guardian');
	await cleo.page.goto(`/kids/${mia.id}/access`);
	const leave = leaveOf(cleo.page, 'Cleo');
	await expect(leave).toBeVisible();
	await leaveOf(page, 'Ana').click();
	await page.getByRole('button', { name: 'Leave Mia', exact: true }).click();
	await expectLanding(page, { welcome: 'Ana' });

	await leave.click();
	await cleo.page.getByRole('button', { name: 'Leave Mia', exact: true }).click();
	await expect(cleo.page.getByRole('alert')).toHaveText(LAST_GUARDIAN);
	await cleo.page.goto(`/kids/${mia.id}/access`);
	await expect(grant(cleo.page, 'Ana')).toHaveCount(0);
	await expect(leave).toHaveCount(0);
	await cleo.page.context().close();
});

test('leaving as one of two guardians goes home without the kid', async ({ page, browser }) => {
	const { cleo, leo, mia } = await family(page, browser);
	await page.goto(`/kids/${mia.id}/access`);
	await add(page, cleo.username, 'Guardian');
	await expect(grant(page, 'Cleo')).toContainText('Guardian');
	await leaveOf(page, 'Ana').click();
	await page.getByRole('button', { name: 'Leave Mia', exact: true }).click();
	await expectLanding(page, { kid: leo });
	await expect(page.getByRole('heading', { name: mia.name, exact: true })).toHaveCount(0);
	await expectAccessible(page);
	await expectNotFoundPage(page, `/kids/${mia.id}`);
	await expectAccessible(page);
	await cleo.page.context().close();
});

test.describe('a caregiver leaves a kid', () => {
	const leaveControl = (page: Page) => page.getByText('Leave this child', { exact: true });
	const confirm = (page: Page, name: string) =>
		page.getByRole('button', { name: `Yes, leave ${name}` });
	const UNKNOWN_KID = '/kids/00000000-0000-0000-0000-000000000000';

	async function openLeave(page: Page, browser: Browser) {
		const f = await family(page, browser);
		await page.goto(`/kids/${f.leo.id}`);
		await leaveControl(page).click();
		await expect(
			page.getByText(
				`You will stop seeing ${f.leo.name}. Entries stay for everyone else, and a guardian can invite you again.`
			)
		).toBeVisible();
		return f;
	}

	async function expectLeft(page: Page, leo: { id: string; name: string }, mia: { id: string; name: string }) {
		await expectLanding(page, { kid: mia });
		await expect(page.getByRole('heading', { name: leo.name, exact: true })).toHaveCount(0);
		const unknown = await expectNotFoundPage(page, UNKNOWN_KID);
		for (const path of [`/kids/${leo.id}`, `/kids/${leo.id}/settings`, `/kids/${leo.id}/access`]) {
			expect(await expectNotFoundPage(page, path)).toBe(unknown);
		}
	}

	// The grant is still there: Cleo's Access page lists Ana.
	const stillShared = async (cleo: Page, leoId: string) => {
		await cleo.goto(`/kids/${leoId}/access`);
		await expect(grant(cleo, 'Ana')).toContainText('Caregiver');
	};

	test('only a caregiver gets the control, and the first click does not submit', async ({
		page,
		browser
	}) => {
		const { cleo, leo, mia } = await family(page, browser);
		await page.goto(`/kids/${leo.id}`);
		await expect(leaveControl(page)).toBeVisible();
		await expect(confirm(page, leo.name)).toBeHidden();
		await expectAccessible(page);
		await leaveControl(page).click();
		await expect(confirm(page, leo.name)).toBeVisible();
		await expectAccessible(page);
		await stillShared(cleo.page, leo.id);

		await page.goto(`/kids/${mia.id}`);
		await expect(page.getByRole('heading', { name: mia.name, level: 1 })).toBeVisible();
		await expect(leaveControl(page)).toHaveCount(0);
		await expectAccessible(page);
		await cleo.page.context().close();
	});

	test('the admin never reaches a kid page', async ({ page, browser }) => {
		const cleo = await otherParent(browser, 'Cleo');
		const leo = await addKid(cleo.page);
		await cleo.page.context().close();
		await signIn(page, person);
		await page.goto(`/kids/${leo.id}`);
		await expect(page).toHaveURL(/\/admin\/parents$/);
		await expect(leaveControl(page)).toHaveCount(0);
		await expectAccessible(page);
	});

	test('confirming leaves: home without the kid, then the 404 page everywhere', async ({
		page,
		browser
	}) => {
		const { cleo, leo, mia } = await openLeave(page, browser);
		await confirm(page, leo.name).click();
		await expectLeft(page, leo, mia);
		// The cookie follows the kid home the redirect landed on, never the kid just left.
		await page.goto('/');
		await expectLanding(page, { kid: mia });
		expect((await page.context().cookies()).find((c) => c.name === 'hbt_kid')?.value).toBe(mia.id);
		await expectAccessible(page);
		await cleo.page.goto(`/kids/${leo.id}/access`);
		await expect(grant(cleo.page, 'Ana')).toHaveCount(0);
		await expect(grant(cleo.page, 'Cleo')).toContainText('Guardian');
		await cleo.page.context().close();
	});

	test('closing the confirmation again sends no request', async ({ page, browser }) => {
		const { cleo, leo } = await openLeave(page, browser);
		await leaveControl(page).click();
		await expect(confirm(page, leo.name)).toBeHidden();
		await page.goto(`/kids/${leo.id}`);
		await expect(page.getByRole('heading', { name: leo.name, level: 1 })).toBeVisible();
		await stillShared(cleo.page, leo.id);
		await cleo.page.context().close();
	});

	test('hbt_kid pointing at another kid is left alone', async ({ page, browser, baseURL }) => {
		const { cleo, leo, mia } = await openLeave(page, browser);
		await page.context().addCookies([
			{ name: 'hbt_kid', value: mia.id, url: baseURL!, httpOnly: true, sameSite: 'Strict' }
		]);
		await confirm(page, leo.name).click();
		await expectLanding(page, { kid: mia });
		expect((await page.context().cookies()).find((c) => c.name === 'hbt_kid')?.value).toBe(mia.id);
		await cleo.page.context().close();
	});

	test('posted parent, parent_id and kid fields are ignored', async ({ page, browser }) => {
		const { cleo, leo, mia } = await openLeave(page, browser);
		await confirm(page, leo.name).evaluate(
			(button: HTMLButtonElement, forged: string[][]) => {
				for (const [name, value] of forged) {
					button.form?.append(
						Object.assign(document.createElement('input'), { type: 'hidden', name, value })
					);
				}
			},
			[
				['parent_id', 'someone-else'],
				['parent', 'someone-else'],
				['kid', mia.id]
			]
		);
		await confirm(page, leo.name).click();
		await expectLanding(page, { kid: mia });
		await expect(page.getByRole('heading', { name: mia.name, exact: true })).toBeVisible();

		await cleo.page.goto(`/kids/${leo.id}/access`);
		await expect(grant(cleo.page, 'Cleo')).toContainText('Guardian');
		await expect(grant(cleo.page, 'Ana')).toHaveCount(0);
		await cleo.page.context().close();
	});

	test('a grant revoked meanwhile still ends at home', async ({ page, browser }) => {
		const { cleo, leo, mia } = await openLeave(page, browser);
		await cleo.page.goto(`/kids/${leo.id}/access`);
		await grant(cleo.page, 'Ana')
			.getByRole('button', { name: `Remove Ana’s access to ${leo.name}` })
			.click();
		await expect(grant(cleo.page, 'Ana')).toHaveCount(0);
		await confirm(page, leo.name).click();
		await expectLanding(page, { kid: mia });
		await cleo.page.context().close();
	});

	test.describe('without JavaScript', () => {
		test.use({ javaScriptEnabled: false });

		// axe runs in the page, so the 404 pages are checked by the JavaScript tests above.
		test('the whole flow works', async ({ page, browser }) => {
			const { cleo, leo, mia } = await openLeave(page, browser);
			await confirm(page, leo.name).click();
			await expectLanding(page, { kid: mia });
			await expect(page.getByRole('status')).toHaveText('You left');
			await expect(page.getByRole('heading', { name: leo.name, exact: true })).toHaveCount(0);
			for (const path of [`/kids/${leo.id}`, `/kids/${leo.id}/settings`, `/kids/${leo.id}/access`]) {
				expect((await page.goto(path))?.status()).toBe(404);
				await expect(page.getByRole('heading', { name: 'We can’t find that page' })).toBeVisible();
			}
			await cleo.page.goto(`/kids/${leo.id}/access`);
			await expect(grant(cleo.page, 'Ana')).toHaveCount(0);
			await cleo.page.context().close();
		});
	});
});

test('a person whose account is disabled is marked so', async ({ page, browser }) => {
	const dan = await otherParent(browser, 'Dan');
	await dan.page.context().close();
	await signedInParent(page, 'Cleo');
	const leo = await addKid(page);
	await page.goto(`/kids/${leo.id}/access`);
	await add(page, dan.username, 'Caregiver');
	await expect(grant(page, 'Dan')).toContainText('Caregiver');
	await expect(page.getByText('Account disabled')).toHaveCount(0);
	const admin = await adminPage(browser);
	await disableParent(admin, dan.username);
	await admin.context().close();
	await page.reload();
	await expect(grant(page, 'Dan')).toContainText('Account disabled');
	await expect(grant(page, 'Cleo')).not.toContainText('Account disabled');
	await expectAccessible(page);
});
