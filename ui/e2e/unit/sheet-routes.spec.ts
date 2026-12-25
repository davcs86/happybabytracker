import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from './vitest';

// The child's form pages that open in a sheet (src/lib/drawer.ts), the tracker forms' with them since the kit's
// drawerRoutes takes their matcher (v1.4.2), are what import.meta.glob found at build time, so the
// built client is read: a pattern the glob reads otherwise (B9b's '[kid]', a character class) leaves a page out with
// no error, and its links navigate instead. Run after a build: scripts/ui-e2e.sh builds before its tests.

const CLIENT = resolve(import.meta.dirname, '../../build/client/_app/immutable');

const SHEET_PAGES = [
	'new',
	'[kid]/settings',
	'[kid]/modules',
	'[kid]/access',
	'[kid]/growth/new',
	'[kid]/vaccines/new',
	'[kid]/medication/new',
	'[kid]/visits/new',
	'[kid]/milestones/new',
	'[kid]/growth/[entry]',
	'[kid]/vaccines/dismiss',
	'[kid]/vaccines/[administration]',
	'[kid]/medication/[medication]',
	'[kid]/medication/doses/[dose]',
	'[kid]/visits/[visit]/edit',
	'[kid]/visits/[visit]/outcome',
	'[kid]/milestones/[entry]',
	'[kid]/log/[tracker=tracker]',
	'[kid]/log/[tracker=tracker]/[entry]'
].map((p) => `/src/routes/(app)/kids/${p}/+page.svelte`);

const GLOB_KEY = /"(\/src\/routes\/\(app\)\/kids\/[^"]*\/\+page\.svelte)"/g;

function builtKidPages(): string[] {
	const found = new Set<string>();
	const walk = (dir: string) => {
		for (const e of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, e.name);
			if (e.isDirectory()) walk(path);
			else if (e.name.endsWith('.js')) {
				for (const m of readFileSync(path, 'utf8').matchAll(GLOB_KEY)) found.add(m[1]);
			}
		}
	};
	walk(CLIENT);
	return [...found].sort();
}

describe('the sheet routes in the built client', () => {
	it('are every child form page, and nothing else', () => {
		expect(builtKidPages()).toEqual([...SHEET_PAGES].sort());
	});
});
