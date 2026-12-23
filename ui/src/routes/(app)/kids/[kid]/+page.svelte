<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { ERROR_CLASS } from '#lib/components/field.js';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import DueList from '#lib/components/DueList.svelte';
	import LatestList from '#lib/components/LatestList.svelte';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import QuickLog from '#lib/components/QuickLog.svelte';
	import RunningTimer, { END_TIMER, type Timer } from '#lib/components/RunningTimer.svelte';
	import TodaySummary from '#lib/components/TodaySummary.svelte';
	import { HOME_DUE_MAX } from '#lib/constants.js';
	import { dueLines } from '#lib/due.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// One clock for every "x ago" and running timer on the page.
	let now = $state(new Date());
	$effect(() => {
		const id = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(id);
	});

	const timers = $derived<Timer[]>([
		...(data.running.sleep ? [{ kind: 'sleep' as const, entry: data.running.sleep }] : []),
		...(data.running.nursing ? [{ kind: 'nursing' as const, entry: data.running.nursing }] : []),
		...(data.running.tummy ? [{ kind: 'tummy' as const, entry: data.running.tummy }] : [])
	]);
	const failed = (...names: string[]) => (form && names.includes(form.form) ? form : null);
	const messageFor = (kind: Timer['kind']) =>
		failed(END_TIMER[kind].form, ...(kind === 'nursing' ? ['switchSide'] : []))?.message ?? null;
	const overrunFor = (kind: Timer['kind']) => !!failed(END_TIMER[kind].form)?.overrun;
	const dueList = $derived(
		dueLines(data.due, HOME_DUE_MAX, data.kid.id, data.kid.timeZone, data.todayDate)
	);
</script>

<svelte:head>
	<title>{data.kid.name} · {PRODUCT}</title>
</svelte:head>

<!-- The header's child selector shows the name and the age; the page keeps its h1 for screen readers. -->
<h1 class="sr-only">{data.kid.name}</h1>
<div
	class="mt-5 flex flex-col gap-[22px] xl:mx-auto xl:grid xl:w-[920px] xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6 xl:gap-y-[22px]"
>
	<div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-[22px]">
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
							message={messageFor(timer.kind)}
							overrun={overrunFor(timer.kind)}
						/>
					{/each}
				</ul>
			</section>
		{/if}
		<QuickLog
			milestoneList={data.milestoneList}
			entries={data.quickLog}
			kidId={data.kid.id}
			{now}
			message={failed('startSleep', 'startTummy')?.message ?? null}
		/>
		<LatestList
			items={data.latest}
			kidId={data.kid.id}
			zone={data.kid.timeZone}
			units={data.units}
		/>
	</div>
	<div class="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-[22px]">
		<DueList lines={dueList} />
		<TodaySummary rows={data.today} {now} />
		{#if data.kid.role === 'guardian'}
			<p>
				<a
					href={resolve('/(app)/kids/new')}
					class="inline-flex min-h-11 items-center text-sm underline">Add a child</a
				>
			</p>
		{:else}
			<!-- Two steps without JavaScript: the button exists only inside the opened details.
			     A failure reopens it, so its message shows after a full-page POST too. -->
			<details class="group rounded-2xl border bg-card px-3.5" open={!!failed('leave')?.message}>
				<summary
					class="flex min-h-13 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden"
				>
					Leave this child
					<ChevronDownIcon
						aria-hidden="true"
						class="size-4 shrink-0 group-open:rotate-180 motion-safe:transition-transform"
					/>
				</summary>
				<form method="POST" action="?/leave" class="flex flex-col gap-3 pb-3.5" use:enhance>
					{#if failed('leave')?.message}
						<p class={ERROR_CLASS} role="alert">{failed('leave')?.message}</p>
					{/if}
					<p class="text-[13.5px] leading-normal text-muted-foreground">
						You will lose access to {data.kid.name}. A guardian has to add you again.
					</p>
					<Button type="submit" variant="destructive" class="px-5"
						>Yes, leave {data.kid.name}</Button
					>
				</form>
			</details>
		{/if}
	</div>
</div>
