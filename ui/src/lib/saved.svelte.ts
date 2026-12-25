import { tick } from 'svelte';
import { applyAction, type ActionResult, type SubmitFunction } from '$app/forms';
import { refreshAll } from '$app/navigation';
import { page } from '$app/state';
import {
	closeDrawer,
	failedSave,
	loadAgain,
	once,
	postAction,
	savedAs,
	saveFailure,
	stillAt,
	toast,
	type SaveFailure
} from '@hom3lab/tenant-kit-ui';
import {
	GONE,
	NOT_SAVED,
	SAME_PRESS_MS,
	SAVE_FAILED,
	SECOND_TAP_MS,
	SHOWN_WITHIN_MS,
	UNDO_FAILED,
	type Told
} from './constants';

// What the app's forms do beside the kit's savedAs, once and postAction: its own words for a save that did not happen
// (HB-84), an Undo that says what it took back, and forms that stand on a page and not in a frame or a sheet.

/** The action that takes a change back, what it posts, and what the toast says then. */
export type Undo = { action: string; fields?: Record<string, string>; undone?: string };

/** Whether a sheet is open over the page. */
export const sheetOpen = () => (page.state as { drawer?: unknown }).drawer !== undefined;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const isGone = (result: ActionResult) => result.type === 'error' && result.status === 404;
const isSaved = (result: ActionResult) => result.type === 'success' || result.type === 'redirect';

/** What the app says of an answer that is no save, no refusal and no record that is gone. */
function failureOf(result: ActionResult, online: boolean): SaveFailure | undefined {
	const failure = isGone(result) ? undefined : saveFailure(result, online);
	const own: Partial<Record<SaveFailure['outcome'], Told>> = SAVE_FAILED;
	return failure && { ...failure, ...own[failure.outcome] };
}

/** The first refused field gets the focus, in the middle of what scrolls; without one, the alert that says why. */
function showRefusal(form: HTMLFormElement) {
	const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
	const field = invalid?.matches('input, select, textarea')
		? invalid
		: invalid?.querySelector<HTMLElement>('input, select, textarea');
	let at = field ?? null;
	for (let around: Element | null = form; around && !at; around = around.parentElement) {
		at = around.querySelector<HTMLElement>('[role="alert"]');
		if (around.matches('main, [role="dialog"]')) break;
	}
	if (!at) return;
	if (!field) at.tabIndex = -1;
	at.focus({ preventScroll: true });
	at.scrollIntoView({ block: 'center' });
}

/** once, with the app's words: told where the form is, or in a toast when its person has left it. */
const sent = (
	submit: SubmitFunction,
	tell: (told: SaveFailure) => unknown = failedSave
): SubmitFunction =>
	once(async (input) => {
		const here = stillAt(input.formElement);
		const online = navigator.onLine;
		const after = await submit(input);
		return async (answer) => {
			const { result } = answer;
			const failure = failureOf(result, online);
			const refused = result.type === 'failure' && !failure;
			if (await here()) {
				if (failure) return void (await tell(failure));
				await after?.(answer);
				if (!refused) return;
				await tick();
				showRefusal(input.formElement);
			} else if (isGone(result)) {
				toast.failure(GONE);
				loadAgain();
			} else if (failure) {
				toast.failure(failure);
			} else if (refused) {
				toast.failure({ title: NOT_SAVED, sentence: String(result.data?.message ?? '') });
			} else {
				await after?.(answer);
			}
		};
	});

/** loadAgain for the page's data, which tells nobody when they are here: resolves once the page has them. */
export const reload = () =>
	new Promise<void>((done) => {
		const before = page.data;
		const stop = $effect.root(() => {
			$effect(() => {
				if (page.data === before) return;
				stop();
				done();
			});
		});
		loadAgain();
	});

/** The toast of a save, with the Undo that takes it back, if there is one; again loads what shows the change. */
function say(message: string, undo: Undo | null | undefined, again: () => unknown = loadAgain) {
	if (!undo) return void toast(message);
	const takeBack = async () => {
		const online = navigator.onLine;
		const result = await postAction(undo.action, undo.fields);
		const failure = failureOf(result, online);
		if (failure?.outcome === 'no-answer') {
			// No second try: the Undo of a delete adds the entry anew, and could add it twice.
			again();
			toast.failure(failure);
		} else if (!failure && isSaved(result)) {
			again();
			toast(undo.undone ?? 'Undone');
		} else {
			const helps = failure && !['signed-out', 'someone-else'].includes(failure.outcome);
			toast.failure(
				{ title: '', sentence: UNDO_FAILED, offer: failure?.offer },
				{ retry: helps ? () => void takeBack() : undefined }
			);
		}
	};
	let pressed = false;
	const onClick = () => {
		if (!pressed) void takeBack();
		pressed = true;
	};
	toast(message, { action: { label: 'Undo', onClick } });
}

// The record of a sheet was deleted meanwhile. A list that is gone too (the child, the access) is the Not found page.
async function recordGone() {
	await closeDrawer();
	await refreshAll();
	if (page.status !== 404) toast.failure(GONE);
}

type SavedOptions = {
	/** A save goes to the page that its action redirects to, not back to the one under the sheet. */
	follow?: boolean;
	/** The toast offers this Undo, read as the form is sent; from the address of the redirect, where only it has the id. */
	undo?: (form: FormData) => Undo | ((to: string) => Undo | null);
	/** The form edits a stored record: in a sheet, one that is gone is said over the list it left. */
	edits?: boolean;
};

/** The submit function of a form page, in its sheet or not: the kit's savedAs with the app's words. */
export const saved = (
	said: string | ((form: FormData) => string),
	{ follow = false, undo, edits = false }: SavedOptions = {}
): SubmitFunction =>
	sent(async (input) => {
		const message = typeof said === 'string' ? said : said(input.formData);
		const inSheet = sheetOpen();
		const here = stillAt(input.formElement);
		const taken = undo?.(input.formData);
		const kit = taken
			? undefined
			: await savedAs({ message, after: follow ? 'follow' : 'close' })(input);
		return async (answer) => {
			const { result, update } = answer;
			if (inSheet && edits && isGone(result)) return recordGone();
			// The list under the sheet is out of date.
			if (result.type === 'failure' && result.status === 409) loadAgain();
			if (kit) return kit(answer);
			if (!isSaved(result)) return update({ reset: false, navigate: !inSheet });
			const back =
				typeof taken === 'function'
					? taken(result.type === 'redirect' ? result.location : '')
					: taken;
			if (inSheet && (await here())) {
				await closeDrawer();
				loadAgain();
				say(message, back);
				return;
			}
			const applied = update({ reset: false });
			say(message, back);
			await applied;
		};
	});

type StaysOptions = {
	/** What a save toasts; by default the action's own `said`. Without one the page shows what it did. */
	said?: string;
	/** The toast offers this Undo: called as the form is sent, then with the action's data or its redirect's address. */
	undo?: () => (answer: { data?: Record<string, any>; location: string }) => Undo | null;
	/** Loads what shows the change, after a save and after no answer: the button is busy until it has come. */
	again?: () => Promise<unknown>;
	/** A second tap would add a record, take the first tap back or meet the next row: the page moves a second later. */
	guarded?: boolean;
	/** A second submit sets the same values: no answer loads nothing. */
	repeats?: boolean;
	/** Runs once it is saved, before the load, with what was sent and what the action returned. */
	done?: (sent: FormData, form: HTMLFormElement, data?: Record<string, any>) => unknown;
};

/** The submit function of a form whose page or sheet stays: a save is toasted, and what shows it loads again. */
export const stays = (
	{ said, undo, again = reload, guarded = false, repeats = false, done }: StaysOptions = {},
	tell: (told: SaveFailure) => void = failedSave
): SubmitFunction => {
	let sentAt = 0;
	// The kit keeps the key of a form with a field until its save is stored, so the next dose would be the lost one again.
	let first = { key: '', at: 0 };
	const renewKey = (formData: FormData) => {
		const key = formData.get('idempotency-key');
		if (typeof key !== 'string') return;
		if (first.key !== key || Math.abs(sentAt - first.at) > SAME_PRESS_MS)
			first = { key, at: sentAt };
		formData.set('idempotency-key', `${key}-${first.at.toString(36)}`);
	};
	// A load that fails or hangs gives the button back all the same.
	const shown = async () => {
		if (guarded) await pause(sentAt + SECOND_TAP_MS - Date.now());
		await Promise.race([again(), pause(SHOWN_WITHIN_MS)]);
	};
	return sent(
		({ formData, formElement }) => {
			sentAt = Date.now();
			renewKey(formData);
			const here = stillAt(formElement);
			const taken = undo?.();
			return async ({ result, update }) => {
				// An action of another page answers here too.
				if (!isSaved(result)) return update({ reset: false, navigate: false });
				const data = result.type === 'success' ? result.data : undefined;
				const message = said ?? data?.said;
				if (!message && result.type === 'redirect') return update({ reset: false });
				if (message) say(message, taken?.(result), again);
				if (!(await here())) return void again();
				await Promise.race([done?.(formData, formElement, data), pause(SHOWN_WITHIN_MS)]);
				// An older refusal is no longer true. As a success it would take the focus from the button.
				await applyAction({ type: 'failure', status: 200, location: '', data: undefined });
				await shown();
			};
		},
		(told) => {
			tell(told);
			if (told.outcome === 'no-answer' && !repeats) return shown();
		}
	);
};

/** A form with buttons beside Save that look something up for it: they save nothing, and keep every value. */
export const orLooksUp = (save: SubmitFunction): SubmitFunction => {
	const look = once(({ formElement }) => {
		const here = stillAt(formElement);
		const online = navigator.onLine;
		return async ({ result, update }) => {
			if (!(await here())) return;
			const failure = failureOf(result, online);
			if (failure) return failedSave(failure);
			await update({ reset: false, refreshAll: false, navigate: !sheetOpen() });
		};
	});
	return (input) => (input.action.search.startsWith('?/save') ? save(input) : look(input));
};

/**
 * The forms that stand on a page and not in a frame: one that did not work keeps the page and every value, and told(at)
 * is what the alert beside it says until the next submit (HB-04).
 */
export function pageForms() {
	let failed = $state.raw<{ at: string; told: Told }>();
	const tellAt = (at: string, submit: (tell: (told: SaveFailure) => void) => SubmitFunction) => {
		const own = submit((told) => (failed = { at, told }));
		return ((input) => {
			failed = undefined;
			return own(input);
		}) satisfies SubmitFunction;
	};
	return {
		told: (at = '') => (failed?.at === at ? failed.told : undefined),
		/** For a save that leaves the page as it is, but for what it shows. */
		stays: (options: StaysOptions & { at?: string } = {}) =>
			tellAt(options.at ?? '', (tell) => stays(options, tell)),
		/** For a save that goes to the page its action redirects to. */
		follows: (said: string, { at = '' } = {}) => tellAt(at, (tell) => sent(savedAs(said), tell))
	};
}
