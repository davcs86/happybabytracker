<script lang="ts">
	import { untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import CheckIcon from '@lucide/svelte/icons/check';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { resolve } from '$app/paths';
	import Field from '#lib/components/entry/Field.svelte';
	import TimelineRow, { TIMELINE_VISUAL } from '#lib/components/TimelineRow.svelte';
	import { Alert, Button, Card, Input, PageHeader } from '@hom3lab/tenant-kit-ui';
	import { TIMELINE_KINDS, TIMELINE_LABEL, TIMELINE_TYPE } from '#lib/constants.js';
	import RunningTimer, { type Timer } from '#lib/components/RunningTimer.svelte';
	import { dayHeading } from '#lib/dates.js';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { sinceLast } from '#lib/timeline.js';
	import { SECOND, ticking } from '#lib/now.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { TimelineType } from '#lib/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const clock = ticking(() => data.now, SECOND);
	const now = $derived(new Date(clock.now));
	const since = $derived(data.last && data.running ? sinceLast(data.last, data.running, now) : []);
	const timers = $derived<Timer[]>([
		...(data.running?.sleep ? [{ kind: 'sleep' as const, entry: data.running.sleep }] : []),
		...(data.running?.nursing ? [{ kind: 'nursing' as const, entry: data.running.nursing }] : []),
		...(data.running?.tummy ? [{ kind: 'tummy' as const, entry: data.running.tummy }] : [])
	]);
	const SEGMENT: Record<TimelineType, string> = {
		bottle: 'tracker-bottle',
		nursing: 'tracker-nursing',
		pumping: 'tracker-pumping',
		sleep: 'tracker-sleep',
		tummy: 'tracker-tummy',
		diaper: 'tracker-diaper',
		meal: 'tracker-solids',
		symptom: 'tracker-symptom',
		visit: 'tracker-visit'
	};
	const SEGMENT_PX = 5;
	const SEGMENT_MAX_PX = 26;

	const path = $derived(resolve('/(app)/kids/[kid]/timeline', { kid: data.kid.id }));
	const home = $derived(resolve('/(app)/kids/[kid]', { kid: data.kid.id }));
	const error = (name: string) => (data.error?.field === name ? data.error.message : null);

	// Set by the filter that is shown, not by each load of its data, which must not close what the reader opened.
	let filterOpen = $state(untrack(() => data.fold.open));
	afterNavigate(({ shallow }) => {
		if (!shallow) filterOpen = data.fold.open;
	});
</script>

<svelte:head>
	<title>Timeline · {data.kid.name} · {PRODUCT}</title>
</svelte:head>

<div
	class="flex flex-col gap-[18px] md:max-w-[720px] xl:mx-auto xl:grid xl:w-[920px] xl:max-w-none xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6"
>
	<PageHeader title="Timeline" class="mt-3.5 mb-0 xl:col-span-2">
		{#snippet actions()}<Button href={home}>Log something</Button>{/snippet}
	</PageHeader>

	<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
		{#if since.length > 0}
			<section
				aria-label="Since last"
				class="grid grid-cols-3 overflow-hidden rounded-2xl border bg-card"
			>
				{#each since as cell, i (cell.label)}
					<div
						class={[
							'-mr-px border-r px-3 py-2.5',
							since.length === 1 && 'col-span-3',
							since.length === 2 && i === 1 && 'col-span-2'
						]}
					>
						<p class="text-xs text-muted-foreground">{cell.label}</p>
						<p class="mt-0.5 text-base font-semibold">{cell.value}</p>
					</div>
				{/each}
			</section>
		{/if}
		{#if data.week}
			<section aria-labelledby="week-heading" class="flex flex-col gap-2">
				<div class="flex items-center">
					<h2 id="week-heading" class="{SECTION_HEADING} flex-1">Last 7 days</h2>
					{#if data.allDays}
						<a
							href="{path}?{data.allDays}"
							class="inline-flex min-h-11 items-center px-1.5 text-[13px] underline"
							>Show all days</a
						>
					{/if}
				</div>
				<ul class="grid grid-cols-7 gap-0.5 rounded-2xl border bg-card p-1.5">
					{#each data.week as cell (cell.date)}
						<li class="flex">
							<a
								href="{path}?{cell.query}"
								aria-current={cell.current ? 'date' : undefined}
								class="flex min-h-24 w-full flex-col items-center justify-between gap-1 rounded-[10px] border border-transparent px-0.5 py-1.5 aria-[current=date]:border-[1.5px] aria-[current=date]:border-primary aria-[current=date]:bg-accent"
							>
								<span aria-hidden="true" class="text-xs font-semibold text-muted-foreground"
									>{cell.dow}</span
								>
								<span class="sr-only">{cell.label}</span>
								<span class="flex h-[54px] w-full flex-col-reverse items-center gap-px">
									{#each cell.segs as seg (seg.type)}
										<span
											aria-hidden="true"
											class="tracker-bar block w-[70%] rounded-[3px] {SEGMENT[seg.type]}"
											style:height="{Math.min(seg.count * SEGMENT_PX, SEGMENT_MAX_PX)}px"
										></span>
									{/each}
								</span>
								<span aria-hidden="true" class="text-xs font-semibold">
									{cell.total}
								</span>
							</a>
						</li>
					{/each}
				</ul>
				<ul
					aria-label="Colors"
					class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
				>
					{#each TIMELINE_KINDS as kind (kind)}
						<li class="inline-flex items-center gap-1">
							<span
								aria-hidden="true"
								class="tracker-bar size-2.5 rounded-[3px] {SEGMENT[TIMELINE_TYPE[kind]]}"
							></span>
							{TIMELINE_LABEL[kind]}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<!-- Folded on a phone and a tablet only: from 1280 px the form shows whether the details are open or not. -->
		<details
			class="group xl:[&::details-content]:[content-visibility:visible]"
			bind:open={filterOpen}
		>
			<summary
				class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2.5 rounded-xl border bg-card px-3.5 py-2 text-sm font-semibold [overflow-wrap:anywhere] xl:supports-[selector(::details-content)]:hidden [&::-webkit-details-marker]:hidden"
			>
				{data.fold.label}
				<ChevronDownIcon
					aria-hidden="true"
					class="size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform"
				/>
			</summary>
			<form method="GET" action={path} class="mt-3.5 flex flex-col gap-[18px] xl:mt-0">
				<div class="grid grid-cols-2 gap-3">
					<Field id="timeline-from" label="From" error={error('from')}>
						{#snippet children(control)}
							<Input {...control} type="date" name="from" value={data.filter.from} required />
						{/snippet}
					</Field>
					<Field id="timeline-to" label="To" error={error('to')}>
						{#snippet children(control)}
							<Input {...control} type="date" name="to" value={data.filter.to} required />
						{/snippet}
					</Field>
				</div>
				<fieldset class="m-0 min-w-0 border-0 p-0">
					<legend
						class="mb-2 p-0 text-xs font-semibold tracking-[0.06em] text-muted-foreground uppercase"
					>
						Show
					</legend>
					<div class="flex flex-wrap gap-2">
						{#each TIMELINE_KINDS as kind (kind)}
							{@const Icon = TIMELINE_VISUAL[kind].icon}
							<label
								class="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm border bg-card px-3.5 text-sm font-medium has-checked:border-primary has-checked:bg-accent has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
							>
								<input
									type="checkbox"
									name="types"
									value={TIMELINE_TYPE[kind]}
									checked={data.filter.narrowed && data.filter.kinds.includes(kind)}
									class="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
								/>
								<CheckIcon
									aria-hidden="true"
									class="hidden size-3.5 text-primary peer-checked:block"
								/>
								<Icon aria-hidden="true" class="size-4" />
								{TIMELINE_LABEL[kind]}
							</label>
						{/each}
					</div>
				</fieldset>
				<Button type="submit" variant="outline" class="self-start">Show</Button>
			</form>
		</details>
	</div>

	<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
		{#if timers.length > 0}
			<section aria-labelledby="running-heading" class="flex flex-col gap-2.5">
				<h2 id="running-heading" class={SECTION_HEADING}>Running now</h2>
				<ul class="flex flex-col gap-2.5">
					{#each timers as timer (timer.kind)}
						<RunningTimer
							{timer}
							zone={data.kid.timeZone}
							kidId={data.kid.id}
							{now}
							actions={home}
						/>
					{/each}
				</ul>
			</section>
		{/if}
		{#if data.error?.field === 'cursor'}
			<Alert.Root variant="destructive" role="alert">{data.error.message}</Alert.Root>
			<a href="{path}?{data.newest}" class="inline-flex min-h-12 items-center self-start underline">
				Back to newest
			</a>
		{:else if !data.error}
			{#if data.days.length === 0}
				<Card.Root class="items-start gap-2 border-dashed px-[22px] py-[22px]">
					<p class="text-[17px] font-semibold">Nothing logged in this range</p>
					<p class="text-[13.5px] leading-normal text-muted-foreground">
						Entries from every tracker appear here, newest first, grouped by day.
					</p>
					<Button href={home} variant="outline">Log something</Button>
				</Card.Root>
			{:else}
				<div class="flex flex-col gap-5">
					{#each data.days as day (day.date)}
						<section aria-labelledby="day-{day.date}" class="flex flex-col gap-2">
							<div>
								<h2 id="day-{day.date}" class="text-base font-semibold">
									{dayHeading(day.date, now, data.kid.timeZone)}
								</h2>
								{#if day.totals.length > 0}
									<ul
										aria-label="Totals"
										class="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] text-muted-foreground"
									>
										{#each day.totals as row (row.label)}
											<li>{row.label} {row.value}</li>
										{/each}
									</ul>
								{/if}
							</div>
							<ul aria-label="Entries" class="flex flex-col gap-1.5">
								{#each day.items as item (item.entry.id)}
									<TimelineRow
										{item}
										kidId={data.kid.id}
										zone={data.kid.timeZone}
										units={data.units}
									/>
								{/each}
							</ul>
						</section>
					{/each}
				</div>
			{/if}

			{#if data.older || data.newest}
				<div class="flex flex-wrap items-center gap-x-6">
					{#if data.older}
						<Button href="{path}?{data.older}" rel="next" variant="outline" class="px-5"
							>Older</Button
						>
					{/if}
					{#if data.newest}
						<a
							href="{path}?{data.newest}"
							class="inline-flex min-h-12 items-center text-sm underline">Back to newest</a
						>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</div>
