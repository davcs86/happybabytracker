<script lang="ts">
	import type { Component } from 'svelte';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import ChartLineIcon from '@lucide/svelte/icons/chart-line';
	import DropletIcon from '@lucide/svelte/icons/droplet';
	import FlagIcon from '@lucide/svelte/icons/flag';
	import HeartIcon from '@lucide/svelte/icons/heart';
	import MilkIcon from '@lucide/svelte/icons/milk';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import NotebookPenIcon from '@lucide/svelte/icons/notebook-pen';
	import PillIcon from '@lucide/svelte/icons/pill';
	import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
	import SyringeIcon from '@lucide/svelte/icons/syringe';
	import TurtleIcon from '@lucide/svelte/icons/turtle';
	import UtensilsIcon from '@lucide/svelte/icons/utensils';
	import { enhance } from '$app/forms';
	import { ERROR_CLASS } from '#lib/components/field.js';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { TRACKER_TITLE } from '#lib/constants.js';
	import { formatAgo } from '#lib/format.js';
	import { logPath } from '#lib/paths.js';
	import { PAGE_ROUTE, type QuickLogEntry } from '#lib/quick-log.js';
	import { pageForms } from '#lib/saved.svelte.js';
	import { NONE_YET } from '#lib/today.js';
	import type { ModuleId } from '#lib/types.js';

	let {
		entries,
		kidId,
		requestKey,
		now,
		milestoneList = null,
		message = null
	}: {
		entries: QuickLogEntry[];
		kidId: string;
		requestKey: string;
		now: Date;
		// The title of the list that the Milestones page opens.
		milestoneList?: string | null;
		message?: string | null;
	} = $props();

	const forms = pageForms();

	// Only the tiles that open a form open a sheet; the others open a list page.
	const drawerTitle = (entry: QuickLogEntry) =>
		entry.kind
			? TRACKER_TITLE[entry.kind].log
			: entry.module === 'growth'
				? 'Add a measurement'
				: entry.module === 'visits'
					? 'Add a visit'
					: undefined;
	const href = (entry: QuickLogEntry) =>
		entry.kind ? logPath(kidId, entry.kind) : PAGE_ROUTE[entry.module]?.(kidId);

	// The chip hue: a tracker class, or the hue of a module that has no tracker of its own.
	const LOOK: Record<ModuleId, { icon: Component; hue: string }> = {
		bottles: { icon: MilkIcon, hue: 'tracker-bottle' },
		nursing: { icon: HeartIcon, hue: 'tracker-nursing' },
		diapers: { icon: DropletIcon, hue: 'tracker-diaper' },
		sleep: { icon: MoonIcon, hue: 'tracker-sleep' },
		tummy: { icon: TurtleIcon, hue: 'tracker-tummy' },
		pumping: { icon: ArrowUpIcon, hue: 'tracker-pumping' },
		feeding: { icon: UtensilsIcon, hue: 'tracker-solids' },
		sickness: { icon: NotebookPenIcon, hue: 'tracker-symptom' },
		medication: { icon: PillIcon, hue: 'tracker-symptom' },
		milestones: { icon: FlagIcon, hue: '[--h:170]' },
		growth: { icon: ChartLineIcon, hue: '[--h:200]' },
		vaccination: { icon: SyringeIcon, hue: '[--h:235]' },
		visits: { icon: StethoscopeIcon, hue: 'tracker-visit' }
	};
	const HINT: Partial<Record<ModuleId, string>> = {
		milestones: 'Open Milestones',
		growth: 'Add a measurement',
		vaccination: 'Open Vaccines',
		sickness: 'Log a symptom',
		medication: 'Log a dose',
		visits: 'Add a visit'
	};

	// The link or button holds the label only; its ::after stretches the target over the whole tile.
	const TILE =
		'relative flex h-full min-h-24 flex-col items-start gap-2.5 rounded-xl border bg-card p-3 hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary [overflow-wrap:anywhere]';
	const LABEL =
		'block text-left text-[15px] leading-tight font-semibold outline-none after:absolute after:inset-0';
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() renders a relative href without JavaScript, and the tile keeps an absolute path -->
{#snippet hint(entry: QuickLogEntry)}
	<span class="mt-px block text-xs text-muted-foreground">
		{#if entry.lastAt}
			{formatAgo(entry.lastAt, now)}
		{:else if entry.module === 'milestones' && milestoneList}
			{milestoneList}
		{:else}
			{HINT[entry.module] ?? NONE_YET}
		{/if}
	</span>
{/snippet}

{#if entries.length > 0}
	<section aria-labelledby="quick-log-heading" class="flex flex-col gap-2.5">
		<h2 id="quick-log-heading" class={SECTION_HEADING}>Quick log</h2>
		{#if message}<p class={ERROR_CLASS} role="alert">{message}</p>{/if}
		<SaveAlert told={forms.told()} />
		<ul class="grid grid-cols-2 gap-2.5">
			{#each entries as entry (entry.module)}
				{@const look = LOOK[entry.module]}
				<li class={TILE}>
					<span class="tracker-chip {look.hue}"
						><look.icon aria-hidden="true" class="size-5" /></span
					>
					<span class="block">
						<!-- Sleep and tummy time are one tap, a form post that works without JavaScript. -->
						{#if entry.kind === 'sleep' || entry.kind === 'tummy'}
							<form
								method="POST"
								action={entry.kind === 'sleep' ? '?/startSleep' : '?/startTummy'}
								use:enhance={forms.stays({ guarded: true })}
							>
								<input type="hidden" name="idempotency-key" value={requestKey} />
								<button type="submit" class={LABEL}>{entry.label}</button>
							</form>
						{:else}
							<a href={href(entry)} data-drawer={drawerTitle(entry)} class={LABEL}>{entry.label}</a>
						{/if}
						{@render hint(entry)}
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}
