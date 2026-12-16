import { drawerRoutes, type DrawerRoutes } from '@hom3lab/tenant-kit-ui';

// happybabytracker's form pages that open in a sheet (AGENTS.md UI rule 1); each comes with its page (Task B9b).
export const formRoutes: DrawerRoutes = drawerRoutes(
	import.meta.glob([
		'/src/routes/(app)/kids/new/+page.svelte',
		'/src/routes/(app)/kids/[kid]/{settings,modules,access}/+page.svelte',
		'/src/routes/(app)/kids/[kid]/{growth,vaccines,medication,visits,milestones}/new/+page.svelte',
		'/src/routes/(app)/kids/[kid]/growth/[entry]/+page.svelte',
		'/src/routes/(app)/kids/[kid]/vaccines/[administration]/+page.svelte',
		'/src/routes/(app)/kids/[kid]/medication/[medication]/+page.svelte',
		'/src/routes/(app)/kids/[kid]/medication/doses/[dose]/+page.svelte',
		'/src/routes/(app)/kids/[kid]/visits/[visit]/{edit,outcome}/+page.svelte',
		'/src/routes/(app)/kids/[kid]/milestones/[entry]/+page.svelte'
	])
);

/** The kit's sheet pages, then the app's. */
export const withKit = (kit: DrawerRoutes | undefined): DrawerRoutes =>
	kit ? { match: (pathname) => kit.match(pathname) ?? formRoutes.match(pathname) } : formRoutes;
