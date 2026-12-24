import { afterEach, beforeEach, describe, expect, it, vi } from '../vitest';
import {
	MILESTONE_FIELD_MESSAGES,
	MILESTONE_REACHED_MESSAGE,
	MILESTONE_LIMIT_MESSAGE,
	milestoneApiFailure,
	milestoneCreateValues,
	milestoneEditValues,
	milestoneFieldFailure,
	milestoneReachedPath,
	readMilestoneForm,
	readOpenItem
} from '../../../src/lib/server/milestone-form';

const CREATE = { kind: 'create' } as const;
const EDIT_ITEM = { kind: 'edit', custom: false } as const;
const EDIT_CUSTOM = { kind: 'edit', custom: true } as const;
const UTC = 'UTC';
// 2026-11-24 12:00 UTC is already 25 November in Auckland.
const NOW = Date.UTC(2026, 10, 24, 12);
const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [k, v] of Object.entries(fields)) data.append(k, v);
	return data;
};
const create = (fields: Record<string, string>, zone = UTC) =>
	readMilestoneForm(form(fields), CREATE, zone);

const STORED = {
	reached_on: '2026-11-01',
	reached_on_original: '2026-11-01',
	note: 'first time',
	note_original: 'first time'
};
const CUSTOM = { ...STORED, text: 'Waves bye', text_original: 'Waves bye' };

beforeEach(() => {
	vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
});
afterEach(() => {
	vi.useRealTimers();
});

describe('readMilestoneForm create', () => {
	it('marks an item reached today in the kid zone when no date is given', () => {
		expect(create({ item: '9m-se-stub-1' })).toEqual({
			values: { item: '9m-se-stub-1', reached_on: '', note: '' },
			input: { item: '9m-se-stub-1', reached_on: '2026-11-24' },
			field: null,
			message: null,
			fields: {}
		});
		expect(create({ item: '9m-se-stub-1', reached_on: '  ' }, 'Pacific/Auckland').input).toEqual({
			item: '9m-se-stub-1',
			reached_on: '2026-11-25'
		});
	});

	it('sends a chosen date, a trimmed note and a trimmed custom text', () => {
		expect(
			create({ text: '  Says “mama”  ', reached_on: ' 2026-03-04 ', note: ' at the park ' }).input
		).toEqual({ text: 'Says “mama”', reached_on: '2026-03-04', note: 'at the park' });
	});

	it('accepts a custom text of exactly the maximum, counted in characters', () => {
		const text = '😀'.repeat(200);
		expect(create({ text }).input).toMatchObject({ text });
	});

	it.each([
		['blank', '   '],
		['empty', ''],
		['over the maximum', 'a'.repeat(201)],
		['over the maximum in characters', 'é'.repeat(201)]
	])('refuses a %s text with field text', (_name, text) => {
		expect(create({ text })).toMatchObject({
			input: null,
			field: 'text',
			fields: { text: MILESTONE_FIELD_MESSAGES.text }
		});
	});

	it('refuses a form with neither or both of item and text, as the API does', () => {
		expect(create({ reached_on: '2026-11-01' }).field).toBe('item');
		expect(create({ item: '9m-se-stub-1', text: 'x' }).field).toBe('item');
	});

	it.each(['', '9m-xx-stub', '../x', '9m-se-STUB', '123m-se-a', '9m-se-a b', '9m-se-a?x=1'])(
		'refuses a hostile item %j',
		(item) => {
			expect(create({ item })).toMatchObject({ input: null, field: 'item' });
		}
	);

	it('refuses a date after the kid-local today', () => {
		expect(create({ item: '9m-se-stub-1', reached_on: '2026-11-25' })).toMatchObject({
			input: null,
			field: 'reached_on',
			fields: { reached_on: MILESTONE_FIELD_MESSAGES.reached_on }
		});
		expect(
			create({ item: '9m-se-stub-1', reached_on: '2026-11-25' }, 'Pacific/Auckland').input
		).toMatchObject({ reached_on: '2026-11-25' });
	});

	it.each([
		'2026-02-30',
		'2026-13-01',
		'2026-1-04',
		'04/03/2026',
		'2026-03-04T00:00',
		'+02026-03-04',
		'2026-03-04 x',
		'٢٠٢٦-٠٣-٠٤',
		'yesterday'
	])('refuses hostile date text %j', (reached_on) => {
		expect(create({ item: '9m-se-stub-1', reached_on })).toMatchObject({
			input: null,
			field: 'reached_on'
		});
	});

	it('refuses a note over the maximum', () => {
		expect(create({ item: '9m-se-stub-1', note: 'n'.repeat(501) }).field).toBe('note');
	});

	it('checks the fields in the API order: item or text, reached_on, note', () => {
		expect(create({ text: ' ', reached_on: 'x', note: 'n'.repeat(501) }).field).toBe('text');
		expect(create({ text: 'ok', reached_on: 'x', note: 'n'.repeat(501) }).field).toBe('reached_on');
	});

	it('names every refused field at once', () => {
		expect(create({ text: ' ', reached_on: 'x', note: 'n'.repeat(501) }).fields).toEqual({
			text: MILESTONE_FIELD_MESSAGES.text,
			reached_on: MILESTONE_FIELD_MESSAGES.reached_on,
			note: MILESTONE_FIELD_MESSAGES.note
		});
	});

	it('never puts a typed value in a message', () => {
		const typed = 'Secret 2099-01-01 <script>';
		const cases: Record<string, string>[] = [
			{ text: typed.repeat(20) },
			{ item: typed },
			{ item: '9m-se-stub-1', reached_on: typed },
			{ item: '9m-se-stub-1', reached_on: '2099-01-01' },
			{ item: '9m-se-stub-1', note: typed.repeat(30) }
		];
		for (const fields of cases) {
			const r = create(fields);
			expect(r.field).not.toBeNull();
			expect(r.fields).toEqual({ [r.field!]: MILESTONE_FIELD_MESSAGES[r.field!] });
			expect(JSON.stringify(r.fields)).not.toMatch(/Secret|2099|script/);
		}
	});
});

describe('readMilestoneForm edit', () => {
	it('sends nothing when nothing changed', () => {
		expect(readMilestoneForm(form(STORED), EDIT_ITEM, UTC)).toMatchObject({
			input: {},
			field: null
		});
		expect(readMilestoneForm(form(CUSTOM), EDIT_CUSTOM, UTC).input).toEqual({});
	});

	it('sends only the changed fields; a cleared note is null', () => {
		expect(
			readMilestoneForm(form({ ...STORED, reached_on: '2026-10-30' }), EDIT_ITEM, UTC).input
		).toEqual({ reached_on: '2026-10-30' });
		expect(readMilestoneForm(form({ ...STORED, note: '  ' }), EDIT_ITEM, UTC).input).toEqual({
			note: null
		});
		expect(
			readMilestoneForm(form({ ...CUSTOM, text: ' Waves hello ' }), EDIT_CUSTOM, UTC).input
		).toEqual({ text: 'Waves hello' });
	});

	it('never sends a text or an item for a catalog row', () => {
		const r = readMilestoneForm(
			form({ ...STORED, text: 'changed', item: '2m-se-stub-1' }),
			EDIT_ITEM,
			UTC
		);
		expect(r.input).toEqual({});
	});

	it('refuses a changed date that is blank, malformed or after today', () => {
		for (const reached_on of ['', '2026-11-31', '2026-11-25']) {
			expect(readMilestoneForm(form({ ...STORED, reached_on }), EDIT_ITEM, UTC).field).toBe(
				'reached_on'
			);
		}
	});

	it('refuses a changed custom text that is blank or too long', () => {
		for (const text of [' ', 'a'.repeat(201)]) {
			expect(readMilestoneForm(form({ ...CUSTOM, text }), EDIT_CUSTOM, UTC).field).toBe('text');
		}
	});

	it.each([
		['reached_on', EDIT_ITEM, STORED],
		['note', EDIT_ITEM, STORED],
		['text', EDIT_CUSTOM, CUSTOM],
		['reached_on', EDIT_CUSTOM, CUSTOM],
		['note', EDIT_CUSTOM, CUSTOM]
	] as const)('fails closed without %s_original', (field, mode, fields) => {
		const rest: Record<string, string> = { ...fields };
		delete rest[`${field}_original`];
		expect(readMilestoneForm(form(rest), mode, UTC)).toMatchObject({ input: null, field });
	});
});

describe('milestoneCreateValues and milestoneEditValues', () => {
	it('prefills today, with the item when one is chosen and an empty text otherwise', () => {
		expect(milestoneCreateValues('2026-11-24', '9m-se-stub-1')).toEqual({
			item: '9m-se-stub-1',
			reached_on: '2026-11-24',
			note: ''
		});
		expect(milestoneCreateValues('2026-11-24')).toEqual({
			text: '',
			reached_on: '2026-11-24',
			note: ''
		});
	});

	it('shows the stored row with its originals; only a custom row has a text', () => {
		const row = { id: 'm1', reachedOn: '2026-11-01', note: null };
		expect(milestoneEditValues({ ...row, item: '9m-se-stub-1', text: 'Stub item' })).toEqual({
			reached_on: '2026-11-01',
			note: '',
			reached_on_original: '2026-11-01',
			note_original: ''
		});
		const custom = milestoneEditValues({ ...row, item: null, text: 'Waves bye', note: 'x' });
		expect(custom).toEqual({
			text: 'Waves bye',
			reached_on: '2026-11-01',
			note: 'x',
			text_original: 'Waves bye',
			reached_on_original: '2026-11-01',
			note_original: 'x'
		});
		// What the page shows, unchanged, sends nothing.
		expect(
			readMilestoneForm(form(custom as Record<string, string>), EDIT_CUSTOM, UTC)
		).toMatchObject({ input: {}, field: null });
	});
});

describe('milestoneApiFailure', () => {
	const values = milestoneCreateValues('2026-11-24', '9m-se-stub-1');
	it('lands a refused field on its input and each conflict on the form', () => {
		expect(
			milestoneApiFailure(
				values,
				{ ok: false, status: 422, reason: 'invalid', field: 'reached_on' },
				{}
			)
		).toMatchObject({
			status: 422,
			data: { values, field: 'reached_on', message: MILESTONE_FIELD_MESSAGES.reached_on }
		});
		expect(
			milestoneApiFailure(
				values,
				{ ok: false, status: 409, reason: 'conflict', code: 'already_reached' },
				{ form: 'reach' }
			)
		).toMatchObject({
			status: 409,
			data: { form: 'reach', values, field: null, message: MILESTONE_REACHED_MESSAGE }
		});
		expect(
			milestoneApiFailure(values, { ok: false, status: 409, reason: 'conflict', code: 'limit' }, {})
		).toMatchObject({
			status: 409,
			data: { values, field: null, message: MILESTONE_LIMIT_MESSAGE }
		});
		expect(MILESTONE_REACHED_MESSAGE).toBe('Already marked as reached');
		expect(MILESTONE_LIMIT_MESSAGE).toBe(
			'This child has the maximum number of recorded milestones'
		);
		expect(
			milestoneApiFailure(values, { ok: false, status: 503, reason: 'unavailable' }, {})
		).toMatchObject({ status: 503, data: { values, field: null } });
	});

	it('a field failure carries the field message unless one is given', () => {
		expect(milestoneFieldFailure(values, 'note', {})).toMatchObject({
			status: 422,
			data: { values, field: 'note', message: MILESTONE_FIELD_MESSAGES.note }
		});
		expect(milestoneFieldFailure(values, 'note', {}, 'x')).toMatchObject({
			data: { message: 'x' }
		});
	});
});

describe('milestoneReachedPath and readOpenItem', () => {
	it('returns to the marked item with its list named in the query', () => {
		expect(milestoneReachedPath('k-1', '9m-se-calms-down')).toBe(
			'/kids/k-1/milestones?open=9m-se-calms-down#item-9m-se-calms-down'
		);
	});

	it('reads only a well-formed item id from the query', () => {
		const at = (search: string) => readOpenItem(new URL(`http://x/kids/k-1/milestones${search}`));
		expect(at('?open=9m-se-calms-down')).toBe('9m-se-calms-down');
		expect(at('')).toBeNull();
		expect(at('?open=')).toBeNull();
		expect(at('?open=9m-xx-a')).toBeNull();
		expect(at('?open=%3Cb%3E')).toBeNull();
	});
});
