import { describe, expect, it } from './vitest';
import {
	antigenName,
	groupTitle,
	openShots,
	recordTitle,
	schemaChosen,
	statusLabel,
	vaccineCards,
	vaccineDate,
	visitKey,
	windowLabel
} from '../../src/lib/vaccines';
import type { VaccineLine, VaccineSchemaInfo } from '../../src/lib/types';

describe('groupTitle', () => {
	it.each([
		[0, 'd', 'Birth vaccines'],
		[1, 'w', '1 week vaccines'],
		[8, 'w', '8 weeks vaccines'],
		[1, 'm', '1 month vaccines'],
		[4, 'm', '4 months vaccines'],
		[12, 'm', '1 year vaccines'],
		[18, 'm', '1 year 6 months vaccines'],
		[24, 'm', '2 years vaccines'],
		[40, 'm', '3 years 4 months vaccines'],
		[138, 'm', '11 years 6 months vaccines'],
		[1, 'y', '1 year vaccines'],
		[11, 'y', '11 years vaccines']
	] as const)('titles a visit from %i%s by its age', (n, unit, title) => {
		expect(groupTitle({ from: { n, unit } })).toBe(title);
	});

	it('names the visit to record, birth in lower case', () => {
		expect(recordTitle({ from: { n: 0, unit: 'd' } })).toBe('Record birth vaccines');
		expect(recordTitle({ from: { n: 12, unit: 'w' } })).toBe('Record 12 weeks vaccines');
	});
});

describe('status and due labels', () => {
	it('labels every status', () => {
		expect(
			(['given', 'due', 'upcoming', 'overdue', 'dismissed', 'available'] as const).map(statusLabel)
		).toEqual(['Given', 'Due', 'Upcoming', 'Overdue', 'Dismissed', 'Available']);
	});
});

describe('vaccineDate', () => {
	it('is the short date, whatever the zone', () => {
		expect(vaccineDate('2026-10-07')).toBe('Oct 7, 2026');
	});
});

describe('windowLabel', () => {
	const dates = { fromDate: '2025-03-10', untilDate: '2025-04-10' };
	it('says the usual window, by kind', () => {
		expect(windowLabel({ ...dates, kind: 'routine' })).toBe(
			'Usual window Mar 10, 2025 – Apr 10, 2025'
		);
		expect(windowLabel({ ...dates, kind: 'may_not_be_needed' })).toBe(
			'May not be needed, depending on the product. Usual window Mar 10, 2025 – Apr 10, 2025'
		);
		expect(windowLabel({ ...dates, kind: 'supplementary' })).toBe('Available from Mar 10, 2025');
		expect(windowLabel({ ...dates, kind: 'recurring' })).toBe('');
	});
});

describe('vaccineCards', () => {
	const line = (antigen: string, series: number, over: Partial<VaccineLine> = {}): VaccineLine => ({
		id: `${antigen}-${series}`,
		group: '6-in-1',
		antigen,
		series,
		kind: 'routine',
		status: 'due',
		fromDate: '2025-03-10',
		untilDate: '2025-04-10',
		givenOn: null,
		administration: null,
		dismissal: null,
		note: '',
		...over
	});
	const given = (administration: string): Partial<VaccineLine> => ({
		status: 'given',
		givenOn: '2025-03-12',
		administration
	});
	const shown = (lines: VaccineLine[]) =>
		vaccineCards(lines).map((c) => [c.title, c.status, c.lines.map((l) => l.antigen).join(' ')]);

	it('is one card for one injection, with its antigens', () => {
		expect(shown([line('diphtheria', 2), line('hib', 2), line('polio', 2)])).toEqual([
			['6-in-1 · dose 2', 'due', 'diphtheria hib polio']
		]);
	});

	it('is two cards when some antigens are given and some are open, each with its own', () => {
		expect(
			shown([line('diphtheria', 1, given('a1')), line('hib', 1), line('polio', 1, given('a1'))])
		).toEqual([
			['6-in-1 · dose 1', 'given', 'diphtheria polio'],
			['6-in-1 · dose 1', 'due', 'hib']
		]);
	});

	it('keeps apart two doses, two administrations, two reasons and two groups', () => {
		const dismissed = (reason: 'not_needed' | 'given_unknown'): Partial<VaccineLine> => ({
			status: 'dismissed',
			dismissal: { reason }
		});
		expect(shown([line('measles', 2), line('varicella', 1)])).toHaveLength(2);
		expect(shown([line('polio', 1, given('a1')), line('hib', 1, given('a2'))])).toHaveLength(2);
		expect(
			shown([line('polio', 1, dismissed('not_needed')), line('hib', 1, dismissed('given_unknown'))])
		).toHaveLength(2);
		expect(shown([line('polio', 1), line('rotavirus', 1, { group: 'Rotavirus' })])).toHaveLength(2);
	});
});

describe('openShots', () => {
	const catalogue = {
		antigens: [
			{ id: 'polio', name: 'Polio' },
			{ id: 'hib', name: 'Hib' },
			{ id: 'rotavirus', name: 'Rotavirus' },
			{ id: 'rsv', name: 'RSV' }
		],
		products: []
	};
	const line = (
		id: string,
		group: string,
		series: number,
		status: VaccineLine['status']
	): VaccineLine => ({
		id: `${id}-${series}`,
		group,
		antigen: id,
		series,
		kind: 'routine',
		status,
		fromDate: '',
		untilDate: '',
		givenOn: null,
		administration: null,
		dismissal: null,
		note: ''
	});
	const visit = (n: number, lines: VaccineLine[]) => ({
		from: { n, unit: 'm' as const },
		fromDate: `m${n}`,
		status: lines[0].status,
		lines
	});
	const groups = [
		visit(0, [line('rsv', 'RSV', 1, 'available')]),
		visit(2, [
			line('hib', '6-in-1', 1, 'overdue'),
			line('polio', '6-in-1', 1, 'overdue'),
			line('rotavirus', 'Rotavirus', 1, 'given')
		]),
		visit(4, [
			line('hib', '6-in-1', 2, 'due'),
			line('polio', '6-in-1', 2, 'due'),
			line('rotavirus', 'Rotavirus', 2, 'upcoming')
		])
	];
	const shown = (from?: string, on = groups) =>
		openShots(
			on,
			catalogue,
			on.find((g) => visitKey(g) === from)
		).map((s) => `${s.ticked ? 'x' : '-'} ${s.title} | ${s.detail} | ${s.antigens}`);

	it('lists the open shots a dose recorded now fills: not a later dose, not an upcoming one, none ticked', () => {
		expect(shown()).toEqual([
			'- RSV · dose 1 | Birth · RSV | rsv',
			'- 6-in-1 · dose 1 | 2 months · Polio, Hib | hib,polio'
		]);
	});

	it('from a visit, ticks that visit’s due and overdue shots, and lists what else its vaccines wait for', () => {
		expect(shown('2m')).toEqual(['x 6-in-1 · dose 1 | 2 months · Polio, Hib | hib,polio']);
		expect(shown('4m')).toEqual(['- 6-in-1 · dose 1 | 2 months · Polio, Hib | hib,polio']);
		// One whose window is over is offered, not ticked.
		expect(shown('0m')).toEqual(['- RSV · dose 1 | Birth · RSV | rsv']);
	});

	it('from the birth visit, offers a due RSV without ticking it', () => {
		const birth = visit(0, [line('hib', 'Hib', 1, 'due'), line('rsv', 'RSV', 1, 'due')]);
		expect(shown('0m', [birth])).toEqual([
			'x Hib · dose 1 | Birth · Hib | hib',
			'- RSV · dose 1 | Birth · RSV | rsv'
		]);
	});

	it('from a visit, does not tick a shot with a vaccine that waits for an earlier dose', () => {
		const partly = [
			visit(2, [
				line('hib', '6-in-1', 1, 'given'),
				line('polio', '6-in-1', 1, 'overdue'),
				line('rotavirus', 'Rotavirus', 1, 'given')
			]),
			visit(4, [
				line('hib', '6-in-1', 2, 'due'),
				line('polio', '6-in-1', 2, 'due'),
				line('rotavirus', 'Rotavirus', 2, 'due')
			])
		];
		expect(shown('4m', partly)).toEqual([
			'- 6-in-1 · dose 1 | 2 months · Polio | polio',
			'- 6-in-1 · dose 2 | 4 months · Polio, Hib | hib,polio',
			'x Rotavirus · dose 2 | 4 months · Rotavirus | rotavirus'
		]);
	});

	it('names the schedule lines of each shot, which its save is checked against', () => {
		expect(openShots(groups, catalogue).map((s) => s.lines)).toEqual(['rsv-1', 'hib-1,polio-1']);
	});

	it('from a visit that is given by now or not yet due, lists nothing', () => {
		const later = [
			visit(2, [line('hib', '6-in-1', 1, 'given')]),
			visit(4, [line('hib', '6-in-1', 2, 'due')]),
			visit(6, [line('polio', '6-in-1', 1, 'upcoming')])
		];
		expect(openShots(later, catalogue, later[0])).toEqual([]);
		expect(openShots(later, catalogue, later[2])).toEqual([]);
	});
});

describe('antigenName', () => {
	const catalogue = { antigens: [{ id: 'hib', name: 'Hib' }], products: [] };
	it('names a known antigen and falls back to the id for an unknown one', () => {
		expect(antigenName('hib', catalogue)).toBe('Hib');
		expect(antigenName('zzz', catalogue)).toBe('zzz');
	});
});

describe('schemaChosen', () => {
	const schema = (id: string): VaccineSchemaInfo => ({
		id,
		name: id,
		authority: 'a',
		edition: 'e',
		retrieved: '2026-11-22',
		originUrl: 'https://example.test',
		licence: 'l',
		attribution: 'a'
	});
	it('is true only for a schedule the API still ships', () => {
		const schemas = [schema('us'), schema('uk')];
		expect(schemaChosen('us', schemas)).toBe(true);
		expect(schemaChosen(null, schemas)).toBe(false);
		expect(schemaChosen('ch', schemas)).toBe(false);
		expect(schemaChosen('us', [])).toBe(false);
	});
});
