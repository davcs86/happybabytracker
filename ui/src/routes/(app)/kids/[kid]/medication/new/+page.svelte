<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fieldErrors } from '#lib/components/field.js';
	import CourseFields from '#lib/components/medication/CourseFields.svelte';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { saved } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	const embed = isEmbed();
	const medication = $derived(resolve('/(app)/kids/[kid]/medication', { kid: data.kid.id }));
</script>

{#snippet info()}
	<p class="text-[13.5px] text-muted-foreground">Times are in {data.kid.timeZone}</p>
{/snippet}

<FormFrame
	class="flex flex-col gap-[18px]"
	documentTitle="Add a course · {data.kid.name} · {PRODUCT}"
>
	{#snippet chrome()}
		<div class="mt-5 flex flex-col gap-1.5">
			<h1>Add a course</h1>
			{@render info()}
		</div>
	{/snippet}
	{#if embed}
		<div class="flex flex-col gap-1.5">{@render info()}</div>
	{/if}
	{#if form?.message}
		<Alert.Root variant="destructive" role="alert" class="[overflow-wrap:anywhere]">
			{form.field ? 'Check the fields with a message.' : form.message}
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
		use:enhance={saved('Course added')}
	>
		<input type="hidden" name="idempotency-key" value={form?.key ?? data.key} />
		<CourseFields {values} {error} startHint="Leave blank to start now" />
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={medication} size="default" class="" />
		</div>
	</form>
</FormFrame>
