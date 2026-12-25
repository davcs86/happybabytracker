import { VISIT_KIND_LABEL } from './constants';
import { inSentence, when } from './dates';
import { dueTime } from './medication';
import { medicationPath, vaccinesPath, visitPath, visitsPath } from './paths';
import type { HomeDue, HomeDueVaccine } from './types';
import { groupTitle } from './vaccines';

export type DueLine = {
	kind: HomeDue['kind'];
	text: string;
	href: string;
	// A vaccine's second line and badge.
	detail?: string;
	status?: 'due' | 'overdue';
};

const MORE_PAGE: Record<HomeDue['kind'], string> = {
	medication: 'Medication',
	vaccine: 'Vaccines',
	visit: 'Visits'
};
const MORE_ORDER = ['medication', 'vaccine', 'visit'] as const satisfies HomeDue['kind'][];

// A missed dose, in the words of Home and of its course's card.
export const overdueDose = (dose: string) => `${dose} · overdue`;

// Each open dose on its own, overdue before due; an API that predates the doses names only the visit.
function vaccineLines(visits: HomeDueVaccine[], href: string): DueLine[] {
	const doses = visits.flatMap((v) =>
		v.doses.length > 0
			? v.doses.map((d) => ({ text: `${d.group}, dose ${d.series}`, status: d.status }))
			: [{ text: groupTitle(v), status: v.status }]
	);
	return [
		...doses.filter((d) => d.status === 'overdue'),
		...doses.filter((d) => d.status === 'due')
	].map((d) => ({ kind: 'vaccine', detail: 'Opens the Vaccines page', href, ...d }));
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Medication, a visit of the next 24 hours, vaccines, then the other visits; the API's order within each.
export function dueOrder(due: HomeDue[], now: Date): HomeDue[] {
	const rank = (e: HomeDue) => {
		if (e.kind === 'medication') return 0;
		if (e.kind === 'vaccine') return 2;
		return Date.parse(e.startsAt) - now.getTime() <= MS_PER_DAY ? 1 : 3;
	};
	return [...due].sort((a, b) => rank(a) - rank(b));
}

// The first max lines in the order given, a vaccine visit as its doses, then one line per kind hidden; the API alone
// decides what is listed.
export function dueLines(
	due: HomeDue[],
	max: number,
	kidId: string,
	zone: string,
	now: Date | number
): DueLine[] {
	const pages: Record<HomeDue['kind'], string> = {
		medication: medicationPath(kidId),
		vaccine: vaccinesPath(kidId),
		visit: visitsPath(kidId)
	};
	const vaccines = due.filter((e) => e.kind === 'vaccine');
	const all = due.flatMap((entry): DueLine[] => {
		switch (entry.kind) {
			case 'vaccine':
				return entry === vaccines[0] ? vaccineLines(vaccines, pages.vaccine) : [];
			case 'visit':
				return [
					{
						kind: entry.kind,
						text: `${VISIT_KIND_LABEL[entry.visitKind]}, ${inSentence(when(entry.startsAt, now, zone))}`,
						href: visitPath(kidId, entry.id)
					}
				];
			case 'medication': {
				const dose = `${entry.medication.name} · ${dueTime(entry.dueAt, now, zone)}`;
				const text = entry.state === 'overdue' ? overdueDose(dose) : dose;
				return [{ kind: entry.kind, text, href: pages.medication }];
			}
		}
	});
	const lines = all.slice(0, max);
	const hidden = all.slice(max);
	for (const kind of MORE_ORDER) {
		const n = hidden.filter((e) => e.kind === kind).length;
		if (n > 0)
			lines.push({ kind, text: `${n} more on the ${MORE_PAGE[kind]} page`, href: pages[kind] });
	}
	return lines;
}
