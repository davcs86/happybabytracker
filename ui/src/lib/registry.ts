// Mirrors api/internal/model/registry.go in display order; registry.test.ts pins both to its golden file.
// excludes names the timer a start is refused against while it runs (the API's other_timer_running).
export const MODULE_REGISTRY = [
	{
		id: 'bottles',
		label: 'Bottle',
		timeline: 'bottle',
		tracker: {
			kind: 'bottles',
			label: 'Bottle',
			title: { log: 'Log a bottle', edit: 'Edit bottle' },
			timer: false
		}
	},
	{
		id: 'nursing',
		label: 'Nursing',
		timeline: 'nursing',
		tracker: {
			kind: 'nursing',
			label: 'Nursing',
			title: { log: 'Log nursing', edit: 'Edit nursing' },
			timer: true
		}
	},
	{
		id: 'pumping',
		label: 'Pumping',
		timeline: 'pumping',
		tracker: {
			kind: 'pumping',
			label: 'Pumping',
			title: { log: 'Log pumping', edit: 'Edit pumping' },
			timer: false
		}
	},
	{
		id: 'diapers',
		label: 'Diaper',
		timeline: 'diaper',
		tracker: {
			kind: 'diapers',
			label: 'Diaper',
			title: { log: 'Log a diaper', edit: 'Edit diaper' },
			timer: false
		}
	},
	{
		id: 'sleep',
		label: 'Sleep',
		timeline: 'sleep',
		tracker: {
			kind: 'sleep',
			label: 'Sleep',
			title: { log: 'Log sleep', edit: 'Edit sleep' },
			timer: true,
			excludes: 'tummy'
		}
	},
	{
		id: 'tummy',
		label: 'Tummy time',
		timeline: 'tummy',
		tracker: {
			kind: 'tummy',
			label: 'Tummy time',
			title: { log: 'Log tummy time', edit: 'Edit tummy time' },
			timer: true,
			excludes: 'sleep'
		}
	},
	{
		id: 'feeding',
		label: 'Solids',
		timeline: 'meal',
		tracker: {
			kind: 'meals',
			label: 'Solids',
			title: { log: 'Log solids', edit: 'Edit solids' },
			timer: false
		}
	},
	{ id: 'milestones', label: 'Milestones' },
	{ id: 'growth', label: 'Growth' },
	{ id: 'vaccination', label: 'Vaccination' },
	{
		id: 'sickness',
		label: 'Sickness',
		timeline: 'symptom',
		tracker: {
			kind: 'symptoms',
			label: 'Symptom',
			title: { log: 'Log a symptom', edit: 'Edit symptom' },
			timer: false
		}
	},
	{ id: 'medication', label: 'Medication' },
	{ id: 'visits', label: 'Medical visits', timeline: 'visit', feedOnly: true }
] as const;

// The trackers' route kinds in the timeline's filter order (the API's TrackerOrder).
export const TRACKER_ORDER = [
	'bottles',
	'nursing',
	'pumping',
	'sleep',
	'tummy',
	'diapers',
	'meals',
	'symptoms'
] as const;
