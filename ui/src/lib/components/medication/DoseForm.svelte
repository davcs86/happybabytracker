<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack, type Snippet } from 'svelte';
	import Field from '#lib/components/entry/Field.svelte';
	import { savedHere, sheetOpen } from '#lib/drawer.js';
	import { doseEntryPath, loggedDose, medicationPath } from '#lib/paths.js';
	import { Button, Input } from '@hom3lab/tenant-kit-ui';

	// value is what a refused submit sent back; error belongs to this course alone.
	let {
		id,
		name,
		value = '',
		error = null,
		actions
	}: {
		id: string;
		name: string;
		value?: string;
		error?: string | null;
		actions?: Snippet;
	} = $props();

	// The field is the person's once it is shown: no answer writes into it but the one that logged what it holds.
	let amount = $state(untrack(() => value));
	let sending = $state(false);
	// The list's course filter, sent back so the redirect keeps it.
	const filter = $derived(page.url.searchParams.get('medication'));
	const logDose: SubmitFunction = ({ formData }) => {
		sending = true;
		const kid = page.params.kid!;
		return async ({ result, update }) => {
			try {
				const dose = result.type === 'redirect' ? loggedDose(new URL(result.location, page.url.href)) : null;
				if (!dose) return await update({ reset: false });
				if (amount === formData.get('amount')) amount = '';
				savedHere('Dose logged', { action: `${doseEntryPath(kid, dose)}?/delete`, fields: {} });
				// The answer moves nobody: on another page, or under a sheet, only the data is reloaded.
				if (page.url.pathname !== medicationPath(kid) || sheetOpen()) return await refreshAll();
				// Without the id of a dose logged before the script ran, whose line is about that dose.
				const address = new URL(page.url.href);
				address.searchParams.delete('logged');
				await goto(address, { replace: true, reset: false, refreshAll: true });
			} finally {
				sending = false;
			}
		};
	};
</script>

<form
	method="POST"
	action="?/log"
	class="flex flex-col gap-3"
	aria-label="Log a dose of {name}"
	novalidate
	use:enhance={logDose}
>
	<input type="hidden" name="medication" value={id} />
	{#if filter}<input type="hidden" name="filter" value={filter} />{/if}
	<Field id="dose-amount-{id}" label="Amount (optional)" {error}>
		{#snippet children(control)}
			<Input {...control} name="amount" autocomplete="off" bind:value={amount} />
		{/snippet}
	</Field>
	<div class="flex flex-wrap items-center gap-2">
		<!-- No fade: re-enabled after its request, the button must be at full contrast at once. -->
		<Button type="submit" class="transition-none" disabled={sending}
			>Log dose now<span class="sr-only"> of {name}</span></Button
		>
		{@render actions?.()}
	</div>
</form>
