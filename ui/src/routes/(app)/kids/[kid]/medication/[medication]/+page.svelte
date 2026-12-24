<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import CourseFields from '#lib/components/medication/CourseFields.svelte';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import RecordedAtVisit from '#lib/components/visits/RecordedAtVisit.svelte';
	import { saved } from '#lib/saved.svelte.js';
	import { doseCountLabel } from '#lib/medication.js';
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
	<p class="text-[13.5px] [overflow-wrap:anywhere] text-muted-foreground">{data.course.name}</p>
	<p class="text-[13.5px] text-muted-foreground">Times are in {data.kid.timeZone}</p>
	<RecordedAtVisit kidId={data.kid.id} visitId={data.course.visitId} />
{/snippet}

<FormFrame
	class="flex flex-col gap-[18px]"
	documentTitle="Edit course · {data.kid.name} · {PRODUCT}"
>
	{#snippet chrome()}
		<div class="mt-5 flex flex-col gap-1.5">
			<h1>Edit course</h1>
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
		use:enhance={saved('Course saved', { edits: true })}
	>
		<CourseFields {values} {error} startHint="Leave blank to keep the current start" />
		{#each ['name', 'dose', 'schedule', 'start_at', 'end_on', 'active', 'note'] as const as k (k)}
			<input type="hidden" name="{k}_original" value={data.values[`${k}_original`]} />
		{/each}
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={medication} size="default" class="" />
		</div>
	</form>

	<DeleteReveal
		look="red"
		trigger="Delete this course"
		confirm="Yes, delete this course"
		message={del?.message}
		submit={saved('Course deleted')}
	>
		<p class="text-muted-foreground">
			This removes the course for everyone with access to {data.kid.name}.
		</p>
		<p class="text-muted-foreground">
			This also deletes the {doseCountLabel(data.course.doseCount)} logged for this course.
		</p>
	</DeleteReveal>
</FormFrame>
