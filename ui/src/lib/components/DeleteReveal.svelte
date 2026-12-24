<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { Alert, Button, buttonVariants, cn } from '@hom3lab/tenant-kit-ui';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import type { Told } from '#lib/constants.js';

	// Each page keeps the trigger of its own baseline: [details, summary, form].
	const LOOKS = {
		red: [
			'max-w-[448px] border-t pt-4',
			cn(buttonVariants({ variant: 'destructive' }), 'flex w-full cursor-pointer'),
			'gap-2.5 pt-3'
		],
		grey: [
			'',
			cn(buttonVariants({ variant: 'outline' }), 'flex w-full cursor-pointer'),
			'mt-3 gap-3 rounded-lg border bg-card p-3'
		],
		card: [
			'overflow-hidden rounded-2xl border bg-card px-3.5',
			'flex min-h-14 cursor-pointer items-center justify-between gap-2.5 text-[15px] font-semibold',
			'gap-3 pb-3.5'
		],
		all: [
			'max-w-[448px] rounded-2xl border-[1.5px] border-destructive bg-card px-4',
			'flex min-h-12 cursor-pointer items-center font-semibold [overflow-wrap:anywhere] text-destructive',
			'gap-3.5 pt-1 pb-4'
		],
		row: [
			'open:w-full',
			cn(buttonVariants({ variant: 'outline' }), 'flex w-fit cursor-pointer'),
			'mt-2 gap-3 rounded-xl border-[1.5px] border-destructive bg-card p-3'
		]
	} as const;

	let {
		look,
		action = '?/delete',
		trigger,
		confirm,
		message,
		told,
		open = !!message,
		submit,
		disabled = false,
		id,
		class: className,
		children
	}: {
		look: keyof typeof LOOKS;
		action?: string;
		trigger: string;
		confirm: string;
		message: string | null | undefined;
		// What a delete on a page that is no form page says when it did not happen.
		told?: Told;
		// Where a refusal other than message is inside.
		open?: boolean;
		submit: SubmitFunction;
		disabled?: boolean;
		id?: string;
		class?: string;
		// The consequence first, then what else the confirm asks.
		children: Snippet;
	} = $props();

	const [details, summary, form] = $derived(LOOKS[look]);
	let reveal = $state<HTMLDetailsElement>();

	// Without JavaScript the Cancel link loads the page again, which closes the confirm.
	function cancel(e: MouseEvent) {
		if (!reveal) return;
		e.preventDefault();
		reveal.open = false;
		reveal.querySelector('summary')?.focus();
	}
</script>

<!-- Two steps without JavaScript: the confirm exists only inside the opened details.
     A failure reopens it, so its message shows after a full-page POST too. -->
<details bind:this={reveal} {id} {open} class={cn('group/delete', details, className)}>
	<summary class="{summary} list-none [&::-webkit-details-marker]:hidden">
		{trigger}
		{#if look === 'card'}
			<ChevronDownIcon
				aria-hidden="true"
				class="size-4 shrink-0 text-muted-foreground group-open/delete:rotate-180 motion-safe:transition-transform"
			/>
		{/if}
	</summary>
	<form
		method="POST"
		{action}
		novalidate
		class="flex flex-col text-[13.5px] leading-normal [overflow-wrap:anywhere] {form}"
		use:enhance={submit}
	>
		{#if message}
			<Alert.Root variant="destructive" role="alert">{message}</Alert.Root>
		{/if}
		<SaveAlert {told} />
		{@render children()}
		<div class="flex gap-2">
			<Button
				type="submit"
				variant="destructive"
				{disabled}
				class="min-w-0 flex-1 shrink px-3 whitespace-normal"
			>
				{confirm}
			</Button>
			<Button href={page.url.pathname} variant="outline" class="px-5" onclick={cancel}>
				Cancel
			</Button>
		</div>
	</form>
</details>
