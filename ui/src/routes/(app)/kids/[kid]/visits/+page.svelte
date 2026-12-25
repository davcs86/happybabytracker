<script lang="ts">
	import { resolve } from '$app/paths';
	import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
	import ModuleOff from '#lib/components/ModuleOff.svelte';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { Alert, Badge, Button, EmptyState, PageHeader } from '@hom3lab/tenant-kit-ui';
	import { VISIT_KIND_LABEL, VISIT_STATUS_LABEL } from '#lib/constants.js';
	import { when } from '#lib/dates.js';
	import { visitNewPath, visitPath } from '#lib/paths.js';
	import type { VisitRow } from '#lib/types.js';
	import { MINUTE, ticking } from '#lib/now.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const clock = ticking(() => data.now, MINUTE);
	const zone = $derived(data.kid.timeZone);
	const path = $derived(resolve('/(app)/kids/[kid]/visits', { kid: data.kid.id }));
	const empty = $derived(
		!data.paged && !data.cursorError && data.upcoming.length === 0 && data.past.length === 0
	);
</script>

<svelte:head>
	<title>Medical visits · {data.kid.name} · {PRODUCT}</title>
</svelte:head>

{#snippet addVisit()}
	<Button href={visitNewPath(data.kid.id)} data-drawer="Add a visit" variant="outline" class="px-5">
		Add a visit
	</Button>
{/snippet}

{#snippet rows(visits: VisitRow[], label: string)}
	<ul aria-label={label} class="flex flex-col gap-2.5">
		{#each visits as visit (visit.id)}
			<li>
				<!-- eslint-disable svelte/no-navigation-without-resolve -- the visit page's path helper, absolute like the other links to pages without JavaScript -->
				<a
					href={visitPath(data.kid.id, visit.id)}
					class="flex min-h-[60px] items-center gap-3 rounded-xl border bg-card px-3 py-2 hover:bg-accent"
				>
					<span class="tracker-chip tracker-visit"
						><StethoscopeIcon aria-hidden="true" class="size-[18px]" /></span
					>
					<div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
						<div class="min-w-0 grow basis-24 [overflow-wrap:anywhere]">
							<h3 class="text-[15px] font-semibold">{VISIT_KIND_LABEL[visit.kind]}</h3>
							<p class="text-[13.5px] text-muted-foreground">
								{when(visit.startsAt, clock.now, zone)}
							</p>
							{#if visit.provider}<p class="text-[13.5px] text-muted-foreground">
									{visit.provider}
								</p>{/if}
						</div>
						{#if visit.status === 'cancelled'}<Badge>{VISIT_STATUS_LABEL.cancelled}</Badge>{/if}
					</div>
				</a>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</li>
		{/each}
	</ul>
{/snippet}

<div
	class="flex max-w-[720px] flex-col gap-[18px] xl:mx-auto xl:grid xl:w-[920px] xl:max-w-none xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6"
>
	<PageHeader
		title="Medical visits"
		description="Times are in {zone}"
		class="{data.visitsOff || empty ? 'mt-5' : 'mt-3.5'} mb-0 xl:col-span-2"
		actions={data.visitsOff || empty ? undefined : addVisit}
	/>

	{#if data.visitsOff}
		<ModuleOff module="Medical visits" kept="Visits" kid={data.kid} />
	{:else if empty}
		<EmptyState
			title="No visits yet"
			description="Add an appointment before you go. After it, add your notes and what was measured, given or prescribed."
			class="xl:col-span-2"
		>
			{@render addVisit()}
		</EmptyState>
	{:else}
		<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
			{#if !data.paged && data.upcoming.length > 0}
				<section aria-labelledby="upcoming-heading" class="flex flex-col gap-2.5">
					<h2 id="upcoming-heading" class={SECTION_HEADING}>
						{VISIT_STATUS_LABEL.upcoming}
					</h2>
					{@render rows(data.upcoming, VISIT_STATUS_LABEL.upcoming)}
				</section>
			{/if}
		</div>
		<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
			{#if data.past.length > 0 || data.paged || data.cursorError}
				<section aria-labelledby="past-heading" class="flex flex-col gap-2.5">
					<h2 id="past-heading" class={SECTION_HEADING}>{VISIT_STATUS_LABEL.past}</h2>
					{#if data.cursorError}<Alert.Root variant="destructive" role="alert">
							{data.cursorError}
						</Alert.Root>{/if}
					{#if data.past.length > 0}{@render rows(data.past, VISIT_STATUS_LABEL.past)}{/if}
					<div class="flex flex-wrap items-center gap-3">
						{#if data.older}
							<Button
								href="{path}?cursor={encodeURIComponent(data.older)}"
								rel="next"
								variant="outline"
								class="px-5">Older</Button
							>
						{/if}
						{#if data.paged}
							<a href={path} class="inline-flex min-h-12 items-center text-sm underline"
								>Back to newest</a
							>
						{/if}
					</div>
				</section>
			{/if}
		</div>
	{/if}
</div>
