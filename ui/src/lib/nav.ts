import type { ModuleId, ModuleState, Role } from './types';

/** An entry of the app's own: the kit's NavEntry with an id, which picks its icon (nav-icons.ts). */
export type AppNavEntry = {
	id: string;
	href: string;
	label: string;
	primary?: boolean;
	note?: string;
	match?: string[];
};

/** The app's own entries in the main navigation, after the kit's. */
export const nav: { href: string; label: string }[] = [];

export type ParentNavInput = {
	kidId: string | null;
	role: Role | null;
	// null when the modules could not be read: nothing is hidden.
	modules: ModuleState[] | null;
	// The page's path, which says whether Home stands for it.
	path: string;
};

// Each entry names the module that must be on for the child, if any.
const MODULE_OF: Partial<Record<string, ModuleId>> = {
	vaccines: 'vaccination',
	medication: 'medication',
	visits: 'visits',
	milestones: 'milestones'
};

/** A parent's entries: the three tabs, then the child's sections; the kit's own follow. */
export function parentNav(i: ParentNavInput): AppNavEntry[] {
	const off = new Set((i.modules ?? []).filter((m) => !m.enabled).map((m) => m.module));
	const kid = i.kidId ? `/kids/${i.kidId}` : null;
	const section = (id: string, label: string, note: string, match?: string[]): AppNavEntry[] =>
		kid === null || off.has(MODULE_OF[id] as ModuleId)
			? []
			: [{ id, href: `${kid}/${id}`, label, note, match }];
	// Only on these pages: the pattern covers every page of the child, one without an entry of its own too.
	const onHome = kid !== null && (i.path === kid || i.path.startsWith(`${kid}/log/`));
	return [
		{ id: 'home', href: '/', label: 'Home', primary: true, ...(onHome && { match: ['/kids/*'] }) },
		// /timeline and /growth send on to the child's page, where the tab is current too.
		{ id: 'timeline', href: '/timeline', label: 'Timeline', primary: true, match: ['/kids/*/timeline'] },
		{ id: 'growth', href: '/growth', label: 'Growth', primary: true, match: ['/kids/*/growth'] },
		...section('vaccines', 'Vaccines', 'Open'),
		...section('medication', 'Medication', 'Open'),
		...section('visits', 'Visits', 'Open'),
		...section('milestones', 'Milestones', 'Open'),
		...section('export', 'Export PDF', 'Open'),
		...(i.role === 'guardian'
			? [
					...section('modules', 'Modules', 'Guardian'),
					...section('profile', 'Child profile', 'Guardian', ['/kids/*/access', '/kids/*/settings'])
				]
			: [])
	];
}

/** The admin's entries: the parents' list, a tab on a phone; the kit's own follow. */
export const adminNav = (): AppNavEntry[] => [
	{ id: 'admin-parents', href: '/admin/parents', label: 'Parents', note: 'Open', primary: true }
];
