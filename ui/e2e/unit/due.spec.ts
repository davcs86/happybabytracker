import { describe, expect, it } from './vitest';
import { dueLines, dueOrder } from '../../src/lib/due';
import type { HomeDue, HomeDueMedication, HomeDueVaccine, HomeDueVisit } from '../../src/lib/types';

const KID = 'k-1';
const med = (n: number, state: 'due' | 'overdue' = 'due', dueAt?: string): HomeDueMedication => ({
	kind: 'medication',
	medication: { id: `m-${n}`, name: `Med ${n}` },
	dueAt: dueAt ?? '2026-11-23T14:00:00Z',
	state
});
const vax = (n: number, status: 'due' | 'overdue' = 'due'): HomeDueVaccine => ({
	kind: 'vaccine',
	from: { n, unit: 'y' },
	status,
	count: 1,
	doses: [{ group: 'DTaP', series: n, status }]
});
const vaxLine = (n: number, status: 'due' | 'overdue' = 'due') => ({
	kind: 'vaccine',
	text: `DTaP, dose ${n}`,
	detail: 'Opens the Vaccines page',
	status,
	href: `/kids/${KID}/vaccines`
});
const visit = (n: number, startsAt = '2026-11-26T09:30:00Z'): HomeDueVisit => ({
	kind: 'visit',
	id: `v-${n}`,
	startsAt,
	visitKind: 'well_child'
});
const NOON = new Date('2026-11-23T12:00:00Z');
const lines = (due: HomeDue[], max = 3) => dueLines(due, max, KID, 'UTC', NOON);
const meds = (n: number) => Array.from({ length: n }, (_, i) => med(i + 1));
const vaxes = (n: number) => Array.from({ length: n }, (_, i) => vax(i + 1));
const visits = (n: number) => Array.from({ length: n }, (_, i) => visit(i + 1));

describe('dueLines', () => {
	it('is empty with nothing due', () => {
		expect(lines([])).toEqual([]);
	});

	it('reads a medication entry as its name and kid-local time, linked to the Medication page', () => {
		expect(lines([med(1)])).toEqual([
			{ kind: 'medication', text: 'Med 1 · 14:00', href: `/kids/${KID}/medication` }
		]);
	});

	it('adds overdue as text after the time, and nothing for due', () => {
		expect(lines([med(1, 'overdue')])[0].text).toBe('Med 1 · 14:00 · overdue');
		expect(lines([med(1, 'due')])[0].text).toBe('Med 1 · 14:00');
	});

	it('shows the time in the kid zone, with the date when it is not the kid-local today', () => {
		const at = '2026-11-23T23:30:00Z';
		expect(dueLines([med(1, 'due', at)], 3, KID, 'Europe/Madrid', NOON)[0].text).toBe(
			'Med 1 · Tonight 00:30'
		);
		expect(
			dueLines([med(1, 'due', at)], 3, KID, 'Europe/Madrid', Date.parse('2026-11-24T12:00:00Z'))[0]
				.text
		).toBe('Med 1 · 00:30');
	});

	it('names a visit of the small hours tomorrow, as only a medicine is due tonight', () => {
		const [line] = dueLines([visit(1, '2026-11-24T00:30:00Z')], 3, KID, 'UTC', NOON);
		expect(line.text).toBe('Well-child visit, tomorrow 00:30');
	});

	it('reads a vaccine dose as its name, where it leads and its status', () => {
		expect(lines([vax(2, 'overdue')])).toEqual([vaxLine(2, 'overdue')]);
	});

	it('has a line for each open dose, overdue before due, three at most, then one more line', () => {
		const visit4: HomeDueVaccine = {
			...vax(1),
			count: 5,
			doses: [
				{ group: 'DTaP', series: 2, status: 'due' },
				{ group: 'Rotavirus', series: 2, status: 'overdue' }
			]
		};
		const all = [visit4, vax(1, 'overdue'), vax(3), vax(4)];
		expect(lines(all).map((l) => l.text)).toEqual([
			'Rotavirus, dose 2',
			'DTaP, dose 1',
			'DTaP, dose 2',
			'2 more on the Vaccines page'
		]);
		expect(lines(all).at(-1)?.href).toBe(`/kids/${KID}/vaccines`);
	});

	it('names the visit when an API that predates the dose names answers', () => {
		const old: HomeDueVaccine = { ...vax(2, 'overdue'), count: 4, doses: [] };
		expect(lines([old])).toEqual([{ ...vaxLine(2, 'overdue'), text: '2-year vaccines' }]);
	});

	it('keeps the order it is given, whatever the entries are', () => {
		expect(lines([...meds(2), ...vaxes(3)]).map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'Med 2 · 14:00',
			'DTaP, dose 1',
			'2 more on the Vaccines page'
		]);
		expect(lines([vax(1), med(1)]).map((l) => l.text)).toEqual([
			'DTaP, dose 1',
			'Med 1 · 14:00'
		]);
	});

	it('has no more line for 0 and 2 medication entries with 0 or 3 vaccine groups when all fit', () => {
		expect(lines(meds(2))).toHaveLength(2);
		expect(lines([...meds(0), ...vaxes(3)])).toHaveLength(3);
	});

	it('says "1 more" for a single hidden entry of either kind', () => {
		expect(lines(meds(4)).at(-1)?.text).toBe('1 more on the Medication page');
		expect(lines(vaxes(4)).at(-1)?.text).toBe('1 more on the Vaccines page');
	});

	it('counts what is hidden per kind: 5 medication entries with no vaccine group', () => {
		expect(lines(meds(5)).map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'Med 2 · 14:00',
			'Med 3 · 14:00',
			'2 more on the Medication page'
		]);
		expect(lines(meds(5)).at(-1)?.href).toBe(`/kids/${KID}/medication`);
	});

	it('shows one more line per hidden kind, Medication then Vaccines, each linking its page', () => {
		const out = lines([...meds(5), ...vaxes(3)]);
		expect(out.map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'Med 2 · 14:00',
			'Med 3 · 14:00',
			'2 more on the Medication page',
			'3 more on the Vaccines page'
		]);
		expect(out.slice(-2).map((l) => l.href)).toEqual([
			`/kids/${KID}/medication`,
			`/kids/${KID}/vaccines`
		]);
	});

	it('cuts inside the vaccine groups when the medication entries all fit: only a Vaccines line', () => {
		expect(lines([...meds(2), ...vaxes(3)], 3).filter((l) => l.text.includes(' more '))).toEqual([
			{ kind: 'vaccine', text: '2 more on the Vaccines page', href: `/kids/${KID}/vaccines` }
		]);
	});

	it('applies no window of its own: an overdue entry from yesterday is listed', () => {
		expect(lines([med(1, 'overdue', '2026-11-22T23:50:00Z')])[0].text).toBe(
			'Med 1 · Yesterday 23:50 · overdue'
		);
	});

	it('follows the max it is given', () => {
		expect(lines(meds(3), 1).map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'2 more on the Medication page'
		]);
	});
	it('reads a visit as its kind, weekday, date and time on the kid clock, linked to the visit', () => {
		expect(lines([visit(1)])).toEqual([
			{
				kind: 'visit',
				text: 'Well-child visit, 26 Nov, 09:30',
				href: `/kids/${KID}/visits/v-1`
			}
		]);
		const late: HomeDueVisit = { ...visit(2, '2026-11-26T23:30:00Z'), visitKind: 'dental' };
		expect(dueLines([late], 3, KID, 'Europe/Madrid', NOON)[0].text).toBe(
			'Dental visit, 27 Nov, 00:30'
		);
		expect(dueLines([late], 3, KID, 'America/Los_Angeles', NOON)[0].text).toBe(
			'Dental visit, 26 Nov, 15:30'
		);
	});

	it('names a near day in the line', () => {
		expect(lines([visit(1, '2026-11-24T09:30:00Z')])[0].text).toBe(
			'Well-child visit, tomorrow 09:30'
		);
	});

	it('keeps visits where they are given', () => {
		expect(lines([med(1), vax(1), visit(1)]).map((l) => l.kind)).toEqual([
			'medication',
			'vaccine',
			'visit'
		]);
	});

	it('puts a visit of the next 24 hours before the vaccines, and medication first', () => {
		const now = new Date('2026-11-23T09:30:00Z');
		const soon = visit(1, '2026-11-24T09:30:00Z');
		const later = visit(2, '2026-11-24T09:31:00Z');
		const order = (due: HomeDue[]) => dueOrder(due, now);
		expect(order([med(1), vax(1), vax(2), soon, later])).toEqual([
			med(1),
			soon,
			vax(1),
			vax(2),
			later
		]);
		expect(order([vax(1), visit(1, '2026-11-23T09:00:00Z')])[0].kind).toBe('visit');
		expect(lines(order([med(1), vax(1), vax(2), vax(3), soon, later])).map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'Well-child visit, tomorrow 09:30',
			'DTaP, dose 1',
			'2 more on the Vaccines page',
			'1 more on the Visits page'
		]);
	});

	it('counts hidden visits as more on the Visits page, after the other kinds', () => {
		expect(lines(visits(4)).at(-1)).toEqual({
			kind: 'visit',
			text: '1 more on the Visits page',
			href: `/kids/${KID}/visits`
		});
		const out = lines([...meds(4), ...vaxes(2), ...visits(3)]);
		expect(out.map((l) => l.text).slice(3)).toEqual([
			'1 more on the Medication page',
			'2 more on the Vaccines page',
			'3 more on the Visits page'
		]);
		expect(out.slice(3).map((l) => l.href)).toEqual([
			`/kids/${KID}/medication`,
			`/kids/${KID}/vaccines`,
			`/kids/${KID}/visits`
		]);
	});

	it('has no Visits line when every visit fits', () => {
		expect(lines([med(1), ...visits(2)]).map((l) => l.text)).toEqual([
			'Med 1 · 14:00',
			'Well-child visit, 26 Nov, 09:30',
			'Well-child visit, 26 Nov, 09:30'
		]);
	});
});
