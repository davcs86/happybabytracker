import { BOTTLE_CONTENTS, NURSING_SIDES, SYMPTOM_LABEL, TRACKER_LABEL } from './constants';
import { volumeAmount } from './entry-edit';
import { formatDuration, formatVolume } from './format';
import { zonedLocalToInstant } from './time-zone';
import type { Nursing, Sleep, SymptomName, TimerKind, TrackerKind, VolumeUnit } from './types';

const MS_PER_SECOND = 1000;

/** What a tracker's new entry says once it is saved, read from its form: "Bottle logged · 120 ml". */
export const loggedMessage =
	(kind: TrackerKind, zone: string) =>
	(form: FormData): string => {
		const text = (name: string) => String(form.get(name) ?? '').trim();

		const volume = (sources: string[]) => {
			const unit = text('volume_unit') as VolumeUnit;
			const names = text('advanced') === '1' ? sources : ['volume'];
			const total = names.reduce((sum, name) => sum + (volumeAmount(unit, text(name)) ?? 0), 0);
			return total > 0 ? formatVolume({ ml: total, floz_hundredths: total }, unit) : '';
		};
		const took = () => {
			const [from, to] = ['started_at', 'ended_at'].map((n) => zonedLocalToInstant(text(n), zone));
			return from && to ? formatDuration((Date.parse(to) - Date.parse(from)) / MS_PER_SECOND) : '';
		};

		const what: Record<TrackerKind, () => string> = {
			bottles: () =>
				volume(
					BOTTLE_CONTENTS.filter((c) => form.getAll('contents').includes(c)).map(
						(c) => `sources_${c}`
					)
				),
			pumping: () => volume(NURSING_SIDES.map((s) => `sides_${s}`)),
			diapers: () => text('kind'),
			meals: () => text('what'),
			symptoms: () =>
				text('symptom') === 'other'
					? text('other_text')
					: (SYMPTOM_LABEL[text('symptom') as SymptomName]?.toLowerCase() ?? ''),
			sleep: took,
			tummy: took,
			nursing: () => {
				const minutes = NURSING_SIDES.reduce((sum, s) => sum + Number(text(`${s}_minutes`)), 0);
				return minutes > 0 ? `${minutes} min` : '';
			}
		};

		const label = TRACKER_LABEL[kind];
		const timed = kind === 'sleep' || kind === 'tummy' || kind === 'nursing';
		if (timed && text('ended_at') === '') return `${label} started`;
		return [`${label} logged`, what[kind]()].filter(Boolean).join(' · ');
	};

/** What the end of a timer says: "Slept 47 min", "Nursing logged · 12 min". */
export function endedMessage(kind: TimerKind, entry: Sleep | Nursing): string {
	const seconds =
		'leftSeconds' in entry
			? entry.leftSeconds + entry.rightSeconds
			: (Date.parse(entry.endedAt ?? entry.startedAt) - Date.parse(entry.startedAt)) /
				MS_PER_SECOND;
	const took = formatDuration(seconds);
	return kind === 'sleep' ? `Slept ${took}` : `${TRACKER_LABEL[kind]} logged · ${took}`;
}
