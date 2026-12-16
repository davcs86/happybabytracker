import { deserialize, type SubmitFunction } from '$app/forms';
import { goto, invalidateAll, preloadData, replaceState } from '$app/navigation';
import { page } from '$app/state';
import {
	closeDrawer,
	drawerRoutes,
	failedSave,
	toast,
	type DrawerRoutes,
	type DrawerState
} from '@hom3lab/tenant-kit-ui';
import { TOAST_FAILURE_MS, TOAST_MS, TRACKER_KINDS, UNDO_FAILED } from './constants';

export { isEmbed } from '@hom3lab/tenant-kit-ui';

// happybabytracker's form pages that open in a sheet (AGENTS.md UI rule 1). A glob reads [kid] as a character class:
// the route directories' brackets are escaped (e2e/unit/sheet-routes.spec.ts).
const pages: DrawerRoutes = drawerRoutes(
	import.meta.glob([
		'/src/routes/(app)/kids/new/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/{settings,modules,access}/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/{growth,vaccines,medication,visits,milestones}/new/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/growth/\\[entry\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/vaccines/\\[administration\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/medication/\\[medication\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/medication/doses/\\[dose\\]/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/visits/\\[visit\\]/{edit,outcome}/+page.svelte',
		'/src/routes/(app)/kids/\\[kid\\]/milestones/\\[entry\\]/+page.svelte'
	])
);

// The tracker forms' routes carry the [tracker=tracker] matcher, which drawerRoutes refuses: matched here as the
// matcher (src/params/tracker.ts) matches, a tracker kind only.
const LOG = new RegExp(`^/kids/[^/]+/log/(?:${TRACKER_KINDS.join('|')})(/[^/]+)?$`);
const logEntry = () => import('../routes/(app)/kids/[kid]/log/[tracker=tracker]/[entry]/+page.svelte');
const logNew = () => import('../routes/(app)/kids/[kid]/log/[tracker=tracker]/+page.svelte');

export const formRoutes: DrawerRoutes = {
	match: (pathname) => {
		const log = LOG.exec(pathname);
		if (log) return log[1] ? logEntry : logNew;
		return pages.match(pathname);
	}
};

/** The kit's sheet pages, then the app's. */
export const withKit = (kit: DrawerRoutes | undefined): DrawerRoutes =>
	kit ? { match: (pathname) => kit.match(pathname) ?? formRoutes.match(pathname) } : formRoutes;

// The kit's savedAs takes a message only: the app's forms also follow a redirect, stay open, update in place and offer
// Undo (PATTERNS P2), as they did before the port. A failure is the kit's failedSave.
const OFFLINE = "No connection, so this wasn't saved. Try again when you're back online.";
const SERVER_ERROR = "Something went wrong on our side and this wasn't saved. Try again in a moment.";
const drawerState = () => (page.state as { drawer?: DrawerState }).drawer;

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
			if (result.type === 'success' || result.type === 'redirect') {
				// invalidateAll drops the sheet's state: it is put back with its data reloaded, as a save does.
				const open = drawerState();
				await invalidateAll();
				await refreshDrawer(open);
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

// The form's submit handler: in a sheet a saved result closes it, refreshes the page and says so.
export const savedAs =
	(message: string, options: Options = {}): SubmitFunction =>
	({ action, formData }) => {
		const eager = options.restore?.(formData) ?? null;
		return async ({ result, update }) => {
			const { follow = false, stay = false, inPlace = [] } = options;
			if (result.type === 'error') {
				// A record gone meanwhile is the Not found page, as eed1177's savedAs rendered every error result;
				// any other failure is the kit's failedSave.
				if (result.status === 404) return update({ reset: false });
				failedSave(result.status === undefined && !navigator.onLine ? OFFLINE : SERVER_ERROR);
				return;
			}
			const open = drawerState();
			if (result.type === 'success' && inPlace.includes(action.search.replace(/^\?\//, ''))) {
				return update({ reset: false, invalidateAll: false });
			}
			if (!open || (result.type !== 'redirect' && result.type !== 'success')) {
				return update({ reset: false });
			}
			if (result.type === 'success') {
				// update() refreshes the page itself.
				await update({ reset: false });
				if (stay) await refreshDrawer(open);
				else await closeAndWait();
				say(message, options, formData, eager);
				return;
			}
			await closeAndWait();
			if (follow) await goto(result.location, { invalidateAll: true });
			else await invalidateAll();
			say(message, options, formData, eager);
		};
	};
