import { describe, expect, it } from './vitest';
import { adminNav, parentNav, type ParentNavInput } from '../../src/lib/nav';
import type { ModuleState } from '../../src/lib/types';

// The kit's shell adds Account, Change theme and Sign out after these, and marks the current entry (shell.spec.ts).
const base: ParentNavInput = { kidId: 'k1', role: 'guardian', modules: null, path: '/account' };
const ids = (i: Partial<ParentNavInput>) => parentNav({ ...base, ...i }).map((e) => e.id);
const off = (module: ModuleState['module']): ModuleState => ({
	module,
	enabled: false,
	default: true,
	overridden: true
});

describe('parentNav', () => {
	it('lists the tabs, then the guardian entries in the fixed order', () => {
		expect(ids({})).toEqual([
			'home',
			'timeline',
			'growth',
			'vaccines',
			'medication',
			'visits',
			'milestones',
			'export',
			'modules',
			'profile'
		]);
		expect(
			parentNav(base)
				.filter((e) => e.primary)
				.map((e) => e.id)
		).toEqual(['home', 'timeline', 'growth']);
	});

	it('gives a caregiver no guardian entries', () => {
		expect(ids({ role: 'caregiver' })).toEqual([
			'home',
			'timeline',
			'growth',
			'vaccines',
			'medication',
			'visits',
			'milestones',
			'export'
		]);
	});

	it('keeps only the child-free entries when there is no child', () => {
		expect(ids({ kidId: null, role: null })).toEqual(['home', 'timeline', 'growth']);
	});

	it('hides the entries of a module that is switched off, and nothing when unknown', () => {
		expect(ids({ modules: [off('medication'), off('vaccination')] })).not.toContain('medication');
		expect(ids({ modules: [off('vaccination')] })).not.toContain('vaccines');
		expect(ids({ modules: [off('visits')] })).not.toContain('visits');
		expect(ids({ modules: [off('sleep')] })).toEqual(ids({}));
		expect(ids({ modules: null })).toContain('medication');
	});

	it('links every entry under the child', () => {
		expect(parentNav(base).map((e) => e.href)).toEqual([
			'/',
			'/timeline',
			'/growth',
			'/kids/k1/vaccines',
			'/kids/k1/medication',
			'/kids/k1/visits',
			'/kids/k1/milestones',
			'/kids/k1/export',
			'/kids/k1/modules',
			'/kids/k1/profile'
		]);
	});

	it('marks Home on the child’s Home and its log forms only', () => {
		const home = (path: string, i: Partial<ParentNavInput> = {}) =>
			!!parentNav({ ...base, ...i, path }).find((e) => e.id === 'home')?.match;
		for (const path of ['/kids/k1', '/kids/k1/log/bottles', '/kids/k1/log/sleep/s1']) {
			expect([path, home(path)]).toEqual([path, true]);
		}
		// A page whose module is off has no entry of its own, and Home does not stand in for it.
		for (const path of [
			'/',
			'/kids',
			'/kids/new',
			'/kids/k1/medication',
			'/kids/k1/access',
			'/kids/k1/logs'
		]) {
			expect([path, home(path, { modules: [off('medication')] })]).toEqual([path, false]);
		}
		expect(home('/kids/k1', { kidId: null, role: null })).toBe(false);
	});

	it('counts Access and Edit details as Child profile', () => {
		expect(parentNav(base).find((e) => e.id === 'profile')?.match).toEqual([
			'/kids/*/access',
			'/kids/*/settings'
		]);
	});

	it('gives the admin the parents list only', () => {
		expect(adminNav().map((e) => e.href)).toEqual(['/admin/parents']);
	});
});
