<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import Field from '#lib/components/entry/Field.svelte';
	import { Alert, Button, FormCancel, FormFrame, Input, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { saved } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const save = $derived(form?.form === 'save' ? form : null);
	const del = $derived(form?.form === 'delete' ? form : null);
	// The originals are the loaded ones, never the posted.
	const values = $derived({
		...data.values,
		...Object.fromEntries(
			Object.entries(save?.values ?? {}).filter(([name]) => !name.endsWith('_original'))
		)
	});
	const error = $derived(fieldErrors(save));
	const embed = isEmbed();
	const medication = $derived(resolve('/(app)/kids/[kid]/medication', { kid: data.kid.id }));
</script>

{#snippet info()}
	<p class="text-[13.5px] [overflow-wrap:anywhere] text-muted-foreground">
		Dose of {data.course.name}
	</p>
	<p class="text-[13.5px] text-muted-foreground">Times are in {data.kid.timeZone}</p>
{/snippet}

<FormFrame class="flex flex-col gap-[18px]" documentTitle="Edit dose · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<div class="mt-5 flex flex-col gap-1.5">
			<h1>Edit dose</h1>
			{@render info()}
		</div>
	{/snippet}
	{#if embed}
		<div class="flex flex-col gap-1.5">{@render info()}</div>
	{/if}
	{#if save?.message}
		<Alert.Root variant="destructive" role="alert" class="[overflow-wrap:anywhere]">
			{save.field ? 'Check the fields with a message.' : save.message}
		</Alert.Root>
	{/if}
	<form
		method="POST"
		action="?/save"
		class={[
			'flex flex-col gap-[18px]',
			!embed && 'xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6'
		]}
		novalidate
		use:enhance={saved('Dose saved', { edits: true })}
	>
		<div class="flex flex-col gap-3.5">
			<Field id="dose-given_at" label="Given at" error={error('given_at')}>
				{#snippet children(control)}
					<Input {...control} name="given_at" type="datetime-local" value={values.given_at} />
				{/snippet}
			</Field>
			<Field id="dose-amount" label="Amount" error={error('amount')}>
				{#snippet children(control)}
					<Input {...control} name="amount" autocomplete="off" value={values.amount} />
				{/snippet}
			</Field>
		</div>
		<div class="flex flex-col gap-3.5 xl:row-span-2">
			<Field id="dose-note" label="Note" error={error('note')}>
				{#snippet children(control)}
					<Input {...control} name="note" autocomplete="off" value={values.note} />
				{/snippet}
			</Field>
		</div>
		<input type="hidden" name="given_at_original" value={data.values.given_at_original} />
		<input type="hidden" name="amount_original" value={data.values.amount_original} />
		<input type="hidden" name="note_original" value={data.values.note_original} />
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={medication} size="default" class="" />
		</div>
	</form>

	<DeleteReveal
		look="red"
		trigger="Delete this dose"
		confirm="Yes, delete this dose"
		message={del?.message}
		submit={saved('Dose deleted')}
	>
		<p class="text-muted-foreground">
			This removes the dose for everyone with access to {data.kid.name}.
		</p>
	</DeleteReveal>
</FormFrame>
