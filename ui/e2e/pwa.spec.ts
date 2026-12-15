import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// testdata/goldens/ui (api/tools/record-goldens): the service worker's build version, which SvelteKit sets from the
// build's clock, is replaced there as here.
const GOLDENS = new URL('../../testdata/goldens/ui/', import.meta.url);
const SW_VERSION = /globalThis\.__sveltekit_[0-9a-z]+=\{(.*?)version:`[0-9]+`\}/g;

// No session cookie: the Node adapter serves static files before the hooks run.
test('the manifest and its icon are public static files with the right types', async ({
	request
}) => {
	const manifest = await request.get('/manifest.webmanifest', { maxRedirects: 0 });
	expect(manifest.status()).toBe(200);
	expect(manifest.headers()['content-type']).toContain('application/manifest+json');
	expect((await manifest.json()).start_url).toBe('/');

	const icon = await request.get('/icons/icon-192.png', { maxRedirects: 0 });
	expect(icon.status()).toBe(200);
	expect(icon.headers()['content-type']).toBe('image/png');
});

test('the service worker is a public static JavaScript file served without a redirect', async ({
	request
}) => {
	const worker = await request.get('/service-worker.js', { maxRedirects: 0 });
	expect(worker.status()).toBe(200);
	expect(worker.headers()['content-type']).toMatch(/javascript/);
});

test('the service worker and the manifest are the recorded goldens byte for byte', async ({
	request
}) => {
	for (const name of ['service-worker.js', 'manifest.webmanifest']) {
		const res = await request.get(`/${name}`, { maxRedirects: 0 });
		expect(res.status()).toBe(200);
		// latin1 keeps one character per byte, so the comparison is of bytes.
		let body = (await res.body()).toString('latin1');
		if (name === 'service-worker.js') {
			expect(body.match(SW_VERSION)).toHaveLength(1);
			body = body.replace(
				SW_VERSION,
				'globalThis.__sveltekit_{{version_hash}}={$1version:`{{version}}`}'
			);
		}
		expect(body).toBe(readFileSync(new URL(name, GOLDENS)).toString('latin1'));
	}
});

test('the public login page links the manifest and the touch icon', async ({ page }) => {
	await page.goto('/login');
	await expect(page.locator('head link[rel="manifest"]')).toHaveAttribute(
		'href',
		/manifest\.webmanifest$/
	);
	await expect(page.locator('head link[rel="apple-touch-icon"]')).toHaveAttribute(
		'href',
		/\/icons\/icon-192\.png$/
	);
});
