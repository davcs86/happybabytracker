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

// vitest runs two cases of the same title; Playwright refuses them, so a repeat is numbered, per spec file (the
// runner loads a file once to list it and again to run it: the numbers must come out the same).
const seen = new Map<string, number>();
const specFile = () => /\(?([^()\s]+\.spec\.ts)/.exec(new Error().stack?.split('\n').slice(2).join('\n') ?? '')?.[1];
const unique = (name: string) => {
	const key = `${specFile()}\0${name}`;
	const n = (seen.get(key) ?? 0) + 1;
	seen.set(key, n);
	return n === 1 ? name : `${name} (${n})`;
};

type EachReturn<T> = (
	name: string,
	fn: (...args: T extends any[] ? T : never) => void | Promise<void>
) => void;
type ExtractArgs<T extends ReadonlyArray<any>> = { [K in keyof T]: T[K] extends ReadonlyArray<infer U> ? U : never };
// vitest's own overloads, so a case's arguments are typed as vitest types them.
type Each = {
	<T extends any[] | [any]>(cases: ReadonlyArray<T>): EachReturn<T>;
	<T extends ReadonlyArray<any>>(cases: ReadonlyArray<T>): EachReturn<ExtractArgs<T>>;
	<T>(cases: ReadonlyArray<T>): EachReturn<T[]>;
};

const each: Each =
	(cases: ReadonlyArray<unknown>) =>
	(name: string, fn: Fn): void => {
		const spread = cases.every(Array.isArray);
		for (const c of cases) {
			const args = spread ? [...(c as unknown[])] : [c];
			test(unique(title(name, args)), () => fn(...args));
		}
	};

export const it = Object.assign((name: string, fn: Fn) => test(name, () => fn()), { each });

const calls = (received: unknown) => (received as Mock).mock.calls;

// Deep equality as vitest's toHaveBeenCalledWith reads it, asymmetric matchers (expect.any …) included.
function equal(a: unknown, b: unknown): boolean {
	if (b && typeof (b as { asymmetricMatch?: unknown }).asymmetricMatch === 'function') {
		return (b as { asymmetricMatch: (x: unknown) => boolean }).asymmetricMatch(a);
	}
	if (Object.is(a, b)) return true;
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
	const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
	return (
		ka.length === kb.length &&
		kb.every((k) => equal((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
	);
}

// The mock matchers vitest has and Playwright's expect lacks.
const expectWithMocks = expect.extend({
	toHaveBeenCalled(received: unknown) {
		const pass = calls(received).length > 0;
		return { pass, message: () => `expected the mock ${pass ? 'not ' : ''}to have been called` };
	},
	toHaveBeenCalledTimes(received: unknown, times: number) {
		const n = calls(received).length;
		return { pass: n === times, message: () => `expected ${times} calls, got ${n}` };
	},
	toHaveBeenCalledWith(received: unknown, ...args: unknown[]) {
		const pass = calls(received).some((c) => equal(c, args));
		return {
			pass,
			message: () =>
				`expected the mock ${pass ? 'not ' : ''}to have been called with ${JSON.stringify(args)}; calls: ${JSON.stringify(calls(received))}`
		};
	}
});

export { expectWithMocks as expect };

export const beforeEach = (fn: () => void | Promise<void>) => test.beforeEach(() => fn());
export const afterEach = (fn: () => void | Promise<void>) => test.afterEach(() => fn());

type Mock = ((...args: any[]) => any) & {
	_isMockFunction: true;
	getMockName: () => string;
	mock: { calls: unknown[][]; results: { type: 'return' | 'throw'; value: unknown }[] };
	mockResolvedValueOnce: (value: unknown) => Mock;
};

const RealDate = Date;

// vitest's vi as far as the legacy tests use it: mock functions (the shape expect's toHaveBeenCalled* reads) and a
// fixed Date.
export const vi = {
	fn<T extends (...args: any[]) => any = (...args: any[]) => any>(
		impl: T = (() => undefined) as unknown as T
	): Mock & T {
		const mock: Mock['mock'] = { calls: [], results: [] };
		const once: ((...args: any[]) => any)[] = [];
		const f = ((...args: unknown[]) => {
			mock.calls.push(args);
			try {
				const value = (once.shift() ?? impl)(...args);
				mock.results.push({ type: 'return', value });
				return value;
			} catch (e) {
				mock.results.push({ type: 'throw', value: e });
				throw e;
			}
		}) as Mock & T;
		f._isMockFunction = true;
		f.getMockName = () => 'vi.fn()';
		f.mock = mock;
		f.mockResolvedValueOnce = (value: unknown) => {
			once.push(async () => value);
			return f;
		};
		return f;
	},
	useFakeTimers({ now }: { now: number | Date; toFake?: string[] }) {
		const fixed = new RealDate(now).getTime();
		class FixedDate extends RealDate {
			constructor(...args: unknown[]) {
				if (args.length === 0) super(fixed);
				else super(...(args as [number]));
			}
			static now() {
				return fixed;
			}
		}
		globalThis.Date = FixedDate as DateConstructor;
	},
	useRealTimers() {
		globalThis.Date = RealDate;
	}
};
