<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { page } from '$app/state';
	import { Alert, Button, buttonVariants, cn } from '@hom3lab/tenant-kit-ui';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import type { Told } from '#lib/constants.js';

	// [details, summary, form]: every delete looks alike; leaving a child is a row's action, not a delete.
	const LOOKS = {
		delete: [
			'max-w-[448px] border-t pt-4',
			cn(
				buttonVariants({ variant: 'destructive' }),
				'flex w-full cursor-pointer whitespace-normal'
			),
			'gap-2.5 pt-3'
		],
		row: [
			'open:w-full',
			cn(buttonVariants({ variant: 'outline' }), 'flex w-fit cursor-pointer'),
			'mt-2 gap-3 rounded-xl border-[1.5px] border-destructive bg-card p-3'
		]
	} as const;

	let {
		look = 'delete',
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
		look?: keyof typeof LOOKS;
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
<details bind:this={reveal} {id} {open} class={cn(details, className)}>
	<summary class="{summary} list-none [&::-webkit-details-marker]:hidden">
		{trigger}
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
