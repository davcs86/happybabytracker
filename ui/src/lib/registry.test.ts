import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	AGE_BANDS,
	MODULE_LABEL,
	MODULES,
	QUICK_LOG_FIRST,
	TIMELINE_TYPE,
	TIMER_KINDS,
	TRACKER_KINDS,
	TRACKER_LABEL,
	TRACKER_ROUTE,
	TRACKER_TITLE
} from './constants';
import { PAGE_ROUTE } from './quick-log';
import { MODULE_REGISTRY, TRACKER_ORDER } from './registry';

type Golden = {
	modules: {
		id: string;
		route: string;
		timeline_type: string;
		feed_only: boolean;
		timer: boolean;
		excludes: string;
	}[];
	tracker_order: string[];
};

// Written by the API's TestRegistryGolden; a one-sided registry edit fails here or there.
const golden: Golden = JSON.parse(
	readFileSync(
		new URL('../../../api/internal/model/testdata/modules.json', import.meta.url),
		'utf8'
	)
);

describe('the module registry', () => {
	it('lists the API registry ids in its order', () => {
		expect(MODULE_REGISTRY.map((m) => m.id)).toEqual(golden.modules.map((m) => m.id));
	});

	it('matches the API registry field for field', () => {
		const rendered: Golden = {
			modules: MODULE_REGISTRY.map((m) => ({
				id: m.id,
				route: 'tracker' in m ? m.tracker.kind : '',
				timeline_type: 'timeline' in m ? m.timeline : '',
				feed_only: 'feedOnly' in m ? m.feedOnly : false,
				timer: 'tracker' in m ? m.tracker.timer : false,
				excludes: 'tracker' in m && 'excludes' in m.tracker ? m.tracker.excludes : ''
			})),
			tracker_order: [...TRACKER_ORDER]
		};
		expect(rendered).toEqual(golden);
	});

	it('quick-log orders name only registry modules, each once per band', () => {
		for (const band of AGE_BANDS) {
			const first = QUICK_LOG_FIRST[band];
			expect(first.filter((m) => !MODULES.includes(m))).toEqual([]);
			expect(new Set(first).size).toBe(first.length);
		}
	});

	it('gives every module exactly one entry point: a tracker route or a page route', () => {
		for (const m of MODULES) {
			expect([m, !!TRACKER_ROUTE[m] !== !!PAGE_ROUTE[m]]).toEqual([m, true]);
		}
	});

	it('derives the constants with their former values', () => {
		expect(MODULES).toEqual([
			'bottles',
			'nursing',
			'pumping',
			'diapers',
			'sleep',
			'tummy',
			'feeding',
			'milestones',
			'growth',
			'vaccination',
			'sickness',
			'medication',
			'visits'
		]);
		expect(TRACKER_KINDS).toEqual([
			'bottles',
			'nursing',
			'pumping',
			'sleep',
			'tummy',
			'diapers',
			'meals',
			'symptoms'
		]);
		expect([...TIMER_KINDS].sort()).toEqual(['nursing', 'sleep', 'tummy']);
		expect(TIMELINE_TYPE).toEqual({
			bottles: 'bottle',
			nursing: 'nursing',
			pumping: 'pumping',
			sleep: 'sleep',
			tummy: 'tummy',
			diapers: 'diaper',
			meals: 'meal',
			symptoms: 'symptom',
			visit: 'visit'
		});
		expect(TRACKER_ROUTE).toEqual({
			bottles: 'bottles',
			nursing: 'nursing',
			pumping: 'pumping',
			diapers: 'diapers',
			sleep: 'sleep',
			tummy: 'tummy',
			feeding: 'meals',
			sickness: 'symptoms'
		});
		expect(MODULE_LABEL).toEqual({
			bottles: 'Bottle',
			nursing: 'Nursing',
			pumping: 'Pumping',
			diapers: 'Diaper',
			sleep: 'Sleep',
			tummy: 'Tummy time',
			feeding: 'Feeding',
			milestones: 'Milestones',
			growth: 'Growth',
			vaccination: 'Vaccination',
			sickness: 'Sickness',
			medication: 'Medication',
			visits: 'Medical visits'
		});
		expect(TRACKER_LABEL).toEqual({
			bottles: 'Bottle',
			nursing: 'Nursing',
			pumping: 'Pumping',
			sleep: 'Sleep',
			tummy: 'Tummy time',
			diapers: 'Diaper',
			meals: 'Solids',
			symptoms: 'Symptom'
		});
		expect(TRACKER_TITLE).toEqual({
			bottles: { log: 'Log a bottle', edit: 'Edit bottle' },
			nursing: { log: 'Log nursing', edit: 'Edit nursing' },
			pumping: { log: 'Log pumping', edit: 'Edit pumping' },
			sleep: { log: 'Log sleep', edit: 'Edit sleep' },
			tummy: { log: 'Log tummy time', edit: 'Edit tummy time' },
			diapers: { log: 'Log a diaper', edit: 'Edit diaper' },
			meals: { log: 'Log a meal', edit: 'Edit meal' },
			symptoms: { log: 'Log a symptom', edit: 'Edit symptom' }
		});
	});
});
