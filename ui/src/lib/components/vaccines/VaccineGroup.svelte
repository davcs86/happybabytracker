<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import { dayHeading, inSentence } from '#lib/dates.js';
	import { vaccineDismissPath, vaccineNewPath } from '#lib/paths.js';
	import { pageForms } from '#lib/saved.svelte.js';
	import type { VaccineCatalogue, VaccineGroup } from '#lib/types.js';
	import {
		cardAntigens,
		groupTitle,
		isOpen,
		recordTitle,
		vaccineCards,
		visitKey,
		windowLabel,
		type VaccineCard
	} from '#lib/vaccines.js';

	let {
		group,
		kidId,
		catalogue,
		guardian,
		open,
		zone,
		now
	}: {
		group: VaccineGroup;
		kidId: string;
		catalogue: VaccineCatalogue;
		guardian: boolean;
		open: boolean;
		zone: string;
		now: number;
	} = $props();

	const DISMISSED_TEXT = {
		not_needed: 'Dismissed: not needed',
		given_unknown: 'Dismissed: given, date unknown'
	} as const;

	const title = $derived(groupTitle(group));
	const headingId = $derived(`vgroup-${group.fromDate}`);
	// Vaccines.dc.html: a visit that is still coming up has nothing to record.
	const canRecord = $derived(
		group.status !== 'upcoming' && group.lines.some((l) => isOpen(l.status))
	);
	const cards = $derived(vaccineCards(group.lines));
	const openCards = $derived(cards.filter((c) => isOpen(c.status)));
	// Beside an open dose, the given ones fold into one row; a visit with nothing open lists all.
	const folded = $derived(openCards.length > 0 ? cards.filter((c) => c.status === 'given') : []);
	const shown = $derived([
		...openCards,
		...cards.filter((c) => !openCards.includes(c) && !folded.includes(c))
	]);

	const forms = pageForms();
</script>

{#snippet row(card: VaccineCard)}
	{@const line = card.lines[0]}
	{@const lines = card.lines.map((l) => l.id)}
	{@const notes = [...new Set(card.lines.map((l) => l.note).filter(Boolean))]}
	<li
		aria-labelledby="vline-{line.id}-name vline-{line.id}-status"
		class="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-background p-3"
	>
		<div class="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
			<span
				id="vline-{line.id}-name"
				class="min-w-0 grow basis-24 text-[15px] font-semibold [overflow-wrap:anywhere]"
			>
				{card.title}
			</span>
			<StatusBadge status={card.status} id="vline-{line.id}-status" />
		</div>
		<p class="text-[13px] leading-normal [overflow-wrap:anywhere] text-muted-foreground">
			{cardAntigens(card, catalogue)}
		</p>
		{#if card.status === 'given' && line.givenOn}
			<p class="text-[13.5px]">
				{#if line.administration}
					<a
						href={resolve('/(app)/kids/[kid]/vaccines/[administration]', {
							kid: kidId,
							administration: line.administration
						})}
						data-drawer="Edit vaccination"
						class="inline-flex min-h-11 items-center underline"
					>
						<span class="sr-only">Edit {card.title}, </span>Given {inSentence(
							dayHeading(line.givenOn, now, zone)
						)}
					</a>
				{:else}
					Given {inSentence(dayHeading(line.givenOn, now, zone))}
				{/if}
			</p>
		{:else if line.dismissal}
			<SaveAlert told={forms.told(line.id)} />
			<div class="flex flex-wrap items-center gap-2">
				<p class="grow basis-32 text-[13px] text-muted-foreground">
					{DISMISSED_TEXT[line.dismissal.reason]}
				</p>
				{#if guardian}
					<form
						method="POST"
						action="?/undoDismiss"
						use:enhance={forms.stays({ said: 'Dismissal undone', at: line.id })}
					>
						<input type="hidden" name="line" value={lines.join(',')} />
						<Button type="submit" variant="outline">
							Undo<span class="sr-only"> dismissal of {card.title}</span>
						</Button>
					</form>
				{/if}
			</div>
		{:else}
			<div class="flex flex-wrap items-center gap-2">
				<p class="grow basis-32 text-[12.5px] leading-[1.4] text-muted-foreground">
					{windowLabel(card.lines.find((l) => l.kind === 'routine') ?? line, now, zone)}
				</p>
				{#if guardian}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the query has no resolve() form, and the link keeps an absolute path -->
					<Button
						href={vaccineDismissPath(kidId, lines)}
						data-drawer="Dismiss vaccine"
						variant="outline"
					>
						Dismiss<span class="sr-only"> {card.title}</span>
					</Button>
				{/if}
			</div>
		{/if}
		{#if notes.length > 0}
			<details class="group/note text-[13px]">
				<summary
					class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2.5 [&::-webkit-details-marker]:hidden"
				>
					<span>Note<span class="sr-only"> on {card.title}</span></span>
					<ChevronDownIcon
						aria-hidden="true"
						class="size-4 shrink-0 text-muted-foreground group-open/note:rotate-180 motion-safe:transition-transform"
					/>
				</summary>
				{#each notes as note (note)}
					<p class="pb-2 [overflow-wrap:anywhere]">{note}</p>
				{/each}
			</details>
		{/if}
	</li>
{/snippet}

<section aria-labelledby={headingId}>
	<details {open} class="group overflow-hidden rounded-2xl border bg-card">
		<summary
			class="grid min-h-14 cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-2.5 px-3.5 py-2.5 [overflow-wrap:anywhere] [&::-webkit-details-marker]:hidden"
		>
			<h2
				id={headingId}
				class="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-base font-semibold"
			>
				<span>{title}</span>
				<StatusBadge status={group.status} />
			</h2>
			{#if openCards.length > 0}
				<span class="mt-0.5 text-[13px] leading-normal text-muted-foreground">
					{[...new Set(openCards.map((c) => c.title))].join(', ')}
				</span>
			{/if}
			<ChevronDownIcon
				aria-hidden="true"
				class="col-start-2 row-start-1 size-4 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform {openCards.length >
				0
					? 'row-span-2'
					: ''}"
			/>
		</summary>
		<div class="flex flex-col gap-2 px-3 pb-3">
			<ul class="flex flex-col gap-2">
				{#each shown as card (card.lines[0].id)}{@render row(card)}{/each}
			</ul>
			{#if folded.length > 0}
				<details class="group/given">
					<summary
						class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2.5 rounded-lg border bg-background px-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden"
					>
						{folded.length} given
						<ChevronDownIcon
							aria-hidden="true"
							class="size-4 shrink-0 text-muted-foreground group-open/given:rotate-180 motion-safe:transition-transform"
						/>
					</summary>
					<ul class="flex flex-col gap-2 pt-2">
						{#each folded as card (card.lines[0].id)}{@render row(card)}{/each}
					</ul>
				</details>
			{/if}
			{#if canRecord}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the query has no resolve() form, and the link keeps an absolute path -->
				<Button
					href={vaccineNewPath(kidId, visitKey(group))}
					data-drawer={recordTitle(group)}
					variant="outline"
					class="w-full text-center whitespace-normal"
				>
					{recordTitle(group)}
				</Button>
			{/if}
		</div>
	</details>
</section>
