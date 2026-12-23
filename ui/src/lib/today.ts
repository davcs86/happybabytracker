import { DIAPER_KINDS, SECONDS_PER_MINUTE, TUMMY_GOAL } from './constants';
import { formatDuration, formatVolume } from './format';
import type { DaySummary, Home, ModuleId, TimelineItem, TimelineType, VolumeUnit } from './types';

// lastAt is when the tracker's newest entry happened, for the four trackers the Today card says "Last:" for.
// A finished session counts from when it ended; anything else from its time column.
export const sinceAt = (item: TimelineItem): string =>
	'endedAt' in item.entry && typeof item.entry.endedAt === 'string' ? item.entry.endedAt : item.at;

// progress is 0-100 for a row that shows a bar (tummy time against its goal).
export type TodayRow = { label: string; value: string; lastAt?: string; progress?: number };

// Whole minutes against the goal; the bar stops at the goal while the text keeps counting.
export function tummyProgress(seconds: number, goalMinutes: number) {
	const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
	const value = Math.min(100, Math.floor((100 * seconds) / (goalMinutes * SECONDS_PER_MINUTE)));
	return { text: `${minutes} / ${goalMinutes} min`, value };
}

// What a tracker with no entry says, on every card.
export const NONE_YET = 'None yet';

const rows: {
	module: ModuleId;
	label: string;
	last?: TimelineType;
	value: (d: DaySummary, unit: VolumeUnit, goal: number) => string | null;
	// Shown with a bar on the Today card, even with nothing logged yet.
	progress?: (d: DaySummary, goal: number) => number;
}[] = [
	{
		module: 'bottles',
		label: 'Bottles',
		last: 'bottle',
		value: (d, unit) =>
			d.bottles.count === 0 ? null : `${d.bottles.count} · ${formatVolume(d.bottles, unit)}`
	},
	{
		module: 'nursing',
		label: 'Nursing',
		last: 'nursing',
		value: (d) =>
			d.nursing.count === 0 ? null : `${d.nursing.count} · ${formatDuration(d.nursing.seconds)}`
	},
	{
		module: 'diapers',
		label: 'Diapers',
		last: 'diaper',
		value: (d) => {
			if (d.diapers.total === 0) return null;
			const kinds = DIAPER_KINDS.filter((k) => d.diapers[k] > 0).map((k) => `${d.diapers[k]} ${k}`);
			return `${d.diapers.total} (${kinds.join(', ')})`;
		}
	},
	{
		module: 'sleep',
		label: 'Sleep',
		last: 'sleep',
		value: (d) => (d.sleep.seconds === 0 ? null : formatDuration(d.sleep.seconds))
	},
	{
		module: 'tummy',
		label: 'Tummy time',
		value: (d, _, goal) => (d.tummy.count === 0 ? null : tummyProgress(d.tummy.seconds, goal).text),
		progress: (d, goal) => tummyProgress(d.tummy.seconds, goal).value
	}
];

const valued = (day: DaySummary, enabled: ReadonlySet<ModuleId>, unit: VolumeUnit, goal: number) =>
	rows
		.filter((r) => enabled.has(r.module))
		.map((r) => ({
			label: r.label,
			value: r.value(day, unit, goal),
			last: r.last,
			progress: r.progress?.(day, goal)
		}));

// One row per enabled module that has a tracker summary; the volume is in the parent's unit.
export function todayRows(
	day: DaySummary,
	enabled: ReadonlySet<ModuleId>,
	unit: VolumeUnit,
	last: Home['last'] = {},
	goal: number = TUMMY_GOAL.default
): TodayRow[] {
	return valued(day, enabled, unit, goal).map((r) => {
		const item = r.last && last[r.last];
		const at = item && sinceAt(item);
		if (r.progress !== undefined) {
			return {
				label: r.label,
				value: tummyProgress(day.tummy.seconds, goal).text,
				progress: r.progress
			};
		}
		return { label: r.label, value: r.value ?? NONE_YET, ...(at ? { lastAt: at } : {}) };
	});
}

// The same rows for a past day, leaving out a tracker with nothing on that day.
export function dayRows(
	day: DaySummary,
	shown: ReadonlySet<ModuleId>,
	unit: VolumeUnit,
	goal: number = TUMMY_GOAL.default
): TodayRow[] {
	return valued(day, shown, unit, goal).flatMap((r) =>
		r.value === null ? [] : [{ label: r.label, value: r.value }]
	);
}
