<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Alert, Button, FormCancel, FormFrame } from '@hom3lab/tenant-kit-ui';
	import { CHOICE_CLASS } from '#lib/components/field.js';
	import { saved } from '#lib/saved.svelte.js';
	import { vaccinesPath } from '#lib/paths.js';
	import { PRODUCT } from '#lib/product.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const vaccines = $derived(resolve('/(app)/kids/[kid]/vaccines', { kid: data.kid.id }));
	const REASONS = [
		['not_needed', 'Not needed'],
		['given_unknown', 'Given, date unknown']
	] as const;
</script>

<FormFrame documentTitle="Dismiss vaccine · {data.kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<a href={vaccines} class="inline-flex min-h-11 items-center gap-1.5 text-sm underline"
			><span aria-hidden="true">‹</span>Vaccines for {data.kid.name}</a
		>
		<h1 class="mt-2 mb-[18px]">Dismiss vaccine</h1>
	{/snippet}
	<!-- The line stays in the address, so a refused form without JavaScript finds its card again. -->
	<form
		method="POST"
		action="?/dismiss&line={data.line}"
		class="flex flex-col gap-3"
		use:enhance={saved('Dismissed', {
			undo: (posted) => ({
				action: `${vaccinesPath(data.kid.id)}?/undoDismiss`,
				fields: { line: String(posted.get('line')) },
				undone: 'Dismissal undone'
			})
		})}
	>
		{#if form?.message}
			<Alert.Root role="alert" variant="destructive">{form.message}</Alert.Root>
		{/if}
		<p class="text-[13.5px] leading-normal [overflow-wrap:anywhere] text-muted-foreground">
			{data.title} stays on the page as Dismissed and can be restored.
		</p>
		<p class="text-[13px] leading-normal [overflow-wrap:anywhere] text-muted-foreground">
			{data.antigens}
		</p>
		<input type="hidden" name="line" value={data.line} />
		<fieldset class="flex flex-col gap-2">
			<legend class="sr-only">Reason</legend>
			{#each REASONS as [value, label], i (value)}
				<label
					class="flex min-h-[52px] items-center gap-3 rounded-xl border px-3.5 text-[15px] font-semibold has-checked:border-[1.5px] has-checked:border-primary has-checked:bg-accent"
				>
					<input type="radio" name="reason" {value} checked={i === 0} class={CHOICE_CLASS} />
					{label}
				</label>
			{/each}
		</fieldset>
		<div class="flex flex-wrap gap-2">
			<Button type="submit" class="flex-1">Dismiss</Button>
			<FormCancel href={vaccines} size="default" class="" />
		</div>
	</form>
</FormFrame>
