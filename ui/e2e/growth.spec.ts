import { expect, test, type Locator, type Page } from '@playwright/test';
import { dayHeading } from '../src/lib/dates';
import { todayIn } from '../src/lib/format';
import { expectAccessible } from './accessible';
import {
	asParent,
	expectNotFoundPage,
	newKid,
	overflows,
	parentSession,
	PHONE,
	postRedirect,
	setModules,
	share,
	type NewKid,
	type ParentSession
} from './hbt';

// The growth page: its list, chart, sources and controls (legacy growth.spec.ts) against the real API and its WHO and
// CDC tables. A score is checked by its shape, as the stub's fake ones were; the stub's attribution is the real one.

type Kid = Awaited<ReturnType<typeof newKid>>;

const WHO = 'WHO Child Growth Standards (2006) and Growth Reference (2007)';
const CDC = 'CDC 2000 Growth Charts';
const MS_PER_DAY = 86_400_000;
const addDays = (date: string, n: number) =>
	new Date(Date.parse(`${date}T00:00:00Z`) + n * MS_PER_DAY).toISOString().slice(0, 10);
const TODAY = todayIn('UTC');
const heading = (date: string) => dayHeading(date, new Date(), 'UTC');
// Ivy is 13 months old, as the stub's was.
const IVY_BIRTH = (() => {
	const d = new Date(`${TODAY}T00:00:00Z`);
	d.setUTCMonth(d.getUTCMonth() - 13);
	return d.toISOString().slice(0, 10);
})();
const MID = addDays(IVY_BIRTH, 150);

let ana: ParentSession;
let cleo: ParentSession;
let dan: ParentSession;
test.beforeAll(async ({ browser }) => {
	ana = await parentSession(browser, 'Ana');
	cleo = await parentSession(browser, 'Cleo');
	dan = await parentSession(browser, 'Dan');
});

const growthUrl = (kid: Kid, measure?: string) =>
	`/kids/${kid.id}/growth${measure ? `?measure=${measure}` : ''}`;
const chart = (page: Page) => page.locator('svg[role="img"]');
const curveLines = (page: Page) => chart(page).locator('[data-line]');
const kidPoints = (page: Page) => chart(page).locator('circle[data-point]');
const rows = (page: Page) => page.getByRole('list', { name: 'Measurements' }).getByRole('listitem');
const measureLink = (page: Page, name: string) =>
	page.getByRole('navigation', { name: 'Measures' }).getByRole('link', { name, exact: true });

type Measure = { on: string; kg?: string; cm?: string; headCm?: string; note?: string };
async function measure(page: Page, kid: Kid, m: Measure) {
	await postRedirect(page, `/kids/${kid.id}/growth/new?/save`, {
		measured_on: m.on,
		weight_unit: 'kg',
		weight_kg: m.kg ?? '',
		length_unit: 'cm',
		length: m.cm ?? '',
		head_unit: 'cm',
		head: m.headCm ?? '',
		note: m.note ?? ''
	});
}

// Ivy (term, Ana guards her): at birth, at 150 days with a head circumference, and today.
async function ivy(page: Page, { note = 'after the bath', extra = {} as NewKid } = {}) {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH, ...extra });
	await measure(page, kid, { on: IVY_BIRTH, kg: '3.3', cm: '50' });
	await measure(page, kid, { on: MID, kg: '6.5', cm: '64', headCm: '42' });
	await measure(page, kid, { on: TODAY, kg: '9.5', cm: '76', note });
	return kid;
}

test('three measurements are listed newest first with scores over the source’s lines', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page)).toHaveText([
		new RegExp(heading(TODAY)),
		new RegExp(heading(MID)),
		new RegExp(heading(IVY_BIRTH))
	]);
	await expect(rows(page).first()).toContainText(/Weight 9\.5 kg: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText(/Length 76 cm: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText(/BMI [\d.]+: z -?\d+\.\d{2}, percentile/);
	await expect(rows(page).first()).toContainText('after the bath');
	await expect(rows(page).first().getByRole('link', { name: /Edit/ })).toHaveAttribute(
		'href',
		new RegExp(`^/kids/${kid.id}/growth/[A-Za-z0-9-]+$`)
	);
	await expect(page.getByRole('link', { name: 'Add measurement' })).toHaveAttribute(
		'href',
		`/kids/${kid.id}/growth/new`
	);
	await expect(measureLink(page, 'Weight')).toHaveAttribute('aria-current', 'page');
	await expect(curveLines(page)).toHaveCount(5);
	await expect(kidPoints(page)).toHaveCount(3);
	await expect(chart(page)).toHaveAccessibleName(/Weight/);
	await expect(chart(page).getByText('Age, months', { exact: true })).toHaveCount(1);
	await expectAccessible(page);
});

test('the Growth tab is the current entry on a child’s growth page', async ({ page }) => {
	// The Growth tab's href is /growth, which sends on to /kids/<id>/growth: its match (kit v1.4.2's NavEntry.match,
	// src/lib/nav.ts) makes it current there, as legacy's nav did.
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await expect(
		page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: /^\s*Growth/ })
	).toHaveAttribute('aria-current', 'page', { timeout: 2000 });
});

test('each measure link is a full target on the narrowest phone', async ({ page }) => {
	const kid = await ivy(page);
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto(growthUrl(kid));
	for (const name of ['Weight', 'Length', 'Head', 'BMI']) {
		const box = (await measureLink(page, name).boundingBox())!;
		expect(box.width, name).toBeGreaterThanOrEqual(44);
		expect(box.height, name).toBeGreaterThanOrEqual(44);
	}
});

test('the measure links switch the chart and keep the list', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await measureLink(page, 'Length').click();
	await expect(page).toHaveURL(growthUrl(kid, 'length'));
	await expect(measureLink(page, 'Length')).toHaveAttribute('aria-current', 'page');
	await expect(measureLink(page, 'Weight')).not.toHaveAttribute('aria-current', 'page');
	await expect(chart(page)).toHaveAccessibleName(/Length/);
	await expect(chart(page)).toHaveAccessibleDescription(/Length \(cm\) on the vertical axis/);
	await expect(kidPoints(page)).toHaveCount(3);
	await expect(rows(page)).toHaveCount(3);

	await measureLink(page, 'Head').click();
	await expect(page).toHaveURL(growthUrl(kid, 'head'));
	await expect(kidPoints(page)).toHaveCount(1);
	await expect(rows(page)).toHaveCount(3);
	await expectAccessible(page);

	await measureLink(page, 'BMI').click();
	await expect(page).toHaveURL(growthUrl(kid, 'bmi'));
	await expect(chart(page)).toHaveAccessibleDescription(/BMI \(kg\/m²\) on the vertical axis/);
	await expect(kidPoints(page)).toHaveCount(3);
});

test('switching the kid’s source changes the shown source and its curves', async ({ page }) => {
	const who = await ivy(page);
	await page.goto(growthUrl(who));
	await expect(page.getByTestId('growth-source')).toContainText(WHO);
	await expect(curveLines(page)).toHaveCount(5);

	// The same child on CDC (the settings save is growth-forms.spec.ts's).
	const cdc = await ivy(page, { extra: { growthSource: 'cdc' } });
	await page.goto(growthUrl(cdc));
	await expect(page.getByTestId('growth-source')).toContainText(CDC);
	await expect(curveLines(page)).toHaveCount(9);
	await expect(chart(page).getByText('97th', { exact: true })).toHaveCount(1);
	await expect(chart(page).getByText('5th', { exact: true })).toHaveCount(1);
	await expectAccessible(page);
});

test('a preterm kid shows both ages and is plotted at corrected age', async ({ page }) => {
	// Leo, born at 34 weeks and past his second birthday: the axis is chronological, his earlier rows corrected.
	await asParent(page, ana);
	const leo = await newKid(page, {
		name: 'Leo',
		birthDate: '2024-08-20',
		sex: 'male',
		gestation: { weeks: 34, days: 0 }
	});
	await measure(page, leo, { on: '2024-08-20', kg: '2.5' });
	await measure(page, leo, { on: '2025-02-20', kg: '7.2' });
	await measure(page, leo, { on: TODAY, kg: '13.1' });
	await page.goto(growthUrl(leo));
	await expect(rows(page)).toHaveCount(3);
	await expect(rows(page).nth(1)).toContainText(/\(corrected [^)]+\)/);
	await expect(rows(page).nth(2)).toContainText('(before expected term)');
	await expect(rows(page).nth(2)).toContainText('Weight 2.5 kg: before expected term');
	await expect(kidPoints(page)).toHaveCount(2);
	await expect(
		chart(page).getByText('Age, months; corrected before the second birthday', { exact: true })
	).toHaveCount(1);

	const born = addDays(TODAY, -60);
	const noa = await newKid(page, {
		name: 'Noa',
		birthDate: born,
		gestation: { weeks: 30, days: 0 }
	});
	await measure(page, noa, { on: born, kg: '1.4' });
	await page.goto(growthUrl(noa));
	await expect(chart(page).getByText('Corrected age, months', { exact: true })).toHaveCount(1);
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('(before expected term)');
	await expect(kidPoints(page)).toHaveCount(0);
	await expectAccessible(page);
});

test('CDC has no BMI table under 24 months: the points without curves, and it says so', async ({
	page
}) => {
	const kid = await ivy(page, { extra: { growthSource: 'cdc' } });
	await page.goto(growthUrl(kid, 'bmi'));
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
	await asParent(page, ana);
	const born = addDays(TODAY, -7 * 365 - 2);
	const kid = await newKid(page, { name: 'Oli', birthDate: born, sex: 'male' });
	await measure(page, kid, { on: addDays(born, 3 * 365), headCm: '49' });
	await measure(page, kid, { on: TODAY, headCm: '51' });
	await page.goto(growthUrl(kid, 'head'));
	await expect(page.getByText(`${WHO} has no table for this measure at this age`)).toBeVisible();
	await expect(curveLines(page)).toHaveCount(5);
	await expect(kidPoints(page)).toHaveCount(2);
	await expect(rows(page).first()).toContainText(
		/Head circumference 51 cm: this source has no table for this age/
	);
	await expect(rows(page).nth(1)).toContainText(/Head circumference 49 cm: z -?\d+\.\d{2}/);
	await expectAccessible(page);

	await page.goto(growthUrl(kid, 'weight'));
	await expect(page.getByText(/has no table for this measure/)).toHaveCount(0);
});

test('an imperial parent sees pounds and ounces and inches', async ({ page, browser }) => {
	// A parent of their own: the units are the account's.
	await asParent(page, await parentSession(browser, 'Imp'));
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await measure(page, kid, { on: TODAY, kg: '9.5', cm: '76' });
	await postRedirect(page, '/account/profile?/profile', {
		display_name: 'Imp',
		weight: 'lb',
		length: 'in',
		volume: 'ml',
		temp: 'c'
	});
	await page.goto(growthUrl(kid));
	await expect(rows(page).first()).toContainText(/Weight 20 lb 15\.1 oz/);
	await expect(rows(page).first()).toContainText(/Length 29\.92 in/);
	await expect(chart(page)).toHaveAccessibleDescription(/Weight \(lb\) on the vertical axis/);
	await page.goto(growthUrl(kid, 'length'));
	await expect(chart(page)).toHaveAccessibleDescription(/Length \(in\) on the vertical axis/);
});

test('the attribution block names the source and its licence; guardians get a settings link', async ({
	page
}) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await page.goto(growthUrl(kid));
	const about = page.getByRole('region', { name: 'About the reference data' });
	await expect(about).toContainText('World Health Organization');
	await expect(about).toContainText('Licence: CC BY-NC-SA 3.0 IGO');
	const settings = page.getByRole('link', { name: /Change the growth source/ });
	await expect
		.poll(() => settings.evaluate((a) => new URL((a as HTMLAnchorElement).href).pathname))
		.toBe(`/kids/${kid.id}/settings`);
	await expect(rows(page)).toHaveCount(0);
	await expect(page.getByText('No measurements yet')).toBeVisible();
	await expectAccessible(page);

	// Ana is Leo's caregiver: the source is named, the settings link is not offered.
	await asParent(page, cleo);
	const leo = await newKid(page, { name: 'Leo', birthDate: '2024-08-20' });
	await share(page, leo.id, ana.username, 'Caregiver');
	await asParent(page, ana);
	await page.goto(growthUrl(leo));
	await expect(page.getByTestId('growth-source')).toContainText(WHO);
	await expect(page.getByRole('link', { name: /Change the growth source/ })).toHaveCount(0);
});

test('the page stays with the growth module switched off', async ({ page }) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await setModules(page, kid.id, { Growth: false });
	const response = await page.goto(growthUrl(kid));
	expect(response?.status()).toBe(200);
	expect(response?.headers()['cache-control']).toBe('no-store');
	await expect(page.getByRole('heading', { name: 'Growth', level: 1 })).toBeVisible();
});

test('an unknown measure falls back to weight; an unknown kid is the 404 page', async ({
	page
}) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await page.goto(growthUrl(kid, 'shoe'));
	await expect(measureLink(page, 'Weight')).toHaveAttribute('aria-current', 'page');
	await expectNotFoundPage(page, growthUrl({ ...kid, id: 'k-nobody' }));
	await asParent(page, dan);
	await expectNotFoundPage(page, growthUrl(kid));
});

test.describe('at phone width', () => {
	test.use({ viewport: PHONE });

	test('a long unbroken note wraps on a phone', async ({ page }) => {
		const kid = await ivy(page, { note: 'w'.repeat(200) });
		await page.goto(growthUrl(kid));
		await expect(rows(page)).toHaveCount(3);
		await page.getByText('Chart data', { exact: true }).click();
		await expect(page.getByRole('table', { name: 'Percentile values' })).toBeVisible();
		expect(await overflows(page)).toBe(false);
	});
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the chart, its data table and the measure links work as plain HTML', async ({ page }) => {
		const kid = await ivy(page);
		await page.goto(growthUrl(kid));
		await expect(curveLines(page)).toHaveCount(5);
		await expect(kidPoints(page)).toHaveCount(3);
		await page.getByText('Chart data', { exact: true }).click();
		const data = page.getByRole('table', { name: 'Percentile values' });
		await expect(data.getByRole('columnheader', { name: '97th' })).toBeVisible();
		await expect(
			page.getByRole('table', { name: 'Measurements plotted' }).getByRole('row')
		).toHaveCount(4);
		await measureLink(page, 'Length').click();
		await expect(page).toHaveURL(growthUrl(kid, 'length'));
		await expect(measureLink(page, 'Length')).toHaveAttribute('aria-current', 'page');
	});
});

test('the chart’s labels are drawn at 12 px or larger on this screen', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const scale = await page.evaluate(() => {
		const svg = document.querySelector('figure svg[role="img"]') as SVGSVGElement;
		const text = svg.querySelector('text') as SVGTextElement;
		// Once mounted the chart draws in CSS pixels and has no viewBox to scale by.
		const box = svg.viewBox.baseVal?.width || svg.getBoundingClientRect().width;
		return (svg.getBoundingClientRect().width / box) * parseFloat(getComputedStyle(text).fontSize);
	});
	expect(scale).toBeGreaterThanOrEqual(12);
});

test('the units switch sets weight and length together for the account', async ({
	page,
	browser
}) => {
	// A parent of their own: the units are the account's.
	await asParent(page, await parentSession(browser, 'Imp'));
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await measure(page, kid, { on: TODAY, kg: '9.5', cm: '76' });
	await page.goto(growthUrl(kid));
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
	// The account's Details section (B9b: /account/profile) shows them.
	await page.goto('/account/profile');
	await expect(page.getByLabel('Weight')).toHaveValue('lb');
	await expect(page.getByLabel('Length')).toHaveValue('in');
});

test('choosing a row selects it: a card, a ring on the chart, and a way back', async ({ page }) => {
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
	await rows(page)
		.nth(1)
		.getByRole('link', { name: new RegExp(`^${heading(MID)}`) })
		.click();
	await expect(page).toHaveURL(/sel=/);
	const card = page.getByRole('region', { name: 'Selected' });
	await expect(card).toContainText(heading(MID));
	await expect(card.getByRole('link', { name: 'Edit the selected measurement' })).toBeVisible();
	await expect(page.locator('circle[data-selected]')).toHaveCount(1);
	await expectAccessible(page);

	await card.getByRole('link', { name: 'Clear selection' }).click();
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
	// A row that is not there selects nothing.
	await page.goto(`${growthUrl(kid, 'weight')}&sel=no-such-row`);
	await expect(rows(page)).toHaveCount(3);
	await expect(page.getByRole('region', { name: 'Selected' })).toHaveCount(0);
});

test('the chart’s tooltip reads the nearest measurement and every percentile, and links to it', async ({
	page
}) => {
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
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
	await expect(tip).toContainText(heading(TODAY));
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
	const kid = await ivy(page);
	await page.goto(growthUrl(kid));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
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

test('a young baby’s chart opens on six months; zooming out reaches two years and Reset comes back', async ({
	page
}) => {
	await asParent(page, ana);
	const born = addDays(TODAY, -92);
	const kid = await newKid(page, { name: 'Mila', birthDate: born });
	await measure(page, kid, { on: born, kg: '3.3' });
	await measure(page, kid, { on: TODAY, kg: '6.1' });
	await page.goto(growthUrl(kid));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	// The title of the axis is drawn: an HTML element in the chart would have no box.
	const title = chart(page).getByText('Age, months', { exact: true });
	await expect.poll(async () => (await title.boundingBox())?.width ?? 0).toBeGreaterThan(40);
	expect((await title.boundingBox())!.height).toBeGreaterThan(8);
	const xTicks = () => chart(page).locator('g > text[text-anchor="middle"]').allTextContents();
	const SIX = ['0', '1', '2', '3', '4', '5', '6', 'Age, months'];
	await expect.poll(xTicks).toEqual(SIX);
	const [first, last] = [
		await kidPoints(page).first().boundingBox(),
		await kidPoints(page).last().boundingBox()
	];
	const width = (await chart(page).boundingBox())?.width ?? 0;
	expect((last?.x ?? 0) - (first?.x ?? 0)).toBeGreaterThan(width / 4);

	const out = page.getByRole('button', { name: 'Zoom out', exact: true });
	for (let i = 0; i < 8; i++) await out.click();
	await expect.poll(xTicks).toEqual(['0', '5', '10', '15', '20', 'Age, months']);
	await page.getByRole('button', { name: 'Reset zoom', exact: true }).click();
	await expect.poll(xTicks).toEqual(SIX);
});

test('the vertical axis has its title, and the key shows the child as the chart draws it', async ({
	page
}) => {
	const kid = await ivy(page);
	const styleOf = (at: Locator) =>
		at.evaluate((el) => [getComputedStyle(el).stroke, getComputedStyle(el).fill]);
	for (const [measure, name] of [
		['head', 'Head circumference (cm)'],
		['weight', 'Weight (kg)']
	]) {
		await page.goto(growthUrl(kid, measure));
		await expect(chart(page)).not.toHaveAttribute('viewBox');
		const title = page.locator('figure').getByText(name, { exact: true });
		const tickText = chart(page).locator('g > text[text-anchor="end"]').last();
		for (const text of ['200%', '100%']) {
			await page.evaluate((size) => (document.documentElement.style.fontSize = size), text);
			// The chart measures itself again after the page did.
			await expect(async () => {
				const [box, svg, tick] = await Promise.all(
					[title, chart(page), tickText].map(async (at) => (await at.boundingBox())!)
				);
				// A drawing cuts off what stands above it.
				const top = await title.evaluate(
					(el) => (el.closest('svg') ?? el).getBoundingClientRect().top
				);
				expect(box.width).toBeGreaterThan(40);
				expect(box.x).toBeGreaterThanOrEqual(svg.x);
				expect(box.y).toBeGreaterThanOrEqual(top);
				expect(box.y + box.height).toBeLessThanOrEqual(tick.y + 1);
			}).toPass({ timeout: 5_000 });
		}
	}
	const key = page.locator('svg[data-key="kid"]');
	const line = chart(page).locator('path.stroke-primary');
	expect((await styleOf(key.locator('line')))[0]).toBe((await styleOf(line))[0]);
	expect((await styleOf(key.locator('circle')))[1]).toBe(
		(await styleOf(kidPoints(page).first()))[1]
	);
	expect((await styleOf(chart(page).locator('[data-line="50"]')))[0]).not.toBe(
		(await styleOf(key.locator('line')))[0]
	);
	await expectAccessible(page);
});

test('a chart with one measurement draws it and the controls still work', async ({ page }) => {
	await asParent(page, ana);
	const kid = await newKid(page, { name: 'Ivy', birthDate: IVY_BIRTH });
	await measure(page, kid, { on: TODAY, kg: '9.5' });
	await page.goto(growthUrl(kid));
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
	const kid = await ivy(page);
	const xTicks = () => chart(page).locator('text[text-anchor="middle"]').allTextContents();
	await page.goto(growthUrl(kid, 'length'));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const whole = await xTicks();
	await page.goto(growthUrl(kid));
	await expect(chart(page)).not.toHaveAttribute('viewBox');
	const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
	const before = await xTicks();
	await zoomIn.click();
	await zoomIn.click();
	await expect.poll(xTicks).not.toEqual(before);
	await measureLink(page, 'Length').click();
	await expect(page).toHaveURL(growthUrl(kid, 'length'));
	await expect.poll(xTicks).toEqual(whole);
});
