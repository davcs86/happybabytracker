<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import RecordedAtVisit from '#lib/components/visits/RecordedAtVisit.svelte';
	import MeasurementFields from '#lib/components/growth/MeasurementFields.svelte';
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
	const growth = $derived(resolve('/(app)/kids/[kid]/growth', { kid: data.kid.id }));
</script>

<FormFrame documentTitle="Edit measurement · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={growth} class="inline-flex min-h-11 items-center gap-1 text-sm underline"
			><span aria-hidden="true">‹</span>Growth for {data.kid.name}</a
		>
		<h1 class="mt-1">Edit measurement</h1>
	{/snippet}
	<RecordedAtVisit kidId={data.kid.id} visitId={data.visitId} />
	<form
		method="POST"
		action="?/save"
		class="flex flex-col gap-[18px] {embed
			? ''
			: 'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6'}"
		novalidate
		use:enhance={saved('Measurement saved', { edits: true })}
	>
		{#if save?.field}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{:else if save?.message}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				{save.message}
			</Alert.Root>
		{/if}
		<MeasurementFields {values} {error} birthDate={data.kid.birthDate} today={data.today} edit />
		<div class="flex gap-2">
			<Button type="submit" size="lg" class="flex-1">Save</Button>
			<FormCancel href={growth} />
		</div>
	</form>

	<DeleteReveal
		look="grey"
		class="mt-[18px]"
		trigger="Delete this measurement"
		confirm="Yes, delete this measurement"
		message={del?.message}
		submit={saved('Measurement deleted')}
	>
		<p>This removes the measurement for everyone with access to {data.kid.name}.</p>
	</DeleteReveal>
</FormFrame>
