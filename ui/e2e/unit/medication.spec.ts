import { describe, expect, it } from './vitest';
import {
	courseCurrent,
	courseEnded,
	doseCountLabel,
	dueTime,
	lastDoseLabel,
	scheduleLabel
} from '../../src/lib/medication';

describe('dueTime', () => {
	const MADRID = 'Europe/Madrid';
	const at = (dueAt: string, now = '2026-12-24T19:00:00+01:00') =>
		dueTime(dueAt, new Date(now), MADRID);

	it('is tonight before 05:00 of tomorrow on the kid clock, and tomorrow from then on', () => {
		expect(at('2026-12-25T00:00:00+01:00')).toBe('Tonight 00:00');
		expect(at('2026-12-25T04:59:00+01:00')).toBe('Tonight 04:59');
		expect(at('2026-12-25T05:00:00+01:00')).toBe('Tomorrow 05:00');
		expect(at('2026-12-25T13:00:00+01:00')).toBe('Tomorrow 13:00');
	});

	it('is tonight from 05:00 on only: before that tomorrow is the day after this night', () => {
		expect(at('2026-12-25T04:00:00+01:00', '2026-12-24T03:46:00+01:00')).toBe('Tomorrow 04:00');
		expect(at('2026-12-25T00:00:00+01:00', '2026-12-24T04:59:00+01:00')).toBe('Tomorrow 00:00');
		expect(at('2026-12-25T00:00:00+01:00', '2026-12-24T05:00:00+01:00')).toBe('Tonight 00:00');
		expect(at('2026-12-24T04:00:00+01:00', '2026-12-24T03:46:00+01:00')).toBe('04:00');
	});

	it('is the clock alone on the day itself, and has its date on another day', () => {
		expect(at('2026-12-24T23:59:00+01:00')).toBe('23:59');
		expect(at('2026-12-25T00:00:00+01:00', '2026-12-25T00:00:00+01:00')).toBe('00:00');
		expect(at('2026-12-26T00:00:00+01:00')).toBe('26 Dec, 00:00');
		expect(at('2026-12-24T00:30:00+01:00', '2026-12-25T00:10:00+01:00')).toBe('Yesterday 00:30');
	});

	it('is tonight across the turn of the year', () => {
		expect(at('2027-01-01T00:00:00+01:00', '2026-12-31T22:00:00+01:00')).toBe('Tonight 00:00');
	});
});

describe('scheduleLabel', () => {
	const START = '2026-11-20T08:00:00Z';

	it('says as needed for a course with no schedule, whatever the start', () => {
		expect(scheduleLabel({ kind: 'none' }, START, 'UTC')).toBe('As needed');
		expect(scheduleLabel({ kind: 'none' }, 'not an instant', 'UTC')).toBe('As needed');
	});

	it('lists the times as the API sent them, never reordered', () => {
		expect(scheduleLabel({ kind: 'times', times: ['08:00', '20:00'] }, START, 'UTC')).toBe(
			'08:00, 20:00'
		);
		expect(scheduleLabel({ kind: 'times', times: ['08:00'] }, START, 'UTC')).toBe('08:00');
		expect(scheduleLabel({ kind: 'times', times: ['20:00', '08:00'] }, START, 'UTC')).toBe(
			'20:00, 08:00'
		);
		const twelve = Array.from({ length: 12 }, (_, i) => `${String(i * 2).padStart(2, '0')}:30`);
		expect(scheduleLabel({ kind: 'times', times: twelve }, START, 'UTC')).toBe(twelve.join(', '));
		expect(scheduleLabel({ kind: 'times', times: ['08:00'] }, 'not an instant', 'UTC')).toBe(
			'08:00'
		);
	});

	it('names the grid and the clock time of its start in the kid zone', () => {
		expect(scheduleLabel({ kind: 'every', hours: 6 }, START, 'UTC')).toBe(
			'Every 6 hours from 08:00'
		);
		expect(scheduleLabel({ kind: 'every', hours: 1 }, START, 'UTC')).toBe('Every hour from 08:00');
		expect(scheduleLabel({ kind: 'every', hours: 168 }, START, 'UTC')).toBe(
			'Every 168 hours from 08:00'
		);
	});

	it('reads the start on the kid clock, winter and summer', () => {
		expect(scheduleLabel({ kind: 'every', hours: 8 }, START, 'Europe/Madrid')).toBe(
			'Every 8 hours from 09:00'
		);
		expect(
			scheduleLabel({ kind: 'every', hours: 8 }, '2026-07-01T08:00:00Z', 'Europe/Madrid')
		).toBe('Every 8 hours from 10:00');
		// 07:30Z on the spring-forward day is 03:30 EDT: the skipped 02:30 never shows.
		expect(
			scheduleLabel({ kind: 'every', hours: 4 }, '2026-03-08T07:30:00Z', 'America/New_York')
		).toBe('Every 4 hours from 03:30');
		expect(scheduleLabel({ kind: 'every', hours: 4 }, '2026-11-20T23:30:00Z', 'Asia/Kolkata')).toBe(
			'Every 4 hours from 05:00'
		);
	});

	it('reads a zone the runtime cannot format as UTC', () => {
		expect(scheduleLabel({ kind: 'every', hours: 6 }, START, 'Not/AZone')).toBe(
			'Every 6 hours from 08:00'
		);
		expect(scheduleLabel({ kind: 'every', hours: 6 }, START, '')).toBe('Every 6 hours from 08:00');
	});
});

describe('lastDoseLabel', () => {
	const now = new Date('2026-11-23T15:00:00Z');
	it('says at before a time alone, and names the day in the sentence otherwise', () => {
		expect(lastDoseLabel('2026-11-23T14:05:00Z', now, 'UTC')).toBe('Last dose logged at 14:05');
		expect(lastDoseLabel('2026-11-22T23:30:00Z', now, 'Europe/Madrid')).toBe(
			'Last dose logged at 00:30'
		);
		expect(lastDoseLabel('2026-11-22T14:05:00Z', now, 'UTC')).toBe(
			'Last dose logged yesterday 14:05'
		);
		expect(lastDoseLabel('2026-11-20T14:05:00Z', now, 'UTC')).toBe(
			'Last dose logged 20 Nov, 14:05'
		);
	});
});

describe('courseEnded', () => {
	it('is ended only once its last day is before today', () => {
		expect(courseEnded(null, '2026-11-23')).toBe(false);
		expect(courseEnded('2026-11-23', '2026-11-23')).toBe(false);
		expect(courseEnded('2026-11-24', '2026-11-23')).toBe(false);
		expect(courseEnded('2026-11-22', '2026-11-23')).toBe(true);
		expect(courseEnded('2025-12-31', '2026-01-01')).toBe(true);
	});
});

describe('courseCurrent', () => {
	const TODAY = '2026-11-23';
	const course = { active: true, endOn: null, overdue: null };

	it('is a course that is on and not over', () => {
		expect(courseCurrent(course, TODAY)).toBe(true);
		expect(courseCurrent({ ...course, endOn: TODAY }, TODAY)).toBe(true);
		expect(courseCurrent({ ...course, endOn: '2026-11-22' }, TODAY)).toBe(false);
		expect(courseCurrent({ ...course, active: false }, TODAY)).toBe(false);
	});

	it('is also one whose last dose is overdue just after its last day', () => {
		const missed = { ...course, endOn: '2026-11-22', overdue: { dueAt: '2026-11-22T23:58:00Z' } };
		expect(courseCurrent(missed, TODAY)).toBe(true);
	});
});

describe('doseCountLabel', () => {
	it('counts doses with the right number', () => {
		expect(doseCountLabel(12)).toBe('12 doses');
		expect(doseCountLabel(2)).toBe('2 doses');
		expect(doseCountLabel(1)).toBe('1 dose');
		expect(doseCountLabel(0)).toBe('0 doses');
	});
});
