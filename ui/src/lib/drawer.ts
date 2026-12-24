import { deserialize, type ActionResult, type SubmitFunction } from '$app/forms';
import { goto, invalidateAll, preloadData, refreshAll, replaceState } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import {
	closeDrawer,
	drawerRoutes,
	failedSave,
	toast,
	type DrawerRoutes,
	type DrawerState
} from '@hom3lab/tenant-kit-ui';
import { match as tracker } from '../params/tracker';
import AlertToast from './components/AlertToast.svelte';
import { TOAST_FAILURE_MS, TOAST_MS, UNDO_FAILED } from './constants';

export { isEmbed } from '@hom3lab/tenant-kit-ui';

// happybabytracker's form pages that open in a sheet (AGENTS.md UI rule 1), the tracker forms' [tracker=tracker]
// segment matched by src/params/tracker.ts. A glob reads [kid] as a character class: the route directories' brackets
// are escaped (e2e/unit/sheet-routes.spec.ts).
export const formRoutes: DrawerRoutes = drawerRoutes(
	import.meta.glob([
		'/src/routes/(app)/kids/new/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/{settings,modules,access}/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/{growth,vaccines,medication,visits,milestones}/new/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/growth/\\[entry\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/vaccines/{dismiss,\\[administration\\]}/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/medication/\\[medication\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/medication/doses/\\[dose\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/visits/\\[visit\\]/{edit,outcome}/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/milestones/\\[entry\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/log/\\[tracker=tracker\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/log/\\[tracker=tracker\\]/\\[entry\\]/+page.svelte'
	]),
	{ matchers: { tracker } }
);

/** The kit's sheet pages, then the app's. */
export const withKit = (kit: DrawerRoutes | undefined): DrawerRoutes =>
	kit ? { match: (pathname) => kit.match(pathname) ?? formRoutes.match(pathname) } : formRoutes;

// The app's own savedAs (PATTERNS P2): kit v1.4.2's takes after, inPlace and a fixed undo, but the app's Undo is worked
// out from the form, when it is submitted or when Undo is tapped, says what was undone or that it could not be, and a
// sheet that stays open reloads its data. A failure is the kit's failedSave; a 404 renders Not found, as the kit's does.
const OFFLINE = 'No connection, so this wasn’t saved. Try again when you’re back online.';
export const SERVER_ERROR =
	'Something went wrong on our side and this wasn’t saved. Try again in a moment.';
const GONE = 'Someone deleted this entry, so it can’t be saved. It’s been removed from your list.';
const drawerState = () => (page.state as { drawer?: DrawerState }).drawer;

/** Whether a form's answer is the redirect to the sign-in page: the session has ended and nothing was changed. */
export const signedOut = (result: ActionResult) =>
	result.type === 'redirect' &&
	new URL(result.location, page.url.href).pathname === resolve('/login');

async function closeAndWait() {
	closeDrawer();
	for (let i = 0; i < 100 && drawerState(); i++) await new Promise((r) => setTimeout(r, 20));
}

// A sheet shows the data it was opened with: reload it after a change that leaves the sheet open.
async function refreshDrawer(d: DrawerState | undefined) {
	if (!d) return;
	const result = await preloadData(d.href);
	if (result.type === 'loaded' && result.status === 200) {
		replaceState(d.href, { drawer: { ...d, data: result.data } } as App.PageState);
	}
}

type Options = {
	// A redirect result goes to its page instead of back to the one under the sheet.
	follow?: boolean;
	// A success result leaves the sheet open, with its data reloaded.
	stay?: boolean;
	// These actions' success results are applied as a failure's: no reload, no close, no toast.
	inPlace?: string[];
	// The inverse of the change, read when Undo is tapped; with it the toast offers Undo.
	undo?: (form: FormData) => Undo | null | Promise<Undo | null>;
	// The same, worked out when the form is submitted: for a change that closes the sheet it was read from.
	restore?: (form: FormData) => Undo | null;
	// What the toast says once the change is taken back.
	undone?: string;
	// The form edits a stored record: in a sheet, one that is gone is said over the list it left.
	edits?: boolean;
	// A 409 of the form means that the page under its sheet is out of date: that page is reloaded too.
	conflicts?: boolean;
	// Where the form is a page of its own, that page says that it was saved: no toast.
	pageSays?: boolean;
};

// A change the toast can take back: the inverse is one more form action, posted as the page's own forms are.
export type Undo = { action: string; fields: Record<string, string> };

async function takeBack(options: Options, form: FormData, eager: Undo | null) {
	try {
		const undo = eager ?? (options.undo ? await options.undo(form) : null);
		if (undo) {
			const body = new FormData();
			for (const [name, value] of Object.entries(undo.fields)) body.set(name, value);
			const res = await fetch(undo.action, {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if ((result.type === 'success' || result.type === 'redirect') && !signedOut(result)) {
				// refreshAll keeps an open sheet and what is typed in it. The sheet that offered the Undo reloads its data.
				await refreshAll();
				if (options.stay) await refreshDrawer(drawerState());
				toast.dismiss();
				toast(options.undone ?? 'Undone', { duration: TOAST_MS });
				return;
			}
		}
	} catch {
		// A network failure is the same failure to the person.
	}
	toast.dismiss();
	toast(UNDO_FAILED, { duration: TOAST_FAILURE_MS });
}

// The inverse is worked out when Undo is tapped, from the page as it is by then.
function say(message: string, options: Options, form: FormData, eager: Undo | null) {
	// One toast at a time: a new one replaces the old.
	toast.dismiss();
	if (!eager && !options.undo) return void toast(message);
	toast(message, {
		duration: TOAST_MS,
		action: { label: 'Undo', onClick: () => void takeBack(options, form, eager) }
	});
}

/** Says that a form of the page itself was saved, with the Undo that takes it back; the form reloads its own page. */
export const savedHere = (message: string, undo: Undo) => say(message, {}, new FormData(), undo);

/** Whether a sheet is open over the page. */
export const sheetOpen = () => drawerState() !== undefined;

// The record of sheet was deleted meanwhile. A list that is gone too (the child, the access) is the Not found page.
async function recordGone(sheet: DrawerState) {
	if (drawerState()?.href === sheet.href) await closeAndWait();
	await refreshAll();
	if (page.status === 404) return;
	toast.dismiss();
	toast.custom(AlertToast, { duration: TOAST_FAILURE_MS, componentProps: { message: GONE } });
}

// The form's submit handler: a saved result is said, and in a sheet closes it and refreshes the page. A message that
// names what was saved is read from the form as it was sent.
export const savedAs =
	(said: string | ((form: FormData) => string), options: Options = {}): SubmitFunction =>
	({ action, formData }) => {
		// Read only once it is saved: a refused form may miss what the message names.
		const message = () => (typeof said === 'string' ? said : said(formData));
		const eager = options.restore?.(formData) ?? null;
		const sheet = drawerState();
		return async ({ result, update }) => {
			const {
				follow = false,
				stay = false,
				inPlace = [],
				edits = false,
				conflicts = false,
				pageSays = false
			} = options;
			if (result.type === 'error') {
				// Elsewhere a 404 is the Not found page, as eed1177's savedAs rendered every error result; any other
				// failure is the kit's failedSave.
				if (result.status === 404 && edits && sheet) return recordGone(sheet);
				if (result.status === 404) return update({ reset: false });
				failedSave(result.status === undefined && !navigator.onLine ? OFFLINE : SERVER_ERROR);
				return;
			}
			if (signedOut(result)) return failedSave(SERVER_ERROR);
			const open = drawerState();
			if (result.type === 'success' && inPlace.includes(action.search.replace(/^\?\//, ''))) {
				return update({ reset: false, invalidateAll: false });
			}
			if (open && conflicts && result.type === 'failure' && result.status === 409) {
				return update({ reset: false, refreshAll: true });
			}
			if (result.type !== 'redirect' && result.type !== 'success') return update({ reset: false });
			if (!open) {
				// An older failure is no longer true, also while the next page loads.
				toast.dismiss();
				await update({ reset: false });
				if (!pageSays) say(message(), options, formData, eager);
				return;
			}
			if (result.type === 'success') {
				// update() refreshes the page itself.
				await update({ reset: false });
				if (stay) await refreshDrawer(open);
				else await closeAndWait();
				say(message(), options, formData, eager);
				return;
			}
			await closeAndWait();
			if (follow) await goto(result.location, { invalidateAll: true });
			else await invalidateAll();
			say(message(), options, formData, eager);
		};
	};
