import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from './vitest';

const src = resolve(import.meta.dirname, '../../src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) =>
	f.endsWith('.svelte')
);

describe('alert boxes', () => {
	it('give a refusal or a failure the error look', () => {
		const plain = files.flatMap((f) =>
			[...readFileSync(resolve(src, f), 'utf8').matchAll(/<Alert\.Root[^>]*role="alert"[^>]*>/g)]
				.filter(([tag]) => !tag.includes('variant="destructive"'))
				.map(() => f)
		);
		// A timer that ran over a day is a notice: nothing was refused.
		expect(plain).toEqual(['lib/components/RunningTimer.svelte']);
	});
});
