<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import MilestoneFields from '#lib/components/milestones/MilestoneFields.svelte';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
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
	const top = $derived(error('item') ?? (save?.field ? null : save?.message));
	const refused = $derived(save?.field != null && save.field !== 'item');
	const embed = isEmbed();
	const milestones = $derived(resolve('/(app)/kids/[kid]/milestones', { kid: data.kid.id }));
	// A list item's delete is an undo: the item goes back to its list.
	const words = $derived(
		data.custom
			? {
					summary: 'Delete this milestone',
					body: 'This removes the milestone',
					confirm: 'Yes, delete this milestone'
				}
			: { summary: 'Undo reached', body: 'This removes the date', confirm: 'Yes, undo reached' }
	);
</script>

<FormFrame documentTitle="Edit milestone · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={milestones} class="inline-flex min-h-11 items-center gap-1.5 text-sm underline"
			><span aria-hidden="true">‹</span>Milestones for {data.kid.name}</a
		>
		<h1 class="mt-2">Edit milestone</h1>
	{/snippet}
	{#if !data.custom}
		<p class="mt-[18px] text-[15px] [overflow-wrap:anywhere]">{data.text}</p>
	{/if}
	<form
		method="POST"
		action="?/save"
		class={[
			'flex flex-col gap-3.5',
			!embed &&
				'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6 xl:gap-y-[18px]'
		]}
		novalidate
		use:enhance={saved('Milestone saved', { edits: true })}
	>
		{#if top}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">{top}</Alert.Root>
		{:else if refused}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{/if}
		<MilestoneFields
			{values}
			{error}
			custom={data.custom}
			birthDate={data.kid.birthDate}
			today={data.today}
		/>
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={milestones} size="default" class="" />
		</div>
	</form>

	<DeleteReveal
		look="card"
		class="mt-[18px] xl:w-[448px]"
		trigger={words.summary}
		confirm={words.confirm}
		message={del?.message}
		submit={saved('Milestone removed', {
			undo: () => ({
				action: `/kids/${data.kid.id}/milestones/new?/save`,
				fields: {
					...(data.item ? { item: data.item } : { text: data.text }),
					reached_on: data.values.reached_on ?? '',
					note: data.values.note ?? ''
				},
				undone: 'Milestone restored'
			})
		})}
	>
		<p>{words.body} for everyone with access to {data.kid.name}.</p>
	</DeleteReveal>
</FormFrame>
