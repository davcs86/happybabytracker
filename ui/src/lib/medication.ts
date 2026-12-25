import { NIGHT_ENDS } from './constants';
import { inSentence, when } from './dates';
import { formatClock } from './time-zone';
import type { Medication, Schedule } from './types';

// The schedule as the API stores it; the app shows it and never suggests one.
export function scheduleLabel(schedule: Schedule, startAt: string, zone: string): string {
	switch (schedule.kind) {
		case 'none':
			return 'As needed';
		case 'times':
			return schedule.times.join(', ');
		case 'every': {
			const every = schedule.hours === 1 ? 'hour' : `${schedule.hours} hours`;
			return `Every ${every} from ${formatClock(startAt, zone)}`;
		}
	}
}

/** When a medicine is due, as `when` says it; in the night to come, which begins at NIGHT_ENDS, "Tonight 00:00". */
export function dueTime(dueAt: string, now: Date | number, zone: string): string {
	const at = when(dueAt, now, zone);
	const [day, clock] = at.split(' ');
	const night = formatClock(new Date(now).toISOString(), zone) >= NIGHT_ENDS;
	return night && day === 'Tomorrow' && clock < NIGHT_ENDS ? `Tonight ${clock}` : at;
}

/** "Last dose logged at 09:37", and "Last dose logged yesterday 09:37" where the day is named. */
export function lastDoseLabel(givenAt: string, now: Date | number, zone: string): string {
	const at = when(givenAt, now, zone);
	return `Last dose logged ${at === formatClock(givenAt, zone) ? 'at ' : ''}${inSentence(at)}`;
}

// end_on is the course's last day, inclusive.
export const courseEnded = (endOn: string | null, today: string): boolean =>
	endOn !== null && endOn < today;

/** Whether a course is listed as a current one: also one that is over with a dose that is still overdue. */
export const courseCurrent = (
	c: Pick<Medication, 'active' | 'endOn' | 'overdue'>,
	today: string
): boolean => c.overdue !== null || (c.active && !courseEnded(c.endOn, today));

export const doseCountLabel = (n: number): string => `${n} ${n === 1 ? 'dose' : 'doses'}`;
