<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Field from '#lib/components/entry/Field.svelte';
	import TrackerFields from '#lib/components/entry/TrackerFields.svelte';
	import { Alert, Button, FormCancel, FormFrame, Input, isEmbed } from '@hom3lab/tenant-kit-ui';
	import { saved } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { EntryStage, EntryValues } from '#lib/entry-edit.js';
	import { loggedMessage } from '#lib/logged.js';
	import type { TrackerKind } from '#lib/types.js';

	let {
		kid,
		kind,
		stage,
		requestKey,
		title,
		zone,
		values,
		error,
		estimate = null,
		message = null,
		refused = false,
		running = false,
		notice = null,
		toggle = null,
		footer
	}: {
		kid: { id: string; name: string };
		kind: TrackerKind;
		stage: EntryStage;
		// The key of a form that adds an entry.
		requestKey?: string;
		title: string;
		zone: string;
		values: EntryValues;
		error: (name: string) => string | null;
		// The edit page's paragraph under the weigh-ins (milkStatus).
		estimate?: string | null;
		// A failure that belongs to no field; running adds the way to the timer that blocks this one.
		message?: string | null;
		// A field was refused: the summary points at the messages under the fields.
		refused?: boolean;
		running?: boolean;
		notice?: string | null;
		// The plain link that reloads the form advanced or simple; values.advanced says which it is.
		toggle?: { href: string; label: string } | null;
		footer?: Snippet;
	} = $props();

	const embed = isEmbed();
	const home = $derived(resolve('/(app)/kids/[kid]', { kid: kid.id }));
	const GROUP = 'flex min-w-0 flex-col gap-3.5';
</script>

<!-- Under the title without a gap: the link's own 44 px are its space to the first field. -->
{#snippet head()}
	<p class="text-[13.5px] leading-5 [overflow-wrap:anywhere] text-muted-foreground">
		Times are in {zone}
	</p>
	{#if notice}
		<p class="mt-3.5 text-[13.5px] leading-normal [overflow-wrap:anywhere]">{notice}</p>
	{/if}
	{#if toggle}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- a query on this same page -->
		<a
			href={toggle.href}
			data-drawer={embed ? title : undefined}
			class="flex min-h-11 w-fit items-center text-sm underline"
		>
			{toggle.label}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/if}
{/snippet}

<FormFrame documentTitle="{title} · {kid.name} · {PRODUCT}">
	{#snippet chrome()}
		<h1 class="mt-[26px] mb-1.5">{title}</h1>
		{@render head()}
	{/snippet}
	{#if embed}
		<!-- Right under the title, but not under the alert that the sheet draws there. -->
		<div class="-mt-3.5 [:has(>[role=alert])+[data-slot=form-frame]>&]:mt-0">{@render head()}</div>
	{/if}

	<form
		method="POST"
		action="?/save"
		class={['group/entry flex flex-col gap-3.5', embed ? toggle && '-mt-3.5' : !toggle && 'mt-4']}
		novalidate
		use:enhance={saved(stage === 'new' ? loggedMessage(kind, zone) : 'Entry saved', {
			edits: stage !== 'new'
		})}
	>
		{#if requestKey}
			<input type="hidden" name="idempotency-key" value={requestKey} />
		{/if}
		{#if values.advanced === '1'}
			<input type="hidden" name="advanced" value="1" />
		{/if}
		{#if message}
			<Alert.Root variant="destructive" role="alert">
				<p class="[overflow-wrap:anywhere]">
					{message}{#if running}.
						<a href={home} class="underline">See {kid.name}’s timer</a>{/if}
				</p>
			</Alert.Root>
		{:else if refused}
			<Alert.Root variant="destructive" role="alert">
				<p>Check the fields with a message.</p>
			</Alert.Root>
		{/if}
		<div
			class={[
				'contents',
				!embed &&
					'xl:grid xl:grid-cols-[448px_448px] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-x-6 xl:gap-y-[18px]'
			]}
		>
			<div class={GROUP}>
				<TrackerFields {kind} {stage} part="primary" {values} {error} {estimate} />
			</div>
			<div class="{GROUP} xl:row-span-2">
				<TrackerFields {kind} {stage} part="optional" {values} {error} {estimate} />
				<Field id="entry-note" label="Note" error={error('note')}>
					{#snippet children(control)}
						<Input {...control} name="note" autocomplete="off" value={values.note as string} />
					{/snippet}
				</Field>
			</div>
			<div class="flex gap-2">
				<Button type="submit" size={embed ? 'lg' : 'default'} class="flex-1">Save</Button>
				<FormCancel href={home} size="default" class="" />
			</div>
		</div>
	</form>
	{@render footer?.()}
</FormFrame>
