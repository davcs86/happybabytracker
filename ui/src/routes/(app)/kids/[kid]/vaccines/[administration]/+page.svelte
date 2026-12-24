<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import RecordedAtVisit from '#lib/components/visits/RecordedAtVisit.svelte';
	import { saved } from '#lib/saved.svelte.js';
	import DoseFields from '#lib/components/vaccines/DoseFields.svelte';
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
	const vaccines = $derived(resolve('/(app)/kids/[kid]/vaccines', { kid: data.kid.id }));
</script>

<FormFrame documentTitle="Edit vaccination · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={vaccines} class="inline-flex min-h-11 items-center gap-1.5 text-sm underline"
			><span aria-hidden="true">‹</span>Vaccines for {data.kid.name}</a
		>
		<h1 class="mt-2">Edit vaccination</h1>
	{/snippet}
	<RecordedAtVisit kidId={data.kid.id} visitId={data.visitId} />
	<form
		method="POST"
		action="?/save"
		class={[
			'flex flex-col gap-3.5',
			!embed &&
				'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6 xl:gap-y-[18px]'
		]}
		novalidate
		use:enhance={saved('Vaccination saved', { edits: true })}
	>
		{#if save && !save.field && save.message}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				{save.message}
			</Alert.Root>
		{:else if save?.field}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{/if}
		<DoseFields
			{values}
			{error}
			catalogue={data.catalogue}
			birthDate={data.kid.birthDate}
			today={data.today}
		/>
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={vaccines} size="default" class="" />
		</div>
	</form>

	<DeleteReveal
		look="grey"
		class="mt-[18px]"
		trigger="Delete this vaccination"
		confirm="Yes, delete this vaccination"
		message={del?.message}
		submit={saved('Vaccination deleted')}
	>
		<p>This removes the dose for everyone with access to {data.kid.name}.</p>
	</DeleteReveal>
</FormFrame>
