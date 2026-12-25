import { describe, expect, it } from './vitest';
import { dayHeading, dayLabel, fullDate, inSentence, when, whenUtc } from '../../src/lib/dates';

const NOW = new Date('2026-12-24T08:00:00Z');
const MADRID = 'Europe/Madrid';
const LA = 'America/Los_Angeles';

describe('when', () => {
	it('is the clock alone today, on the clock of the zone', () => {
		expect(when('2026-12-24T08:37:00Z', NOW, MADRID)).toBe('09:37');
		expect(when('2026-12-23T23:30:00Z', NOW, MADRID)).toBe('00:30');
		expect(when('2026-12-24T08:00:00Z', NOW, LA)).toBe('00:00');
	});

	it('names yesterday and tomorrow before the clock', () => {
		expect(when('2026-12-23T18:10:00Z', NOW, MADRID)).toBe('Yesterday 19:10');
		expect(when('2026-12-24T07:59:00Z', NOW, LA)).toBe('Yesterday 23:59');
		expect(when('2026-12-25T08:00:00Z', NOW, MADRID)).toBe('Tomorrow 09:00');
	});

	it('has the date and the clock on other days of this year, and of a later year with it', () => {
		expect(when('2026-12-22T08:37:00Z', NOW, MADRID)).toBe('22 Dec, 09:37');
		expect(when('2026-01-02T08:37:00Z', NOW, MADRID)).toBe('2 Jan, 09:37');
		expect(when('2027-01-04T09:00:00Z', NOW, MADRID)).toBe('4 Jan 2027, 10:00');
	});

	it('is the date alone, with its year, before this year', () => {
		expect(when('2025-12-22T08:37:00Z', NOW, MADRID)).toBe('22 Dec 2025');
	});

	it('keeps the clock of an earlier year for 30 days of the zone’s calendar', () => {
		for (const time of ['00:00', '23:59']) {
			const now = new Date(`2027-01-20T${time}:00+01:00`);
			expect(when('2026-12-20T23:00:00Z', now, MADRID)).toBe('21 Dec 2026, 00:00');
			expect(when('2026-12-20T22:59:00Z', now, MADRID)).toBe('20 Dec 2026');
		}
	});

	it('writes 31 December with its clock on the first days of January', () => {
		const eve = '2026-12-31T08:37:00Z';
		expect(when(eve, new Date('2027-01-01T08:00:00Z'), MADRID)).toBe('Yesterday 09:37');
		expect(when(eve, new Date('2027-01-02T08:00:00Z'), MADRID)).toBe('31 Dec 2026, 09:37');
	});

	it('names yesterday and tomorrow across the turn of the year', () => {
		expect(when('2025-12-31T21:00:00Z', new Date('2026-01-01T09:00:00Z'), 'UTC')).toBe(
			'Yesterday 21:00'
		);
		expect(when('2027-01-01T09:00:00Z', Date.parse('2026-12-31T09:00:00Z'), 'UTC')).toBe(
			'Tomorrow 09:00'
		);
	});

	it('counts days by the calendar across a change of the clocks', () => {
		const now = new Date('2026-03-29T21:30:00Z');
		expect(when('2026-03-28T23:30:00Z', now, MADRID)).toBe('00:30');
		expect(when('2026-03-28T22:30:00Z', now, MADRID)).toBe('Yesterday 23:30');
		expect(when('2026-03-29T22:30:00Z', now, MADRID)).toBe('Tomorrow 00:30');
	});

	it('reads a zone the runtime does not know as UTC', () => {
		expect(when('2026-12-24T08:37:00Z', NOW, 'Not/AZone')).toBe('08:37');
	});
});

describe('dayHeading and dayLabel', () => {
	it('names the near days, and writes the others short', () => {
		expect(dayHeading('2026-12-24', NOW, MADRID)).toBe('Today');
		expect(dayHeading('2026-12-23', NOW, MADRID)).toBe('Yesterday');
		expect(dayHeading('2026-12-25', NOW, MADRID)).toBe('Tomorrow');
		expect(dayHeading('2026-12-22', NOW, MADRID)).toBe('22 Dec');
		expect(dayHeading('2025-12-22', NOW, MADRID)).toBe('22 Dec 2025');
	});

	it('takes an instant as its day in the zone', () => {
		expect(dayHeading('2026-12-24T07:59:00Z', NOW, LA)).toBe('Yesterday');
		expect(dayLabel('2026-12-24T07:59:00Z', NOW, LA)).toBe('23 Dec');
	});

	it('dayLabel has no words', () => {
		expect(dayLabel('2026-12-24', NOW, MADRID)).toBe('24 Dec');
		expect(dayLabel('2027-01-04', NOW, MADRID)).toBe('4 Jan 2027');
	});
});

it('fullDate always has the year', () => {
	expect(fullDate('2026-12-22')).toBe('22 Dec 2026');
	expect(fullDate('2026-01-09')).toBe('9 Jan 2026');
});

it('inSentence writes the words for days small, and leaves the rest', () => {
	expect(inSentence('Yesterday 19:10')).toBe('yesterday 19:10');
	expect(inSentence('Today')).toBe('today');
	expect(inSentence('22 Dec, 09:37')).toBe('22 Dec, 09:37');
});

it('whenUtc names the zone where it names a time', () => {
	expect(whenUtc('2026-12-24T09:05:59Z', NOW)).toBe('09:05 UTC');
	expect(whenUtc('2026-12-26T08:41:00Z', NOW)).toBe('26 Dec, 08:41 UTC');
	expect(whenUtc('2026-12-25T08:41:00Z', NOW)).toBe('tomorrow 08:41 UTC');
	expect(whenUtc('2025-11-21T09:05:00Z', NOW)).toBe('21 Nov 2025');
	expect(whenUtc('2026-12-31T08:41:00Z', new Date('2027-01-02T08:00:00Z'))).toBe(
		'31 Dec 2026, 08:41 UTC'
	);
});
