<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { Button, toast } from '@hom3lab/tenant-kit-ui';
	import { signedOut } from '#lib/drawer.js';
	import { vaccineDismissPath, vaccineNewPath, vaccinesPath } from '#lib/paths.js';
	import type { VaccineCatalogue, VaccineGroup } from '#lib/types.js';
	import {
		cardAntigens,
		groupTitle,
		isOpen,
		recordTitle,
		vaccineCards,
		vaccineDate,
		visitKey,
		windowLabel
	} from '#lib/vaccines.js';

	let {
		group,
		kidId,
		catalogue,
		guardian,
		open
	}: {
		group: VaccineGroup;
		kidId: string;
		catalogue: VaccineCatalogue;
		guardian: boolean;
		open: boolean;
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

	const undoDismissal: SubmitFunction =
		() =>
		async ({ result, update }) => {
			if (result.type !== 'redirect' || signedOut(result)) return update({ reset: false });
			// The toast says it here, not the status line of the redirect's address.
			await goto(vaccinesPath(kidId), { replace: true, reset: false, refreshAll: true });
			toast.dismiss();
			toast('Dismissal undone');
		};
</script>

<section aria-labelledby={headingId}>
	<details {open} class="group overflow-hidden rounded-2xl border bg-card">
		<summary
			class="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3.5 [&::-webkit-details-marker]:hidden"
		>
			<h2
				id={headingId}
				class="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1 text-base font-semibold [overflow-wrap:anywhere]"
			>
				<span>{title}</span>
				<StatusBadge status={group.status} />
			</h2>
			<ChevronDownIcon
				aria-hidden="true"
				class="size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform"
			/>
		</summary>
		<div class="flex flex-col gap-2 px-3 pb-3">
			<ul class="flex flex-col gap-2">
				{#each cards as card (card.lines[0].id)}
					{@const line = card.lines[0]}
					{@const lines = card.lines.map((l) => l.id)}
					{@const notes = [...new Set(card.lines.map((l) => l.note).filter(Boolean))]}
					<li
						aria-labelledby="vline-{line.id}-name vline-{line.id}-status"
						class="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-background p-3"
					>
						<div class="flex items-start justify-between gap-2">
							<span
								id="vline-{line.id}-name"
								class="min-w-0 text-[15px] font-semibold [overflow-wrap:anywhere]">{card.title}</span
							>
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
										><span class="sr-only">Edit {card.title}, </span>Given {vaccineDate(
											line.givenOn
										)}</a
									>
								{:else}
									Given {vaccineDate(line.givenOn)}
								{/if}
							</p>
						{:else if line.dismissal}
							<div class="flex items-center gap-2">
								<p class="flex-1 text-[13px] text-muted-foreground">
									{DISMISSED_TEXT[line.dismissal.reason]}
								</p>
								{#if guardian}
									<form method="POST" action="?/undoDismiss" use:enhance={undoDismissal}>
										<input type="hidden" name="line" value={lines.join(',')} />
										<Button type="submit" variant="outline"
											>Undo<span class="sr-only"> dismissal of {card.title}</span></Button
										>
									</form>
								{/if}
							</div>
						{:else}
							<div class="flex items-center gap-2">
								<p class="flex-1 text-[12.5px] leading-[1.4] text-muted-foreground">
									{windowLabel(card.lines.find((l) => l.kind === 'routine') ?? line)}
								</p>
								{#if guardian}
									<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the query has no resolve() form, and the link keeps an absolute path -->
									<Button
										href={vaccineDismissPath(kidId, lines)}
										data-drawer="Dismiss vaccine"
										variant="outline">Dismiss<span class="sr-only"> {card.title}</span></Button
									>
								{/if}
							</div>
						{/if}
						{#if notes.length > 0}
							<details class="group/note text-[13px]">
								<summary
									class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2.5 [&::-webkit-details-marker]:hidden"
									><span>Note<span class="sr-only"> on {card.title}</span></span>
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
				{/each}
			</ul>
			{#if canRecord}
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the query has no resolve() form, and the link keeps an absolute path -->
				<Button
					href={vaccineNewPath(kidId, visitKey(group))}
					data-drawer={recordTitle(group)}
					variant="outline"
					class="w-full">{recordTitle(group)}</Button
				>
			{/if}
		</div>
	</details>
</section>
