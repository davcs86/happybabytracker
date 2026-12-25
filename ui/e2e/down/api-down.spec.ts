import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { SAVE_FAILED } from '../../src/lib/constants';
import { expectAccessible } from '../accessible';
import { origin, sessionCookie } from '../env';

// Runs after scripts/ui-e2e.sh has stopped the API, as ../api-down.spec.ts does. src/error.html, which the server draws
// when the app cannot: the layout of the design's error page (docs/plans/ui-redesign/prototype/Error.dc.html).
const SESSION = `${'S'.repeat(42)}A`;

for (const colorScheme of ['light', 'dark'] as const) {
	test(`with the API down a page says so in the app's own look, ${colorScheme}`, async ({
		page,
		baseURL
	}) => {
		await page.emulateMedia({ colorScheme });
		const cookie = { name: sessionCookie, value: SESSION, path: '/', secure: true };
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

// Nothing else can break a connection between the UI's server and the API: this server stands where the API stood
// (scripts/ui-e2e.sh's address) and knows one parent and one child, as much as a save asks before it stores.
const API = { host: '127.0.0.1', port: 9210 };
const ANSWERS: Record<string, object> = {
	WhoAmI: { user: { id: 'p1', username: 'parent', roles: ['parent'], permissions: [] } },
	GetProfile: {
		profile: {
			id: 'p1',
			username: 'parent',
			displayName: 'Parent',
			units: { weight: 'kg', length: 'cm', volume: 'ml', temp: 'c' }
		}
	},
	GetKid: {
		kid: {
			id: 'k1',
			name: 'Kid',
			birthDate: '2026-01-02',
			sex: 'female',
			timeZone: 'UTC',
			growthSource: 'who',
			vaccineSchema: 'us',
			reminderOverdueMinutes: 30,
			tummyGoalMinutes: 20,
			role: 'guardian'
		}
	}
};

for (const [title, last, outcome, sentence] of [
	[
		'breaks once the API has the save',
		'CreateBottle',
		'no-answer',
		'No answer. We can’t tell whether it worked. Check before you try again.'
	],
	['is never made', 'GetKid', 'server-error', SAVE_FAILED['server-error'].sentence]
] as const) {
	test(`a save whose connection to the API ${title} is told as ${outcome}`, async ({ request }) => {
		const calls: string[] = [];
		const api = createServer((req, res) => {
			const call = req.url!.split('/').at(-1)!;
			calls.push(call);
			req.resume().on('end', () => {
				// A connection of its own for each call, so that the next one finds nobody after the last.
				res.setHeader('connection', 'close');
				if (call === last) api.close();
				if (!(call in ANSWERS)) return void req.socket.destroy();
				res.setHeader('content-type', 'application/json');
				res.end(JSON.stringify(ANSWERS[call]));
			});
		});
		await new Promise<void>((up) => api.listen(API.port, API.host, up));
		try {
			const response = await request.post('/kids/k1/log/bottles?/save', {
				headers: {
					cookie: `${sessionCookie}=${SESSION}`,
					origin,
					accept: 'application/json',
					'x-sveltekit-action': 'true'
				},
				form: { contents: 'formula', volume: '95', volume_unit: 'ml' }
			});
			expect(calls.at(-1)).toBe(last);
			const answer = await response.json();
			expect(answer).toMatchObject({
				type: 'failure',
				status: outcome === 'no-answer' ? 504 : 500
			});
			expect(answer.data).toContain(sentence);
		} finally {
			api.close();
		}
	});
}
