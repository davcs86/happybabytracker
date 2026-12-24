import { VACCINE_STATUS_LABEL, VACCINE_UNIT_LABEL, VACCINES_NOT_TICKED } from './constants';
import type {
	VaccineAge,
	VaccineCatalogue,
	VaccineGroup,
	VaccineLine,
	VaccineSchemaInfo,
	VaccineStatus
} from './types';

// Dates come from the API as kid-local YYYY-MM-DD; nothing here does date arithmetic.

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const before = (n: number, one: string) => `${n}-${one}`;

// A schedule counts weeks or months in the first year; from there an age is in years and months.
function visitAge({ n, unit }: VaccineAge, part: typeof count): string {
	if (unit !== 'm' || n < 12) return part(n, VACCINE_UNIT_LABEL[unit].one);
	const months = n % 12;
	return [part((n - months) / 12, 'year'), months && part(months, 'month')]
		.filter(Boolean)
		.join(' ');
}

const visitName = (from: VaccineAge) => (from.n === 0 ? 'Birth' : visitAge(from, count));

// "2-month vaccines", "1-year 6-month vaccines"; groupTitle of the PDF (export/vaccines.go) says the same ages.
export const groupTitle = ({ from }: Pick<VaccineGroup, 'from'>) =>
	`${from.n === 0 ? 'Birth' : visitAge(from, before)} vaccines`;

export const recordTitle = (group: Pick<VaccineGroup, 'from'>) =>
	`Record ${group.from.n === 0 ? 'birth vaccines' : groupTitle(group)}`;

/** A visit in an address: its age, "2m", which no two visits of a schedule share. */
export const visitKey = ({ from }: Pick<VaccineGroup, 'from'>) => `${from.n}${from.unit}`;

export const statusLabel = (status: VaccineStatus) => VACCINE_STATUS_LABEL[status];

export const vaccineDate = (date: string) =>
	new Intl.DateTimeFormat('en-US', {
		timeZone: 'UTC',
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	}).format(new Date(`${date}T00:00:00Z`));

// untilDate is the first day the window is over; recurring lines have no window to show.
export function windowLabel(line: Pick<VaccineLine, 'kind' | 'fromDate' | 'untilDate'>): string {
	const usual = `Usual window ${vaccineDate(line.fromDate)} – ${vaccineDate(line.untilDate)}`;
	switch (line.kind) {
		case 'routine':
			return usual;
		case 'may_not_be_needed':
			return `May not be needed, depending on the product. ${usual}`;
		case 'supplementary':
			return `Available from ${vaccineDate(line.fromDate)}`;
		case 'recurring':
			return '';
	}
}

const OPEN: readonly VaccineStatus[] = ['due', 'overdue', 'upcoming', 'available'];
export const isOpen = (status: VaccineStatus) => OPEN.includes(status);

export type VaccineCard = { title: string; status: VaccineStatus; lines: VaccineLine[] };

/** One card for each group, dose and state of a visit, in the visit's order: one injection is one card. */
export function vaccineCards(lines: VaccineLine[]): VaccineCard[] {
	const cards = new Map<string, VaccineCard>();
	for (const l of lines) {
		const title = `${l.group} · dose ${l.series}`;
		const key = JSON.stringify([title, l.status, l.administration, l.dismissal?.reason]);
		const card = cards.get(key);
		if (card) card.lines.push(l);
		else cards.set(key, { title, status: l.status, lines: [l] });
	}
	return [...cards.values()];
}

/** How many cards that were open have been dismissed since. The API counts lines, one for each antigen. */
export function cardsDismissed(was: VaccineGroup[], now: VaccineGroup[]): number {
	const dismissed = new Set(
		now.flatMap((g) => g.lines.filter((l) => l.status === 'dismissed').map((l) => l.id))
	);
	return was
		.flatMap((g) => vaccineCards(g.lines))
		.filter((c) => isOpen(c.status) && c.lines.every((l) => dismissed.has(l.id))).length;
}

export const antigenName = (id: string, catalogue: VaccineCatalogue) =>
	catalogue.antigens.find((a) => a.id === id)?.name ?? id;

/** A card's antigens by name, in the catalogue's order. */
export function cardAntigens(card: VaccineCard, catalogue: VaccineCatalogue): string {
	const rank = (id: string) => catalogue.antigens.findIndex((a) => a.id === id);
	return card.lines
		.map((l) => l.antigen)
		.sort((a, b) => rank(a) - rank(b))
		.map((id) => antigenName(id, catalogue))
		.join(', ');
}

// antigens and lines, the schedule's, are joined by commas: a shot is one checkbox.
export type VaccineShot = {
	title: string;
	detail: string;
	antigens: string;
	lines: string;
	ticked: boolean;
};

// The shots a dose recorded now can fill: the API gives a dose to its antigen's first open line. From a visit, its own
// and those its antigens wait for; ticked are its due and overdue ones of which no antigen waits, but never RSV.
export function openShots(
	groups: VaccineGroup[],
	catalogue: VaccineCatalogue,
	visit?: VaccineGroup
): VaccineShot[] {
	const wanted = visit?.lines
		.filter((l) => isOpen(l.status) && l.status !== 'upcoming')
		.map((l) => l.antigen);
	const seen = new Set<string>();
	return groups.slice(0, visit ? groups.indexOf(visit) + 1 : undefined).flatMap((g) =>
		vaccineCards(g.lines).flatMap((card): VaccineShot[] => {
			const antigens = card.lines.map((l) => l.antigen);
			const waiting = antigens.filter((a) => seen.has(a));
			if (!isOpen(card.status) || waiting.length === antigens.length) return [];
			antigens.forEach((a) => seen.add(a));
			if (card.status === 'upcoming') return [];
			if (wanted && !antigens.some((a) => wanted.includes(a))) return [];
			return [
				{
					title: card.title,
					detail: `${visitName(g.from)} · ${cardAntigens(card, catalogue)}`,
					antigens: antigens.join(','),
					lines: card.lines.map((l) => l.id).join(','),
					ticked:
						g === visit &&
						card.status !== 'available' &&
						waiting.length === 0 &&
						!antigens.every((a) => VACCINES_NOT_TICKED.includes(a))
				}
			];
		})
	);
}

// A stored schedule the API no longer ships is no schedule: the API answers schema null for it.
export const schemaChosen = (kidSchemaId: string | null, schemas: VaccineSchemaInfo[]) =>
	kidSchemaId !== null && schemas.some((s) => s.id === kidSchemaId);
