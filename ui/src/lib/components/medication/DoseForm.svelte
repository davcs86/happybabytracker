<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { untrack, type Snippet } from 'svelte';
	import Field from '#lib/components/entry/Field.svelte';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { doseEntryPath, loggedDose, medicationPath } from '#lib/paths.js';
	import { pageForms, reload, sheetOpen } from '#lib/saved.svelte.js';
	import { Button, Input } from '@hom3lab/tenant-kit-ui';

	// value is what a refused submit sent back; error belongs to this course alone.
	let {
		id,
		name,
		requestKey,
		value = '',
		error = null,
		actions
	}: {
		id: string;
		name: string;
		requestKey: string;
		value?: string;
		error?: string | null;
		actions?: Snippet;
	} = $props();

	// The field is the person's once it is shown: no answer writes into it but the one that logged what it holds.
	let amount = $state(untrack(() => value));
	// The list's course filter, sent back so the redirect keeps it.
	const filter = $derived(page.url.searchParams.get('medication'));
	const forms = pageForms();
	const kid = page.params.kid!;
	const logDose = forms.stays({
		said: 'Dose logged',
		guarded: true,
		undo: () => (answer) => {
			const dose = loggedDose(new URL(answer.location, location.href));
			return dose ? { action: `${doseEntryPath(kid, dose)}?/delete` } : null;
		},
		done: (form) => {
			if (amount === form.get('amount')) amount = '';
		},
		again: () => {
			const address = new URL(page.url.href);
			const onList = address.pathname === medicationPath(kid) && !sheetOpen();
			if (!onList || !address.searchParams.has('logged')) return reload();
			// The id of a dose logged before the script ran, whose line is about that dose.
			address.searchParams.delete('logged');
			return goto(address, { replace: true, reset: false, refreshAll: true });
		}
	});
</script>

<form
	method="POST"
	action="?/log"
	class="flex flex-col gap-3"
	aria-label="Log a dose of {name}"
	novalidate
	use:enhance={logDose}
>
	<input type="hidden" name="idempotency-key" value={requestKey} />
	<input type="hidden" name="medication" value={id} />
	{#if filter}<input type="hidden" name="filter" value={filter} />{/if}
	<Field id="dose-amount-{id}" label="Amount (optional)" {error}>
		{#snippet children(control)}
			<Input {...control} name="amount" autocomplete="off" bind:value={amount} />
		{/snippet}
	</Field>
	<SaveAlert told={forms.told()} />
	<div class="flex flex-wrap items-center gap-2">
		<Button type="submit" class="max-w-full whitespace-normal">
			Log dose now<span class="sr-only"> of {name}</span>
		</Button>
		{@render actions?.()}
	</div>
</form>
