import { expect, type Page } from '@playwright/test';
import { expectAccessible } from './accessible';
import { asParent, daysAgo, newKid, parentsTest, PHONE, postRedirect } from './hbt';

const test = parentsTest;
test.use({ viewport: PHONE });

const TODAY = daysAgo(0);

// A child with one record of each kind that has a Delete of its own; each edit page's address.
async function records(page: Page) {
	const kid = await newKid(page, { name: 'Ivy', birthDate: daysAgo(300) });
	const at = (path: string) => `/kids/${kid.id}/${path}`;
	const idIn = async (list: string, path: string) => {
		const html = await (await page.request.get(at(list))).text();
		const id = new RegExp(`href="[^"]*/${path}/([A-Za-z0-9-]{8,})["?]`).exec(html)?.[1];
		if (!id) throw new Error(`no link to ${path}`);
		return at(`${path}/${id}`);
	};
	await postRedirect(page, at('log/diapers?/save'), { at: `${TODAY}T00:01`, kind: 'wet' });
	await postRedirect(page, at('growth/new?/save'), {
		measured_on: TODAY,
		weight_unit: 'kg',
		weight_kg: '9',
		length_unit: 'cm',
		head_unit: 'cm'
	});
	await postRedirect(page, at('milestones/new?/save'), { text: 'Waves', reached_on: TODAY });
	await postRedirect(page, at('vaccines/new?/save'), { given_on: TODAY, antigens: ['typhoid'] });
	await postRedirect(page, at('medication/new?/save'), {
		name: 'Syrup',
		dose: '2 ml',
		kind: 'none',
		active: 'on'
	});
	const course = await idIn('medication', 'medication');
	const medication = course.split('/').at(-1)!;
	await postRedirect(page, at('medication?/log'), { medication, amount: '' });
	const visit = await postRedirect(page, at('visits/new?/save'), {
		starts_at: `${daysAgo(-3)}T09:15`,
		duration_min: '30',
		kind: 'other'
	});
	const list = await (await page.request.get(at('visits'))).text();
	const visitId = new RegExp(`${at('visits')}/([A-Za-z0-9-]{8,})`).exec(`${visit} ${list}`)?.[1];
	return [
		[await idIn('timeline', 'log/diapers'), 'Delete this entry', 'Yes, delete this entry'],
		[await idIn('growth', 'growth'), 'Delete this measurement', 'Yes, delete this measurement'],
		[await idIn('milestones', 'milestones'), 'Delete this milestone', 'Yes, delete this milestone'],
		[await idIn('vaccines', 'vaccines'), 'Delete this vaccination', 'Yes, delete this vaccination'],
		[course, 'Delete this course', 'Yes, delete this course'],
		[
			await idIn(`medication?medication=${medication}`, 'medication/doses'),
			'Delete this dose',
			'Yes, delete this dose'
		],
		[at(`visits/${visitId}`), 'Delete visit', 'Yes, delete this visit'],
		[at('settings'), `Delete all data for ${kid.name}…`, `Delete all data for ${kid.name}`]
	];
}

test('every Delete is one red outlined button, and asks first, with Cancel beside its button', async ({
	page,
	ana
}) => {
	test.slow();
	await asParent(page, ana);
	const looks = new Set<string>();
	for (const [path, trigger, confirm] of await records(page)) {
		await test.step(trigger, async () => {
			await page.goto(path);
			await page.waitForLoadState('networkidle');
			const summary = page.locator('summary').filter({ hasText: trigger });
			const yes = page.getByRole('button', { name: confirm, exact: true });
			const cancel = page.locator('details[open]').getByRole('link', { name: 'Cancel' });
			await expect(yes).toBeHidden();
			looks.add(
				await summary.evaluate((el) => {
					const s = getComputedStyle(el);
					const { width, height } = el.getBoundingClientRect();
					return [s.color, s.borderColor, s.borderWidth, s.borderRadius, width, height].join(' · ');
				})
			);
			await summary.click();
			await expect(yes).toBeVisible();
			await expectAccessible(page);
			const [a, b] = [await yes.boundingBox(), await cancel.boundingBox()];
			expect(b!.y).toBe(a!.y);
			expect(b!.x).toBeGreaterThan(a!.x + a!.width);
			expect(b!.x + b!.width).toBeLessThanOrEqual(PHONE.width - 16);
			await cancel.click();
			await expect(yes).toBeHidden();
			await expect(summary).toBeFocused();
			expect(new URL(page.url()).pathname).toBe(path);
		});
	}
	expect([...looks]).toEqual([expect.stringMatching(/ · 48$/)]);
	const [color, border] = [...looks][0].split(' · ');
	expect(color).toBe(border);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('Cancel loads the page again, with the confirm closed and nothing deleted', async ({
		page,
		ana
	}) => {
		await asParent(page, ana);
		const [[path, trigger, confirm]] = await records(page);
		await page.goto(path);
		await page.getByText(trigger, { exact: true }).click();
		await expect(page.getByRole('button', { name: confirm })).toBeVisible();
		await page.locator('details[open]').getByRole('link', { name: 'Cancel' }).click();
		await expect(page.getByRole('button', { name: confirm })).toBeHidden();
		expect(new URL(page.url()).pathname).toBe(path);
		await expect(page.getByText(trigger, { exact: true })).toBeVisible();
	});
});
