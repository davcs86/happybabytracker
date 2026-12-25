<script lang="ts">
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { Progress } from '@hom3lab/tenant-kit-ui';
	import { formatAgo } from '#lib/format.js';
	import type { TodayRow } from '#lib/today.js';

	let { rows, now }: { rows: TodayRow[]; now: Date } = $props();

	const figures = $derived(rows.filter((r) => r.progress === undefined));
	// The last of an odd number of figures has the row to itself.
	const alone = $derived(figures.length % 2 === 1 ? figures.at(-1) : undefined);
</script>

{#if rows.length > 0}
	<section aria-labelledby="today-heading" class="flex flex-col gap-2.5">
		<h2 id="today-heading" class={SECTION_HEADING}>Today</h2>
		<dl class="grid grid-cols-2 overflow-hidden rounded-xl border bg-card">
			{#each rows as row (row.label)}
				{#if row.progress !== undefined}
					{@const id = `today-${row.label.toLowerCase().replaceAll(' ', '-')}`}
					<div
						class="col-span-2 -mr-px -mb-px grid grid-cols-[1fr_auto] items-baseline gap-x-2 border-r border-b p-3"
					>
						<dt {id} class="text-xs text-muted-foreground">{row.label}</dt>
						<dd class="text-sm text-muted-foreground tabular-nums">{row.value}</dd>
						<dd class="col-span-2 mt-2">
							<Progress
								value={row.progress}
								aria-labelledby={id}
								aria-valuetext={row.value}
								class="h-2"
							/>
						</dd>
					</div>
				{:else}
					<div class={['-mr-px -mb-px border-r border-b p-3', row === alone && 'col-span-2']}>
						<dt class="text-xs text-muted-foreground">{row.label}</dt>
						<dd class="mt-0.5 text-lg font-semibold [overflow-wrap:anywhere]">
							{row.value}
							{#if row.lastAt}
								<span class="block text-xs font-normal text-muted-foreground"
									>Last: {formatAgo(row.lastAt, now)}</span
								>
							{/if}
						</dd>
					</div>
				{/if}
			{/each}
		</dl>
	</section>
{/if}
