<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import PillIcon from '@lucide/svelte/icons/pill';
	import CourseCard from '#lib/components/medication/CourseCard.svelte';
	import ModuleOff from '#lib/components/ModuleOff.svelte';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { Alert, Button, EmptyState, PageHeader, UndoAlert } from '@hom3lab/tenant-kit-ui';
	import { courseCurrent } from '#lib/medication.js';
	import { when } from '#lib/dates.js';
	import { doseEntryPath, medicationNewPath } from '#lib/paths.js';
	import { MINUTE, ticking } from '#lib/now.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import { todayInOrUtc } from '#lib/time-zone.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const clock = ticking(() => data.now, MINUTE);
	const zone = $derived(data.kid.timeZone);
	const today = $derived(todayInOrUtc(zone, new Date(clock.now)));
	// A course with a missed dose comes first; the API's order otherwise.
	const current = $derived(
		data.courses
			.filter((c) => courseCurrent(c, today))
			.sort((a, b) => Number(!a.overdue) - Number(!b.overdue))
	);
	const rest = $derived(data.courses.filter((c) => !courseCurrent(c, today)));
	const nameOf = (id: string) => data.courses.find((c) => c.id === id)?.name ?? 'Medication';

	const failed = $derived(form?.form === 'log' ? form : null);
	// An amount refusal shows on its course; anything else (the course gone, the cap, the server) above the list.
	const topMessage = $derived(failed && failed.field !== 'amount' ? failed.message : null);
	const failureOf = (id: string) =>
		failed?.field === 'amount' && failed.values.medication === id ? failed : null;

	// Set once: a load of the page's data must not close what the reader opened.
	let restOpen = $state(untrack(() => rest.some((c) => failureOf(c.id))));
</script>

<svelte:head>
	<title>Medication · {data.kid.name} · {PRODUCT}</title>
</svelte:head>

{#snippet addCourse()}
	<Button
		href={medicationNewPath(data.kid.id)}
		data-drawer="Add a course"
		variant="outline"
		class="px-5"
	>
		Add a course
	</Button>
{/snippet}

<div
	class="flex max-w-[720px] flex-col gap-[18px] xl:mx-auto xl:grid xl:w-[920px] xl:max-w-none xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6"
>
	<!-- The word is one line of a phone at 200 % text; at 100 % the title is the kit's 30 px. -->
	<PageHeader
		title="Medication"
		description="Times are in {zone}"
		class="{data.medicationOff
			? 'mt-5'
			: 'mt-3.5'} mb-0 xl:col-span-2 [&_h1]:text-[length:min(var(--font-size-title),16vw)]"
		actions={data.medicationOff ? undefined : addCourse}
	/>

	{#if topMessage}
		<Alert.Root variant="destructive" role="alert" class="[overflow-wrap:anywhere] xl:col-span-2">
			{topMessage}
		</Alert.Root>
	{/if}

	{#if data.logged}
		<div class="xl:col-span-2">
			<UndoAlert message="Dose logged" action="{doseEntryPath(data.kid.id, data.logged)}?/delete" />
		</div>
	{/if}

	{#if data.medicationOff}
		<ModuleOff module="Medication" kept="Courses and doses" kid={data.kid} />
	{:else}
		<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
			<section aria-labelledby="courses-heading" class="flex flex-col gap-3">
				<h2 id="courses-heading" class={SECTION_HEADING}>Courses</h2>
				{#if data.courses.length === 0}
					<EmptyState
						title="No courses yet"
						description="Add a medicine with its dose and when to give it. A dose that is due shows here and on Home."
					/>
				{:else if current.length === 0}
					<EmptyState title="No active courses" />
				{/if}
				{#if current.length > 0}
					<ul class="flex flex-col gap-3">
						{#each current as course (course.id)}
							{@const failure = failureOf(course.id)}
							<CourseCard
								{course}
								kidId={data.kid.id}
								requestKey={data.key}
								{zone}
								now={clock.now}
								filtered={data.filter?.id === course.id}
								amount={failure?.values.amount}
								error={failure?.message}
							/>
						{/each}
					</ul>
				{/if}
				{#if rest.length > 0}
					<details class="group rounded-xl border bg-card" bind:open={restOpen}>
						<summary
							class="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3.5 [&::-webkit-details-marker]:hidden"
						>
							<span class="flex-1 text-[15px] font-semibold">
								Ended and inactive courses ({rest.length})
							</span>
							<ChevronDownIcon
								aria-hidden="true"
								class="size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform"
							/>
						</summary>
						<ul class="flex flex-col gap-3 px-3 pb-3">
							{#each rest as course (course.id)}
								{@const failure = failureOf(course.id)}
								<CourseCard
									{course}
									kidId={data.kid.id}
									requestKey={data.key}
									{zone}
									now={clock.now}
									filtered={data.filter?.id === course.id}
									amount={failure?.values.amount}
									error={failure?.message}
								/>
							{/each}
						</ul>
					</details>
				{/if}
			</section>
		</div>

		<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
			<section aria-labelledby="doses-heading" class="flex flex-col gap-2.5">
				<h2
					id="doses-heading"
					tabindex="-1"
					class="{SECTION_HEADING} scroll-mt-4 [overflow-wrap:anywhere] outline-none"
				>
					{data.filter ? `Doses of ${data.filter.name}` : 'Recent doses'}
				</h2>
				{#if data.filter}
					<a
						href={resolve('/(app)/kids/[kid]/medication', { kid: data.kid.id })}
						class="inline-flex min-h-11 items-center self-start text-sm underline">Show all doses</a
					>
				{/if}
				{#if data.doses.length === 0}
					<EmptyState title="No doses logged yet" />
				{:else}
					<ul class="flex flex-col gap-2.5">
						{#each data.doses as dose (dose.id)}
							{@const given = when(dose.givenAt, clock.now, zone)}
							<li>
								<!-- eslint-disable svelte/no-navigation-without-resolve -- the dose page's path helper, absolute like the other links to pages without JavaScript -->
								<a
									href={doseEntryPath(data.kid.id, dose.id)}
									data-drawer="Edit dose"
									aria-label="{nameOf(dose.medication)}, {given}{dose.amount
										? ` ${dose.amount}`
										: ''}{dose.note ? ` ${dose.note}` : ''}"
									class="grid min-h-15 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 rounded-xl border bg-card px-3 py-2 [overflow-wrap:anywhere]"
								>
									<span
										aria-hidden="true"
										class="row-span-3 grid size-10 shrink-0 place-items-center self-center rounded-xl bg-accent text-primary-ink"
									>
										<PillIcon class="size-5" />
									</span>
									<!-- The time goes under the name where large text leaves the name no room beside it. -->
									<span class="flex flex-wrap items-center gap-x-3">
										<span class="grow basis-24 text-[15px] font-semibold">
											{nameOf(dose.medication)}
										</span>
										<span class="text-sm text-muted-foreground">{given}</span>
									</span>
									{#if dose.amount}<span class="text-sm">{dose.amount}</span>{/if}
									{#if dose.note}
										<span class="text-[13.5px] text-muted-foreground">{dose.note}</span>
									{/if}
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		</div>
	{/if}
</div>
