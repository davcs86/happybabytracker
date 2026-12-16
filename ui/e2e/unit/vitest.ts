import { expect, test } from '@playwright/test';

// The legacy unit tests' vitest API on Playwright's runner, which the kit's CI runs (pnpm test:e2e): describe, it,
// it.each as vitest names and spreads its cases (every case an array: spread; else one argument).

type Fn = (...args: any[]) => void | Promise<void>;

const title = (name: string, args: unknown[]) => {
	let i = 0;
	return name.replace(/%[sjdi]/g, (m) => {
		const v = args[i++];
		return m === '%j' ? String(JSON.stringify(v)) : String(v);
	});
};

export const describe = (name: string, fn: () => void) => test.describe(name, fn);

export const it = Object.assign((name: string, fn: Fn) => test(name, () => fn()), {
	each:
		(cases: readonly unknown[]) =>
		(name: string, fn: Fn): void => {
			const spread = cases.every(Array.isArray);
			for (const c of cases) {
				const args = spread ? [...(c as unknown[])] : [c];
				test(title(name, args), () => fn(...args));
			}
		}
});

export { expect };
