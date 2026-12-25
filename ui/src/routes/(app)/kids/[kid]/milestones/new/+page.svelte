<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fieldErrors } from '#lib/components/field.js';
	import MilestoneFields from '#lib/components/milestones/MilestoneFields.svelte';
	import { Alert, Button, FormCancel, FormFrame, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { saved } from '#lib/saved.svelte.js';
	import { milestoneEntryPath } from '#lib/paths.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The undo runs after this sheet has closed, so it keeps the kid rather than reading the page.
	// svelte-ignore state_referenced_locally
	const kidId = data.kid.id;

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	// The item has no input of its own: its refusal shows on the form, like a conflict.
	const top = $derived(error('item') ?? (form?.field ? null : form?.message));
	const refused = $derived(form?.field != null && form.field !== 'item');
	const embed = isEmbed();
	const milestones = $derived(resolve('/(app)/kids/[kid]/milestones', { kid: data.kid.id }));
	// The item stays in the action's query, so a refused save without JavaScript still names it.
	const action = $derived(data.item ? `?/save&item=${data.item.id}` : '?/save');
</script>

<FormFrame
	documentTitle="{data.item ? 'Mark as reached' : 'Add a milestone'} · {data.kid.name} · {PRODUCT}"
>
	{#snippet chrome()}
		<a href={milestones} class="inline-flex min-h-11 items-center gap-1.5 text-sm underline"
			><span aria-hidden="true">‹</span>Milestones for {data.kid.name}</a
		>
		<h1 class="mt-2">{data.item ? 'Mark as reached' : 'Add a milestone'}</h1>
	{/snippet}
	{#if data.item}
		<p class="mt-[18px] text-[15px] [overflow-wrap:anywhere]">{data.item.text}</p>
	{/if}
	<form
		method="POST"
		{action}
		class={[
			'flex flex-col gap-3.5',
			!embed &&
				'mt-[18px] xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:gap-x-6 xl:gap-y-[18px]'
		]}
		novalidate
		use:enhance={saved('Milestone saved', {
			undo: () => (to) => ({
				action: `${milestoneEntryPath(kidId, new URL(to, location.href).hash.slice(1))}?/delete`,
				undone: 'Milestone removed'
			})
		})}
	>
		<input type="hidden" name="idempotency-key" value={form?.key ?? data.key} />
		{#if top}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">{top}</Alert.Root>
		{:else if refused}
			<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">
				Check the fields with a message.
			</Alert.Root>
		{/if}
		{#if data.item}
			<input type="hidden" name="item" value={data.item.id} />
		{/if}
		<MilestoneFields
			{values}
			{error}
			custom={!data.item}
			birthDate={data.kid.birthDate}
			today={data.today}
		/>
		<div class="flex gap-2">
			<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
			<FormCancel href={milestones} size="default" class="" />
		</div>
	</form>
</FormFrame>
