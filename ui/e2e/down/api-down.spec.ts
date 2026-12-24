import { expect, test } from '@playwright/test';
import { expectAccessible } from '../accessible';
import { sessionCookie } from '../env';

// Runs after scripts/ui-e2e.sh has stopped the API, as ../api-down.spec.ts does. src/error.html, which the server draws
// when the app cannot: the layout of the design's error page (docs/plans/ui-redesign/prototype/Error.dc.html).
for (const colorScheme of ['light', 'dark'] as const) {
	test(`with the API down a page says so in the app's own look, ${colorScheme}`, async ({
		page,
		baseURL
	}) => {
		await page.emulateMedia({ colorScheme });
		const cookie = { name: sessionCookie, value: `${'S'.repeat(42)}A`, path: '/', secure: true };
		await page.context().addCookies([{ ...cookie, domain: new URL(baseURL!).hostname }]);
		const response = await page.goto('/kids');
		expect(response?.status()).toBe(503);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(
			'The app can’t reach its server right now'
		);
		await expect(page.getByText('Error 503').filter({ visible: true })).toHaveCount(1);
		const again = page.getByRole('link', { name: 'Try again' });
		expect((await again.boundingBox())!.height).toBe(52);
		await expect(page.locator('main')).toHaveCSS('display', 'flex');
		await expectAccessible(page);
	});
}
