<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { fieldErrors } from '#lib/components/field.js';
	import ProviderSearch from '#lib/components/visits/ProviderSearch.svelte';
	import VisitFields from '#lib/components/visits/VisitFields.svelte';
	import { orLooksUp, saved } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	const embed = isEmbed();
	const visits = $derived(resolve('/(app)/kids/[kid]/visits', { kid: data.kid.id }));
</script>

{#snippet info()}
	<p class="text-[13.5px] [overflow-wrap:anywhere] text-muted-foreground">
		Times are in {data.kid.timeZone}
	</p>
{/snippet}

<FormFrame
	class="flex flex-col gap-[18px]"
	documentTitle="Add a visit · {data.kid.name} · {PRODUCT}"
>
	{#snippet chrome()}
		<div class="mt-5 flex flex-col gap-1.5">
			<h1>Add a visit</h1>
			{@render info()}
		</div>
	{/snippet}
	{#if embed}
		<div class="flex flex-col gap-1.5">{@render info()}</div>
	{/if}
	<form
		method="POST"
		action="?/save"
		class={[
			'flex flex-col gap-[18px]',
			!embed && 'xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6'
		]}
		novalidate
		use:enhance={orLooksUp(saved('Visit added'))}
	>
		<input type="hidden" name="idempotency-key" value={form?.key ?? data.key} />
		{#if data.providerSearch}
			<!-- The first submit button: Enter in a visit field saves, as without the panel. -->
			<Button type="submit" formaction="?/save" class="sr-only" tabindex={-1} aria-hidden="true"
				>Save</Button
			>
		{/if}
		{#if form?.field}
			<Alert.Root variant="destructive" role="alert" class={embed ? '' : 'xl:col-span-2'}>
				Check the fields with a message.
			</Alert.Root>
		{:else if form?.message}
			<Alert.Root
				variant="destructive"
				role="alert"
				class="[overflow-wrap:anywhere] {embed ? '' : 'xl:col-span-2'}"
			>
				{form.message}
			</Alert.Root>
		{/if}
		<VisitFields {values} {error}>
			{#snippet search()}
				{#if data.providerSearch}<ProviderSearch panel={form?.providers} />{/if}
			{/snippet}
		</VisitFields>
		<!-- The panel can make the right column the taller one; the buttons keep their height. -->
		<div class="flex gap-2 {embed ? '' : 'xl:self-start'}">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={visits} size="default" class="" />
		</div>
	</form>
</FormFrame>
