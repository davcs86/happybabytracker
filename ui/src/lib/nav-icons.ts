import type { Component } from 'svelte';
import BabyIcon from '@lucide/svelte/icons/baby';
import ChartLineIcon from '@lucide/svelte/icons/chart-line';
import FileDownIcon from '@lucide/svelte/icons/file-down';
import FlagIcon from '@lucide/svelte/icons/flag';
import HouseIcon from '@lucide/svelte/icons/house';
import LayoutGridIcon from '@lucide/svelte/icons/layout-grid';
import ListIcon from '@lucide/svelte/icons/list';
import NotebookPenIcon from '@lucide/svelte/icons/notebook-pen';
import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import SyringeIcon from '@lucide/svelte/icons/syringe';
import type { NavEntry } from '@hom3lab/tenant-kit-ui';
import type { AppNavEntry } from './nav';

const ICONS: Record<string, Component> = {
	home: HouseIcon,
	timeline: ListIcon,
	growth: ChartLineIcon,
	vaccines: SyringeIcon,
	medication: NotebookPenIcon,
	visits: StethoscopeIcon,
	milestones: FlagIcon,
	export: FileDownIcon,
	modules: LayoutGridIcon,
	profile: BabyIcon,
	'admin-parents': ShieldCheckIcon
};

/** The app's entries as the kit's shell takes them, each with its icon. */
export const withIcons = (entries: AppNavEntry[]): NavEntry[] =>
	entries.map(({ id, ...e }) => ({ ...e, icon: ICONS[id] }));
