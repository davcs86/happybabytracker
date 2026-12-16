// tenantkit: generated, do not edit
import { expect, type Locator, type Page } from '@playwright/test';
import { adminSkipReason, person, signIn } from './env';

/** The design system's three layouts: the phone, the side navigation (from 768 px) and the wide layout. */
export const WIDTHS = [390, 980, 1280] as const;
export type Width = (typeof WIDTHS)[number];
/** Each width's viewport, as the visual projects have it. */
export const viewport = (width: Width) => ({ width, height: width === 390 ? 844 : 800 });

/**
 * A kit page, or one of its sheets and dialogs open, as a test reaches it. `open` navigates afresh at the current
 * viewport and resolves once the view shows, with the open sheet or dialog for a state and undefined for a page.
 */
export type View = {
	title: string;
	/** nobody: signed out; person: signed in; administrator: signed in, skipping as adminSkipReason says. */
	who: 'nobody' | 'person' | 'administrator';
	/** The widths the view exists at; all three by default. */
	widths?: readonly Width[];
	/** Once, after signing in: makes what the view shows, or returns why it cannot (and the test skips). */
	prepare?: (page: Page) => Promise<string | undefined>;
	open: (page: Page) => Promise<Locator | undefined>;
	/** Once, at the end, whatever happened: removes what prepare made. */
	cleanup?: (page: Page) => Promise<void>;
};

/** Signs in as the view needs; a reason to skip, if the view cannot be shown to person. */
export async function reach(page: Page, view: View): Promise<string | undefined> {
	if (view.who === 'nobody') return undefined;
	await signIn(page, person);
	if (view.who === 'administrator') {
		const skip = await adminSkipReason(page);
		if (skip !== undefined) return skip;
	}
	return view.prepare?.(page);
}

/** Loads path and waits for the app to hydrate, so a click opens a sheet rather than following its link. */
async function hydrated(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

async function atPage(page: Page, path: string): Promise<undefined> {
	expect((await page.goto(path))?.status(), path).toBe(200);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	return undefined;
}

/** Opens the dialog of that name by clicking trigger, retried until it shows. */
async function dialog(
	page: Page,
	trigger: () => Locator,
	name: string,
	role: 'dialog' | 'alertdialog' = 'dialog'
) {
	const sheet = page.getByRole(role, { name, exact: true });
	await expect(async () => {
		if (!(await sheet.isVisible())) await trigger().click();
		await expect(sheet).toBeVisible({ timeout: 1000 });
	}).toPass();
	return sheet;
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768;

async function more(page: Page) {
	return dialog(page, () => page.getByRole('button', { name: 'More', exact: true }), 'More');
}

/** Every kit page, then every sheet and dialog it opens. */
export const views: View[] = [
	{ title: '/login', who: 'nobody', open: (page) => atPage(page, '/login') },
	{ title: '/', who: 'person', open: (page) => atPage(page, '/') },
	{ title: '/account', who: 'person', open: (page) => atPage(page, '/account') },
	{
		title: 'the More sheet',
		who: 'person',
		widths: [390],
		open: async (page) => {
			await hydrated(page, '/');
			return more(page);
		}
	},
	{
		title: 'the Change theme sheet',
		who: 'person',
		open: async (page) => {
			await hydrated(page, '/');
			const from = isPhone(page)
				? await more(page)
				: page.getByRole('navigation', { name: 'Primary' }).filter({ visible: true });
			return dialog(page, () => from.getByRole('button', { name: 'Change theme' }), 'Change theme');
		}
	}
];
