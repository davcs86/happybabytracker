<script lang="ts">
	import { Alert, Button } from '@hom3lab/tenant-kit-ui';
	import { PRODUCT } from '#lib/product.js';

	let {
		heading,
		message = null,
		back
	}: {
		heading: string;
		message?: string | null;
		back: { href: string; label: string };
	} = $props();
</script>

<svelte:head>
	<title>{heading} · {PRODUCT}</title>
</svelte:head>

<main class="flex min-h-screen flex-col justify-center px-5 py-6">
	<div class="mx-auto flex w-full max-w-[400px] flex-col gap-4">
		<p class="text-base font-bold">{PRODUCT}</p>
		<h1>{heading}</h1>
		{#if message}
			<Alert.Root variant="destructive" role="alert">
				<Alert.Description>{message}</Alert.Description>
			</Alert.Root>
		{/if}
		<div class="flex flex-wrap gap-2">
			<Button href={back.href} size="xl">{back.label}</Button>
		</div>
	</div>
</main>
