<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { fieldErrors } from '#lib/components/field.js';
	import { saved } from '#lib/saved.svelte.js';
	import DoseFields from '#lib/components/vaccines/DoseFields.svelte';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	const embed = isEmbed();
	const vaccines = $derived(resolve('/(app)/kids/[kid]/vaccines', { kid: data.kid.id }));
</script>

<FormFrame documentTitle="{data.title} · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={vaccines} class="inline-flex min-h-11 items-center gap-1.5 text-sm underline">
			<span aria-hidden="true">‹</span>Vaccines for {data.kid.name}
		</a>
		<h1 class="mt-2">{data.title}</h1>
	{/snippet}
	<!-- The visit stays in the address, so a refused form without JavaScript is still that visit's. -->
	<form
		method="POST"
		action="?/save{data.visit ? `&visit=${data.visit}` : ''}"
		class={[
			'flex flex-col gap-3.5',
			!embed &&
				'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6 xl:gap-y-[18px]'
		]}
		novalidate
		use:enhance={saved('Vaccination recorded')}
	>
		<input type="hidden" name="idempotency-key" value={form?.key ?? data.key} />
		<!-- What the form listed when it was opened, also after a refusal: the API refuses the save once one has closed. -->
		<input type="hidden" name="open_lines" value={values.open_lines ?? ''} />
		{#if form && !form.field && form.message}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				{form.message}
			</Alert.Root>
		{:else if form?.field}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{/if}
		<DoseFields
			{values}
			{error}
			catalogue={data.catalogue}
			shots={data.shots}
			shotsTicked={data.visit !== null}
			fullForm={embed ? vaccines + '/new' : null}
			birthDate={data.kid.birthDate}
			today={data.today}
		/>
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={vaccines} size="default" class="" />
		</div>
	</form>
</FormFrame>
