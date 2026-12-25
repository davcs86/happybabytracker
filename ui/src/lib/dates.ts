import { EARLIER_YEAR_CLOCK_DAYS } from './constants';
import { instantToLocalInput } from './time-zone';

// The dates of every screen (DESIGN 9). The kit's functions of these names know no "Tomorrow" and no "Tonight", refuse a
// zone they do not know, and stand in a package that Node, which runs the unit specs, cannot load.

// Our own names, so that a server and a browser with other language data write the same.
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WORDS = new Map([
	[-1, 'Yesterday'],
	[0, 'Today'],
	[1, 'Tomorrow']
]);

type Now = Date | number;

// An instant's date and clock in the zone; a calendar date (YYYY-MM-DD) is that day in every zone.
const wall = (at: string, zone: string) =>
	(at.includes('T') ? instantToLocalInput(at, zone) : at).split('T');
const dateOf = (now: Now, zone: string) => wall(new Date(now).toISOString(), zone)[0];
const daysFrom = (date: string, today: string) =>
	(Date.parse(date) - Date.parse(today)) / MS_PER_DAY;
const word = (date: string, today: string) => WORDS.get(daysFrom(date, today));

/** A day with its year: "22 Dec 2026". */
export function fullDate(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	return `${d} ${MONTHS[m - 1]} ${y}`;
}

const label = (date: string, today: string) =>
	date.slice(0, 4) === today.slice(0, 4) ? fullDate(date).slice(0, -5) : fullDate(date);

/** A day: "22 Dec", with its year where that is not this year. */
export const dayLabel = (at: string, now: Now, zone: string): string =>
	label(wall(at, zone)[0], dateOf(now, zone));

/** A day in words where it is near: "Today", "Yesterday", "Tomorrow", else its dayLabel. */
export function dayHeading(at: string, now: Now, zone: string): string {
	const [date, today] = [wall(at, zone)[0], dateOf(now, zone)];
	return word(date, today) ?? label(date, today);
}

/** An instant: "09:37" today, "Yesterday 09:37", "22 Dec, 09:37"; of an earlier year "31 Dec 2025, 09:37" at first,
    then "31 Dec 2025". */
export function when(instant: string, now: Now, zone: string): string {
	const [date, time] = wall(instant, zone);
	const today = dateOf(now, zone);
	if (date === today) return time;
	const near = word(date, today);
	if (near) return `${near} ${time}`;
	return date.slice(0, 4) < today.slice(0, 4) && daysFrom(date, today) < -EARLIER_YEAR_CLOCK_DAYS
		? label(date, today)
		: `${label(date, today)}, ${time}`;
}

/** The same inside a sentence: "yesterday 09:37". */
export const inSentence = (text: string): string =>
	text.replace(/^(Today|Tonight|Yesterday|Tomorrow)\b/, (w) => w.toLowerCase());

/** An instant on a page that knows no zone, inside a sentence: "tomorrow 09:37 UTC". */
export function whenUtc(instant: string, now: Now): string {
	const text = inSentence(when(instant, now, 'UTC'));
	return text.includes(':') ? `${text} UTC` : text;
}
