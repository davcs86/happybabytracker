import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** axe finds nothing on the settled page: a sheet or dialog still closing is not part of it. */
export async function expectAccessible(page: Page): Promise<void> {
	await expect(
		page.locator(
			['sheet-content', 'sheet-overlay', 'alert-dialog-content', 'alert-dialog-overlay']
				.map((slot) => `[data-slot="${slot}"][data-state="closed"]`)
				.join(', ')
		)
	).toHaveCount(0);
	const results = await new AxeBuilder({ page }).analyze();
	expect(results.violations).toEqual([]);
}
