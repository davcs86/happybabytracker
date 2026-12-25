<script lang="ts">
	import { enhance } from '$app/forms';
	import { MediaQuery } from 'svelte/reactivity';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { SECTION_HEADING } from '#lib/components/home.js';
	import { Alert, Badge, Button } from '@hom3lab/tenant-kit-ui';
	import { CHOICE_CLASS, LEGEND_CLASS } from '#lib/components/field.js';
	import { VISIT_KIND_LABEL, VISIT_STATUS_LABEL } from '#lib/constants.js';
	import { dayHeading, when } from '#lib/dates.js';
	import {
		growthEntryPath,
		medicationEntryPath,
		vaccinesPath,
		visitCalendarPath,
		visitPath,
		visitEditPath,
		visitOutcomePath
	} from '#lib/paths.js';
	import { hasOutcome, visitRecordLines } from '#lib/visits.js';
	import { MINUTE, ticking } from '#lib/now.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import { pageForms } from '#lib/saved.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const clock = ticking(() => data.now, MINUTE);
	const visit = $derived(data.visit);
	const zone = $derived(data.kid.timeZone);
	const label = $derived(VISIT_KIND_LABEL[visit.kind]);
	const where = $derived([visit.provider, visit.location].filter(Boolean).join(' · '));
	const outcome = $derived(hasOutcome(visit));
	// The keyboard's order is the page's: notes before the buttons, but the left column first on a wide screen.
	const wide = new MediaQuery('min-width: 1280px');
	const records = $derived([
		...visit.linked.growth.map((g) => ({
			id: g.id,
			module: 'Growth',
			detail: dayHeading(g.measuredOn, clock.now, zone),
			href: growthEntryPath(data.kid.id, g.id),
			drawer: 'Edit measurement'
		})),
		...visit.linked.vaccinations.map((a) => ({
			id: a.id,
			module: 'Vaccines',
			detail: dayHeading(a.givenOn, clock.now, zone),
			href: `${vaccinesPath(data.kid.id)}/${a.id}`,
			drawer: 'Edit vaccination'
		})),
		...visit.linked.medications.map((m) => ({
			id: m.id,
			module: 'Medication',
			detail: m.name,
			href: medicationEntryPath(data.kid.id, m.id),
			drawer: 'Edit course'
		}))
	]);

	const consequences = $derived(visitRecordLines(visit.linked));
	const del = $derived(form?.form === 'delete' ? form : null);
	const CALENDAR = [
		['generic', 'Without details', 'Shows only “Medical visit”'],
		['full', 'With details', 'Includes the child’s name, the doctor, the place and the reason']
	] as const;

	const forms = pageForms();
</script>

<svelte:head>
	<title>{label} · {data.kid.name} · {PRODUCT}</title>
</svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- path helpers, absolute like the other links to pages without JavaScript -->
<div
	class="flex max-w-[720px] flex-col gap-[18px] xl:mx-auto xl:grid xl:w-[920px] xl:max-w-none xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6"
>
	<div class="mt-5 flex flex-col gap-1.5 xl:col-span-2">
		<div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
			<h1>{label}</h1>
			<Badge>{VISIT_STATUS_LABEL[visit.status]}</Badge>
		</div>
		<p class="text-[15px]">
			{when(visit.startsAt, clock.now, zone)} · {visit.durationMin} min
		</p>
		{#if where}<p class="text-[15px] [overflow-wrap:anywhere]">{where}</p>{/if}
		{#if visit.note}<p class="text-[15px] [overflow-wrap:anywhere]">Reason: {visit.note}</p>{/if}
		<p class="text-[13.5px] [overflow-wrap:anywhere] text-muted-foreground">Times are in {zone}</p>
	</div>

	{#snippet afterVisit()}
		<div class="contents xl:col-start-2 xl:row-start-2 xl:flex xl:flex-col xl:gap-[18px]">
			{#if visit.outcomeNotes}
				<section aria-labelledby="after-heading" class="flex flex-col gap-2.5">
					<h2 id="after-heading" class={SECTION_HEADING}>After the visit</h2>
					<p class="text-[15px] [overflow-wrap:anywhere] whitespace-pre-line">
						{visit.outcomeNotes}
					</p>
				</section>
			{/if}
			{#if records.length > 0}
				<section aria-labelledby="recorded-heading" class="flex flex-col gap-2.5">
					<h2 id="recorded-heading" class={SECTION_HEADING}>Recorded at this visit</h2>
					<ul class="flex flex-col gap-2.5">
						{#each records as record (record.id)}
							<li>
								<a
									href={record.href}
									data-drawer={record.drawer}
									class="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2 hover:bg-accent"
								>
									<span class="text-[15px] font-semibold">{record.module}</span>
									<span
										class="min-w-0 flex-1 text-[13.5px] [overflow-wrap:anywhere] text-muted-foreground"
									>
										{record.detail}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		</div>
	{/snippet}

	{#if outcome && !wide.current}{@render afterVisit()}{/if}

	<div class="contents xl:col-start-1 xl:row-start-2 xl:flex xl:flex-col xl:gap-[18px]">
		{#if form?.form === 'status' && form.message}
			<Alert.Root variant="destructive" role="alert" class="[overflow-wrap:anywhere]">
				{form.message}
			</Alert.Root>
		{/if}
		<SaveAlert told={forms.told()} />
		<div class="flex flex-wrap gap-2">
			<Button
				href={visitEditPath(data.kid.id, visit.id)}
				data-drawer="Edit visit"
				variant="outline"
				class="px-5">Edit visit</Button
			>
			{#if visit.status === 'cancelled'}
				<form
					method="POST"
					action="?/restore"
					use:enhance={forms.stays({ said: 'Visit restored', guarded: true })}
				>
					<Button type="submit" variant="outline" class="px-5">Restore visit</Button>
				</form>
			{:else if !outcome}
				<!-- The API refuses to cancel a visit with notes or records. -->
				<form
					method="POST"
					action="?/cancel"
					use:enhance={forms.stays({ said: 'Visit cancelled', guarded: true })}
				>
					<Button type="submit" variant="outline" class="px-5">Cancel visit</Button>
				</form>
			{/if}
		</div>
		{#if visit.status === 'past'}
			<a
				href={visitOutcomePath(data.kid.id, visit.id)}
				data-drawer="After the visit"
				class="inline-flex min-h-11 items-center self-start text-sm underline"
				>{outcome ? 'Add more from the visit' : 'Record the visit'}</a
			>
		{:else}
			<!-- A download, not a page: the router must leave it to the browser. -->
			<form
				method="GET"
				action={visitCalendarPath(data.kid.id, visit.id)}
				data-sveltekit-reload
				class="flex flex-col gap-2.5"
			>
				<fieldset role="radiogroup" aria-labelledby="calendar-legend" class="flex flex-col gap-1">
					<legend id="calendar-legend" class={LEGEND_CLASS}>Add to calendar</legend>
					{#each CALENDAR as [value, label, description] (value)}
						<div class="flex flex-col">
							<label class="flex min-h-11 items-center gap-3 text-[15px]">
								<input
									type="radio"
									name="detail"
									{value}
									checked={value === 'generic'}
									aria-describedby="calendar-{value}-description"
									class={CHOICE_CLASS}
								/>
								{label}
							</label>
							<p
								id="calendar-{value}-description"
								class="-mt-1.5 pb-1 pl-8 text-[13px] leading-snug text-muted-foreground"
							>
								{description}
							</p>
						</div>
					{/each}
				</fieldset>
				<Button type="submit" variant="outline" class="self-start px-5">Download .ics</Button>
			</form>
		{/if}

		<DeleteReveal
			trigger="Delete visit"
			confirm="Yes, delete this visit"
			message={del?.message}
			told={forms.told('delete')}
			submit={forms.follows('Visit deleted', { at: 'delete' })}
		>
			{#if consequences.length > 0}
				<p>This visit recorded:</p>
				<ul class="list-disc pl-5">
					{#each consequences as line (line)}<li>{line}</li>{/each}
				</ul>
				<!-- CSS shows the sentence while the box is unticked, so this works without JavaScript. -->
				<div class="group/linked flex flex-col">
					<label class="flex min-h-11 items-center gap-3 text-[15px]">
						<input
							type="checkbox"
							id="visit-delete-linked"
							name="linked"
							value="delete"
							checked
							class={CHOICE_CLASS}
						/>
						Also delete these records
					</label>
					<p
						class="hidden text-muted-foreground group-has-[#visit-delete-linked:not(:checked)]/linked:block"
					>
						The records stay in Growth, Vaccines and Medication.
					</p>
				</div>
			{:else}
				<p>This deletes the visit.</p>
			{/if}
		</DeleteReveal>
	</div>

	{#if outcome && wide.current}{@render afterVisit()}{/if}
</div>
<!-- eslint-enable svelte/no-navigation-without-resolve -->
