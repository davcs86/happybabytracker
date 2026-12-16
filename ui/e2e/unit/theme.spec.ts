import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from './vitest';
import { parseTheme, returnPath, THEMES } from '../../src/lib/server/theme';

// The kit's theme module, which its package exports to Svelte only: read from its file.
const kitTheme = async (): Promise<{ THEMES: readonly string[]; parseTheme(v: unknown): string }> => {
	const root = dirname(createRequire(import.meta.url).resolve('@hom3lab/tenant-kit-ui/package.json'));
	return import(pathToFileURL(join(root, 'dist/theme.js')).href);
};

describe('parseTheme', () => {
	it.each(['light', 'dark', 'auto'])('accepts %s', (t) => {
		expect(parseTheme(t)).toBe(t);
	});

	it.each([null, undefined, '', 'Dark', 'sepia', 3, ['dark']])('refuses %j', (t) => {
		expect(parseTheme(t)).toBeNull();
	});

	it('defaults to auto', async () => {
		const kit = await kitTheme();
		expect(kit.parseTheme('nope')).toBe('auto');
		expect(kit.parseTheme('dark')).toBe('dark');
	});

	it("knows the kit's themes", async () => {
		expect([...THEMES]).toEqual([...(await kitTheme()).THEMES]);
	});
});

describe('returnPath', () => {
	it.each(['/', '/kids/abc/timeline', '/kids/abc/growth?measure=weight', '/account#devices'])(
		'keeps %s',
		(p) => {
			expect(returnPath(p)).toBe(p);
		}
	);

	it.each([
		'//evil.example',
		'/\\evil.example',
		'https://evil.example/',
		'evil',
		'/a b',
		'/a\nb',
		'',
		null,
		undefined,
		['/x']
	])('falls back to / for %j', (p) => {
		expect(returnPath(p)).toBe('/');
	});
});
