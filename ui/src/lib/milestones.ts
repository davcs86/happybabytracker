import { dayLabel } from './dates';
import type { MilestoneChecklist, MilestoneDomain, Milestones } from './types';

// CDC's own age labels for its checklists, keyed by MILESTONE_AGES.
const CHECKLIST_TITLE: Record<number, string> = {
	2: 'By 2 months',
	4: 'By 4 months',
	6: 'By 6 months',
	9: 'By 9 months',
	12: 'By 1 year',
	15: 'By 15 months',
	18: 'By 18 months',
	24: 'By 2 years',
	30: 'By 30 months',
	36: 'By 3 years',
	48: 'By 4 years',
	60: 'By 5 years'
};

// CDC's domain headings, without the word "Milestones".
const DOMAIN_LABEL: Record<MilestoneDomain, string> = {
	social_emotional: 'Social/Emotional',
	language_communication: 'Language/Communication',
	cognitive: 'Cognitive (learning, thinking, problem-solving)',
	movement_physical: 'Movement/Physical Development'
};

/** The list the page opens: this age's, or the next one before the first list's age. */
export const openChecklist = (lists: MilestoneChecklist[]): MilestoneChecklist | null =>
	lists.find((c) => c.position === 'current') ?? lists.find((c) => c.position === 'next') ?? null;

export const checklistTitle = (ageMonths: number): string => CHECKLIST_TITLE[ageMonths];

export const domainLabel = (domain: MilestoneDomain): string => DOMAIN_LABEL[domain];

// The fixed "Reached on" of DESIGN 9 takes a date, never a word for a day.
export const reachedLabel = (date: string, now: Date | number, zone: string): string =>
	`Reached on ${dayLabel(date, now, zone)}`;
