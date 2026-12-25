import { invalidate, preloadData, replaceState } from '$app/navigation';
import { page } from '$app/state';
import { drawerRoutes, type DrawerRoutes, type DrawerState } from '@hom3lab/tenant-kit-ui';
import { match as tracker } from '../params/tracker';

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

const openDrawer = () => (page.state as { drawer?: DrawerState }).drawer;

/** Drops the answer of the last preload, which would be given again however old it is. Nothing is loaded by it. */
export const forgetPreload = () => invalidate(() => false, true);

/** Loads the page in the open sheet again, which shows the data that it was opened with; the sheet stays. */
export async function reloadSheet() {
	const sheet = openDrawer();
	if (!sheet) return;
	await forgetPreload();
	const result = await preloadData(sheet.href);
	// Closed meanwhile, it must not come back.
	if (openDrawer() !== sheet || result.type !== 'loaded' || result.status !== 200) return;
	replaceState(sheet.href, { drawer: { ...sheet, data: result.data } } as App.PageState);
}
