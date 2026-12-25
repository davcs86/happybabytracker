<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { fieldErrors } from '#lib/components/field.js';
	import MeasurementFields from '#lib/components/growth/MeasurementFields.svelte';
	import { saved } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	const embed = isEmbed();
	const growth = $derived(resolve('/(app)/kids/[kid]/growth', { kid: data.kid.id }));
</script>

<FormFrame documentTitle="Add a measurement · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={growth} class="inline-flex min-h-11 items-center gap-1 text-sm underline"
			><span aria-hidden="true">‹</span>Growth for {data.kid.name}</a
		>
		<h1 class="mt-1">Add a measurement</h1>
	{/snippet}
	<form
		method="POST"
		action="?/save"
		class="flex flex-col gap-[18px] {embed
			? ''
			: 'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6'}"
		novalidate
		use:enhance={saved('Measurement added')}
	>
		<input type="hidden" name="idempotency-key" value={form?.key ?? data.key} />
		{#if form?.field}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{:else if form?.message}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				{form.message}
			</Alert.Root>
		{/if}
		<MeasurementFields {values} {error} birthDate={data.kid.birthDate} today={data.today} />
		<div class="flex flex-wrap gap-2">
			<Button type="submit" size="lg" class="flex-1">Save</Button>
			<FormCancel href={growth} />
		</div>
	</form>
</FormFrame>
