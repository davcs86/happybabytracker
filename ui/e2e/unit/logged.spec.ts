import { describe, expect, it } from './vitest';
import { endedMessage, loggedMessage } from '../../src/lib/logged';
import type { Nursing, Sleep, TrackerKind } from '../../src/lib/types';

const say = (kind: TrackerKind, fields: Record<string, string | string[]>, zone = 'UTC') => {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) {
		for (const v of Array.isArray(value) ? value : [value]) form.append(name, v);
	}
	return loggedMessage(kind, zone)(form);
};

describe('loggedMessage', () => {
	it('names a volume in the unit it was typed in', () => {
		expect(say('bottles', { volume: '120', volume_unit: 'ml' })).toBe('Bottle logged · 120 ml');
		expect(say('bottles', { volume: ' 4,5 ', volume_unit: 'floz' })).toBe(
			'Bottle logged · 4.5 fl oz'
		);
		expect(say('pumping', { volume: '90', volume_unit: 'ml', duration_minutes: '20' })).toBe(
			'Pumping logged · 90 ml'
		);
	});

	it('adds up the ticked sources and both sides', () => {
		expect(
			say('bottles', {
				advanced: '1',
				volume_unit: 'ml',
				contents: ['breast_milk', 'formula'],
				sources_breast_milk: '60',
				sources_formula: '40',
				// Typed, then unticked: not part of the bottle.
				sources_other: '15'
			})
		).toBe('Bottle logged · 100 ml');
		expect(
			say('pumping', { advanced: '1', volume_unit: 'floz', sides_left: '1.25', sides_right: '' })
		).toBe('Pumping logged · 1.25 fl oz');
	});

	it('names what the others logged', () => {
		expect(say('meals', { what: ' banana ' })).toBe('Solids logged · banana');
		expect(say('diapers', { kind: 'wet' })).toBe('Diaper logged · wet');
		expect(say('symptoms', { symptom: 'ear_pain' })).toBe('Symptom logged · ear pain');
		expect(say('symptoms', { symptom: 'other', other_text: ' Hiccups ' })).toBe(
			'Symptom logged · Hiccups'
		);
	});

	it('says a timer started, or how long a finished one took', () => {
		const start = '2026-12-01T12:10';
		expect(say('sleep', { started_at: start, ended_at: '' })).toBe('Sleep started');
		expect(say('tummy', { started_at: start, ended_at: '' })).toBe('Tummy time started');
		expect(say('nursing', { started_at: start, ended_at: '', side: 'left' })).toBe(
			'Nursing started'
		);
		expect(say('sleep', { started_at: start, ended_at: '2026-12-01T13:55' })).toBe(
			'Sleep logged · 1 h 45 min'
		);
		expect(say('tummy', { started_at: start, ended_at: '2026-12-01T12:15' })).toBe(
			'Tummy time logged · 5 min'
		);
		expect(
			say('nursing', {
				started_at: start,
				ended_at: '2026-12-01T12:40',
				left_minutes: '10',
				right_minutes: '5'
			})
		).toBe('Nursing logged · 15 min');
	});

	it('counts the hour that the clocks skip', () => {
		// 01:30 to 03:30 on the night Madrid goes to summer time is one hour.
		expect(
			say(
				'sleep',
				{ started_at: '2026-03-29T01:30', ended_at: '2026-03-29T03:30' },
				'Europe/Madrid'
			)
		).toBe('Sleep logged · 1 h');
	});

	it('says no figure it cannot read', () => {
		expect(say('bottles', { volume: '', volume_unit: 'ml' })).toBe('Bottle logged');
		expect(say('sleep', { started_at: '', ended_at: '2026-12-01T13:55' })).toBe('Sleep logged');
		expect(say('nursing', { started_at: '', ended_at: '2026-12-01T13:55' })).toBe('Nursing logged');
	});
});

describe('endedMessage', () => {
	const base = { id: 'e-1', startedAt: '2026-12-01T12:10:00Z', endedAt: '2026-12-01T12:57:00Z' };
	it('says how long the child slept, or how long the timer ran', () => {
		expect(endedMessage('sleep', base as Sleep)).toBe('Slept 47 min');
		expect(endedMessage('tummy', base as Sleep)).toBe('Tummy time logged · 47 min');
		expect(
			endedMessage('nursing', { ...base, leftSeconds: 300, rightSeconds: 420 } as Nursing)
		).toBe('Nursing logged · 12 min');
	});
});
