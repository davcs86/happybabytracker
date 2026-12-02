import { expect, test, type Page } from '@playwright/test';
import { todayIn } from '../src/lib/format.js';
import { formatDayHeading } from '../src/lib/timeline.js';
import { expectAccessible, expectNotFoundPage, signIn } from './helpers.js';
import { ANA, DAN, IVY, LEO, resetStub, stubAs } from './stub-api.js';

// The stub's scores are fake: a score is checked by its shape, never its number.

test.beforeEach(async () => {
	await resetStub();
});

type Api = Awaited<ReturnType<typeof stubAs>>;

const WHO = 'WHO Child Growth Standards (2006) and Growth Reference (2007)';
const CDC = 'CDC 2000 Growth Charts';
const MS_PER_DAY = 86_400_000;
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10);

const growthUrl = (kid: string, measure?: string) =>
	`/kids/${kid}/growth${measure ? `?measure=${measure}` : ''}`;
const chart = (page: Page) => page.locator('svg[role="img"]');
const curveLines = (page: Page) => chart(page).locator('[data-line]');
const kidPoints = (page: Page) => chart(page).locator('circle[data-point]');
const rows = (page: Page) => page.getByRole('list', { name: 'Measurements' }).getByRole('listitem');
const measureLink = (page: Page, name: string) =>
	page.getByRole('navigation', { name: 'Measures' }).getByRole('link', { name, exact: true });
const overflows = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

const kg = (amount: number) => ({ unit: 'kg', amount });
const cm = (amount: number) => ({ unit: 'cm', amount });
const MID = addDays(IVY.birthDate, 150);
const TODAY = todayIn(IVY.timeZone);

// Ivy (term, Ana guards her): at birth, at 150 days with a head circumference, and today.
async function seedIvy(api: Api, note: string | null = 'after the bath') {
	const post = async (body: Record<string, unknown>) => {
		const r = await api('POST', `/v1/kids/${IVY.id}/growth`, body);
		expect(r.status).toBe(201);
		return r.body as { id: string };
	};
	await post({ measured_on: IVY.birthDate, weight: kg(3300), length: cm(500) });
	await post({ measured_on: MID, weight: kg(6500), length: cm(640), head: cm(420) });
	return post({ measured_on: TODAY, weight: kg(9500), length: cm(760), note });
}

test('three measurements are listed newest first with scores over the source’s lines', async ({
	page
}) => {
	const latest = await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page)).toHaveText([
		new RegExp(formatDayHeading(TODAY)),
		new RegExp(formatDayHeading(MID)),
		new RegExp(formatDayHeading(IVY.birthDate))
	]);
	await expect(rows(page).first()).toContainText(/Weight 9\.5 kg: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText(/Length 76 cm: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText(/BMI [\d.]+: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText('after the bath');
	await expect(rows(page).first().getByRole('link', { name: /Edit/ })).toHaveAttribute(
		'href',
		`/kids/${IVY.id}/growth/${latest.id}`
	);
	await expect(page.getByRole('link', { name: 'Add measurement' })).toHaveAttribute(
		'href',
		`/kids/${IVY.id}/growth/new`
	);
	await expect(measureLink(page, 'Weight')).toHaveAttribute('aria-current', 'page');
	await expect(curveLines(page)).toHaveCount(5);
	await expect(kidPoints(page)).toHaveCount(3);
	await expect(chart(page)).toHaveAccessibleName(/Weight/);
	await expect(chart(page).getByText('Age (months)', { exact: true })).toHaveCount(1);
	await expect(page.getByRole('link', { name: 'Growth', exact: true })).toHaveAttribute(
		'aria-current',
		'page'
	);
	await expectAccessible(page);
});

test('the measure links switch the chart and keep the list', async ({ page }) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await measureLink(page, 'Length').click();
	await expect(page).toHaveURL(growthUrl(IVY.id, 'length'));
	await expect(measureLink(page, 'Length')).toHaveAttribute('aria-current', 'page');
	await expect(measureLink(page, 'Weight')).not.toHaveAttribute('aria-current', 'page');
	await expect(chart(page)).toHaveAccessibleName(/Length/);
	await expect(chart(page).getByText('Length (cm)', { exact: true })).toHaveCount(1);
	await expect(kidPoints(page)).toHaveCount(3);
	await expect(rows(page)).toHaveCount(3);

	await measureLink(page, 'Head circumference').click();
	await expect(page).toHaveURL(growthUrl(IVY.id, 'head'));
	await expect(kidPoints(page)).toHaveCount(1);
	await expect(rows(page)).toHaveCount(3);
	await expectAccessible(page);

	await measureLink(page, 'BMI').click();
	await expect(page).toHaveURL(growthUrl(IVY.id, 'bmi'));
	await expect(chart(page).getByText('BMI (kg/m²)', { exact: true })).toHaveCount(1);
	await expect(kidPoints(page)).toHaveCount(3);
});

test('switching the kid’s source changes the shown source and its curves', async ({ page }) => {
	const api = await stubAs(ANA);
	await seedIvy(api);
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(page.getByTestId('growth-source')).toContainText(WHO);
	await expect(curveLines(page)).toHaveCount(5);

	expect((await api('PATCH', `/v1/kids/${IVY.id}`, { growth_source: 'cdc' })).status).toBe(200);
	await page.goto(growthUrl(IVY.id));
	await expect(page.getByTestId('growth-source')).toContainText(CDC);
	await expect(curveLines(page)).toHaveCount(9);
	await expect(chart(page).getByText('97th', { exact: true })).toHaveCount(1);
	await expect(chart(page).getByText('5th', { exact: true })).toHaveCount(1);
	await expectAccessible(page);
});

test('a preterm kid shows both ages and is plotted at corrected age', async ({ page }) => {
	const api = await stubAs(ANA);
	await signIn(page, ANA);
	// Leo is past his second birthday: the axis is chronological, his earlier rows still corrected.
	await page.goto(growthUrl(LEO.id));
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page).nth(1)).toContainText(/\(corrected [^)]+\)/);
	await expect(rows(page).nth(2)).toContainText('(before expected term)');
	await expect(rows(page).nth(2)).toContainText('Weight 2.5 kg: before expected term');
	await expect(kidPoints(page)).toHaveCount(2);
	await expect(
		chart(page).getByText('Age (months; corrected before the second birthday)', { exact: true })
	).toHaveCount(1);

	const born = addDays(todayIn('UTC'), -60);
	const noa = await api('POST', '/v1/kids', {
		name: 'Noa',
		birth_date: born,
		sex: 'female',
		gestation_weeks: 30,
		gestation_days: 0,
		time_zone: 'UTC'
	});
	expect(noa.status).toBe(201);
	const r = await api('POST', `/v1/kids/${noa.body.id}/growth`, {
		measured_on: born,
		weight: kg(1400)
	});
	expect(r.status).toBe(201);
	await page.goto(growthUrl(noa.body.id));
	await expect(chart(page).getByText('Corrected age (months)', { exact: true })).toHaveCount(1);
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('(before expected term)');
	await expect(kidPoints(page)).toHaveCount(0);
	await expectAccessible(page);
});

test('CDC has no BMI table under 24 months: the points without curves, and it says so', async ({
	page
}) => {
	const api = await stubAs(ANA);
	await seedIvy(api);
	await api('PATCH', `/v1/kids/${IVY.id}`, { growth_source: 'cdc' });
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id, 'bmi'));
	await expect(page.getByText(`${CDC} has no table for this measure at this age`)).toBeVisible();
	await expect(curveLines(page)).toHaveCount(0);
	await expect(chart(page).getByText('50th', { exact: true })).toHaveCount(0);
	await expect(kidPoints(page)).toHaveCount(3);
	await expect(rows(page).first()).toContainText(
		/BMI [\d.]+: this source has no table for this age/
	);
	await expectAccessible(page);
});

test('WHO has no head circumference table after five years: early curves drawn, and it says so', async ({
	page
}) => {
	const api = await stubAs(ANA);
	const today = todayIn('UTC');
	const born = addDays(today, -7 * 365 - 2);
	const kid = await api('POST', '/v1/kids', {
		name: 'Oli',
		birth_date: born,
		sex: 'male',
		time_zone: 'UTC'
	});
	expect(kid.status).toBe(201);
	for (const [on, mm] of [
		[addDays(born, 3 * 365), 490],
		[today, 510]
	] as const) {
		const r = await api('POST', `/v1/kids/${kid.body.id}/growth`, {
			measured_on: on,
			head: cm(mm)
		});
		expect(r.status).toBe(201);
	}
	await signIn(page, ANA);
	await page.goto(growthUrl(kid.body.id, 'head'));
	await expect(page.getByText(`${WHO} has no table for this measure at this age`)).toBeVisible();
	await expect(curveLines(page)).toHaveCount(5);
	await expect(kidPoints(page)).toHaveCount(2);
	await expect(rows(page).first()).toContainText(
		/Head circumference 51 cm: this source has no table for this age/
	);
	await expect(rows(page).nth(1)).toContainText(/Head circumference 49 cm: z -?\d+\.\d{2}/);
	await expectAccessible(page);

	await page.goto(growthUrl(kid.body.id, 'weight'));
	await expect(page.getByText(/has no table for this measure/)).toHaveCount(0);
});

test('an imperial parent sees pounds and ounces and inches', async ({ page }) => {
	const api = await stubAs(ANA);
	await seedIvy(api);
	expect((await api('PATCH', '/v1/me', { units: { weight: 'lb', length: 'in' } })).status).toBe(
		200
	);
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(rows(page).first()).toContainText(/Weight 20 lb 15\.1 oz/);
	await expect(rows(page).first()).toContainText(/Length 29\.92 in/);
	await expect(chart(page).getByText('Weight (lb)', { exact: true })).toHaveCount(1);
	await page.goto(growthUrl(IVY.id, 'length'));
	await expect(chart(page).getByText('Length (in)', { exact: true })).toHaveCount(1);
});

test('the attribution block names the source and its licence; guardians get a settings link', async ({
	page
}) => {
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	const about = page.getByRole('region', { name: 'About the reference data' });
	await expect(about).toContainText('Stub attribution: World Health Organization');
	await expect(about).toContainText('Licence: CC BY-NC-SA 3.0 IGO');
	const settings = page.getByRole('link', { name: /Change the growth source/ });
	await expect
		.poll(() => settings.evaluate((a) => new URL((a as HTMLAnchorElement).href).pathname))
		.toBe(`/kids/${IVY.id}/settings`);
	await expect(rows(page)).toHaveCount(0);
	await expect(page.getByText('No measurements yet')).toBeVisible();
	await expectAccessible(page);

	// Ana is Leo's caregiver: the source is named, the settings link is not offered.
	await page.goto(growthUrl(LEO.id));
	await expect(page.getByTestId('growth-source')).toContainText(WHO);
	await expect(page.getByRole('link', { name: /Change the growth source/ })).toHaveCount(0);
});

test('the page stays with the growth module switched off', async ({ page }) => {
	const api = await stubAs(ANA);
	expect((await api('PUT', `/v1/kids/${IVY.id}/modules/growth`, { enabled: false })).status).toBe(
		204
	);
	await signIn(page, ANA);
	const response = await page.goto(growthUrl(IVY.id));
	expect(response?.status()).toBe(200);
	expect(response?.headers()['cache-control']).toBe('no-store');
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
});

test('an unknown measure falls back to weight; an unknown kid is the 404 page', async ({
	page
}) => {
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id, 'shoe'));
	await expect(measureLink(page, 'Weight')).toHaveAttribute('aria-current', 'page');
	await expectNotFoundPage(page, growthUrl('k-nobody'));
	await page.context().clearCookies();
	await signIn(page, DAN);
	await expectNotFoundPage(page, growthUrl(IVY.id));
});

test('a long unbroken note wraps on a phone', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name !== 'phone', 'the overflow is a phone-width check');
	await seedIvy(await stubAs(ANA), 'w'.repeat(200));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(rows(page)).toHaveCount(3);
	await page.getByText('Chart data', { exact: true }).click();
	await expect(page.getByRole('table', { name: 'Percentile values' })).toBeVisible();
	expect(await overflows(page)).toBe(false);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the chart, its data table and the measure links work as plain HTML', async ({ page }) => {
		await seedIvy(await stubAs(ANA));
		await signIn(page, ANA);
		await page.goto(growthUrl(IVY.id));
		await expect(curveLines(page)).toHaveCount(5);
		await expect(kidPoints(page)).toHaveCount(3);
		await page.getByText('Chart data', { exact: true }).click();
		const data = page.getByRole('table', { name: 'Percentile values' });
		await expect(data.getByRole('columnheader', { name: '97th' })).toBeVisible();
		await expect(
			page.getByRole('table', { name: 'Measurements plotted' }).getByRole('row')
		).toHaveCount(4);
		await measureLink(page, 'Length').click();
		await expect(page).toHaveURL(growthUrl(IVY.id, 'length'));
		await expect(measureLink(page, 'Length')).toHaveAttribute('aria-current', 'page');
	});
});

test('the chart’s labels are drawn at 12 px or larger on this screen', async ({ page }) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	const scale = await page.evaluate(() => {
		const svg = document.querySelector('figure svg') as SVGSVGElement;
		const text = svg.querySelector('text') as SVGTextElement;
		// Once mounted the chart draws in CSS pixels and has no viewBox to scale by.
		const box = svg.viewBox.baseVal?.width || svg.getBoundingClientRect().width;
		return (svg.getBoundingClientRect().width / box) * parseFloat(getComputedStyle(text).fontSize);
	});
	expect(scale).toBeGreaterThanOrEqual(12);
});

test('the units switch sets weight and length together for the account', async ({ page }) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	const units = page.getByRole('group', { name: 'Units' });
	await expect(units.getByRole('button', { name: 'kg · cm' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(rows(page).first()).toContainText('Weight 9.5 kg');
	await units.getByRole('button', { name: 'lb · in' }).click();
	await expect(units.getByRole('button', { name: 'lb · in' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(rows(page).first()).toContainText(
		/Weight 20 lb 15 oz|Weight 20\.9 lb|Weight \d+ lb/
	);
	await expectAccessible(page);
	await page.goto('/account');
	await expect(page.getByLabel('Weight')).toHaveValue('lb');
	await expect(page.getByLabel('Length')).toHaveValue('in');
});

test('choosing a row selects it: a card, a ring on the chart, and a way back', async ({ page }) => {
	const latest = await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
	await rows(page).nth(1).getByRole('link', { name: /\d{4}/ }).first().click();
	await expect(page).toHaveURL(/sel=/);
	const card = page.getByRole('region', { name: 'Selected' });
	await expect(card).toContainText(formatDayHeading(MID));
	await expect(card.getByRole('link', { name: 'Edit the selected measurement' })).toBeVisible();
	await expect(page.locator('circle[data-selected]')).toHaveCount(1);
	await expectAccessible(page);

	await card.getByRole('link', { name: 'Clear selection' }).click();
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
	// A row that is not there selects nothing.
	await page.goto(`${growthUrl(IVY.id, 'weight')}&sel=no-such-row`);
	await expect(rows(page)).toHaveCount(3);
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
	expect(latest.id).toBeTruthy();
});

test('the chart’s tooltip reads the nearest measurement and every percentile, and links to it', async ({
	page
}) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(kidPoints(page)).toHaveCount(3);
	// The tooltip layer covers the plot, so the pointer goes to the point's place rather than the circle.
	// Once mounted the chart redraws at its measured size; point at the settled circle.
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const tip = page.locator('figure').getByText('Show this measurement').locator('..');
	let at = { x: 0, y: 0 };
	await expect(async () => {
		const box = await kidPoints(page).last().boundingBox();
		if (!box) throw new Error('no point yet');
		at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		await page.mouse.move(at.x, at.y);
		await expect(tip).toBeVisible({ timeout: 1000 });
	}).toPass();
	// No transition but the sheet's and the chevron's (AGENTS rule 3): the tooltip appears in place.
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
	await expect(tip).toContainText(formatDayHeading(TODAY));
	await expect(tip).toContainText('Weight (kg): 9.5');
	for (const label of ['3rd', '15th', '50th', '85th', '97th'])
		await expect(tip).toContainText(`${label}:`);
	await page.mouse.click(at.x, at.y);
	await page.getByRole('link', { name: 'Show this measurement' }).click();
	await expect(page).toHaveURL(/sel=/);
	await expect(page.locator('circle[data-selected]')).toHaveCount(1);
});

test('the zoom controls narrow the age axis and reset it; the wheel scrolls the page instead', async ({
	page
}) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	const controls = ['Zoom in', 'Zoom out', 'Reset zoom'].map((name) =>
		page.getByRole('button', { name, exact: true })
	);
	for (const c of controls) {
		const box = await c.boundingBox();
		expect(box && box.width >= 44 && box.height >= 44).toBe(true);
	}
	const xTicks = () => chart(page).locator('text[text-anchor="middle"]').allTextContents();
	const before = await xTicks();
	await controls[0].click();
	await controls[0].click();
	await expect.poll(xTicks).not.toEqual(before);
	await controls[2].click();
	await expect.poll(xTicks).toEqual(before);
	await expectAccessible(page);

	const ticksBefore = await xTicks();
	const scrolled = await page.evaluate(() => window.scrollY);
	await chart(page).hover();
	await page.mouse.wheel(0, 300);
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled);
	expect(await xTicks()).toEqual(ticksBefore);
});

test('a chart with one measurement draws it and the controls still work', async ({ page }) => {
	const api = await stubAs(ANA);
	expect(
		(await api('POST', `/v1/kids/${IVY.id}/growth`, { measured_on: TODAY, weight: kg(9500) }))
			.status
	).toBe(201);
	await signIn(page, ANA);
	await page.goto(growthUrl(IVY.id));
	await expect(kidPoints(page)).toHaveCount(1);
	for (const name of ['Zoom in', 'Zoom out', 'Reset zoom']) {
		await page.getByRole('button', { name, exact: true }).click();
	}
	await expect(kidPoints(page)).toHaveCount(1);
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
});

test('switching the measure shows the new chart whole, whatever was zoomed before', async ({
	page
}) => {
	await seedIvy(await stubAs(ANA));
	await signIn(page, ANA);
	const xTicks = () => chart(page).locator('text[text-anchor="middle"]').allTextContents();
	await page.goto(growthUrl(IVY.id, 'length'));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const whole = await xTicks();
	await page.goto(growthUrl(IVY.id));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
	const before = await xTicks();
	await zoomIn.click();
	await zoomIn.click();
	await expect.poll(xTicks).not.toEqual(before);
	await measureLink(page, 'Length').click();
	await expect(page).toHaveURL(growthUrl(IVY.id, 'length'));
	await expect.poll(xTicks).toEqual(whole);
});
