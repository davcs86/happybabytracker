import { expect, test, type Page } from '@playwright/test';
import { addKid, asAdmin, signedInParent } from '../hbt';

// happybabytracker's own pages (legacy tests/visual/pages.visual.spec.ts), each in the six projects of
// playwright.visual.config.ts. What differs per run (usernames, the child's age, dates and times) is masked.

const masks = (page: Page) => [
	// Folded away, a field still has its place: a mask there would cover what stands below the fold.
	page
		.locator('input[type="date"], input[type="datetime-local"], input[type="time"], time')
		.filter({ visible: true }),
	page.getByText(/\d+ (days?|weeks?|months?|years?)( old)?/),
	page.getByText(/p-[0-9a-f]{8}/),
	page.getByText(/^\d+ parents? · /)
];

async function expectScreenshot(page: Page, name: string) {
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => document.fonts.ready);
	await page.mouse.move(0, 0);
	await expect(page).toHaveScreenshot(name, {
		fullPage: true,
		animations: 'disabled',
		caret: 'hide',
		mask: masks(page)
	});
}

test('a parent’s pages', async ({ page }) => {
	test.slow();
	await signedInParent(page, 'Pat');
	await expectScreenshot(page, 'welcome.png');
	const kid = await addKid(page, { name: 'Kid', birthDate: '2026-06-01' });
	const pages: [string, string][] = [
		[`/kids/${kid.id}`, 'kid-home.png'],
		[`/kids/${kid.id}/timeline`, 'timeline.png'],
		[`/kids/${kid.id}/growth`, 'growth.png'],
		[`/kids/${kid.id}/vaccines`, 'vaccines.png'],
		[`/kids/${kid.id}/medication`, 'medication.png'],
		[`/kids/${kid.id}/visits`, 'visits.png'],
		[`/kids/${kid.id}/milestones`, 'milestones.png'],
		[`/kids/${kid.id}/export`, 'export.png'],
		[`/kids/${kid.id}/profile`, 'kid-profile.png'],
		[`/kids/${kid.id}/log/bottles`, 'log-bottle.png'],
		['/kids/new', 'kid-new.png'],
		['/account', 'hbt-account.png'],
		['/account/notifications', 'notifications.png']
	];
	for (const [path, name] of pages) {
		await page.goto(path);
		await expectScreenshot(page, name);
	}
});

test('the admin’s parents list', async ({ page }) => {
	await asAdmin(page);
	// Before hydration a removed row would be drawn again.
	await page.waitForLoadState('networkidle');
	// The list holds every parent the run made: only the screen's frame is stable.
	await page.evaluate(() => {
		for (const li of document.querySelectorAll('main ul > li')) li.remove();
	});
	await expectScreenshot(page, 'admin-parents.png');
});
