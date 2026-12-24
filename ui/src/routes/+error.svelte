<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import { UNREACHABLE } from '#lib/constants.js';
	import { PRODUCT } from '#lib/product.js';

	const unreachable = $derived(page.status === 503 || page.status === 504);
	const missing = $derived(page.status === 404);
	const heading = $derived(
		missing ? 'We can’t find that page' : unreachable ? UNREACHABLE : 'Something went wrong'
	);
	const lead = $derived(
		missing
			? 'It may not exist, or you may not have access to it.'
			: page.data.session
				? 'Your sign-in is kept. Try again in a moment.'
				: 'Try again in a moment.'
	);
</script>

<svelte:head>
	<title>{heading} · {PRODUCT}</title>
</svelte:head>

<main class="flex min-h-screen flex-col justify-center px-5 py-6">
	<div class="mx-auto flex w-full max-w-[400px] flex-col gap-4">
		<p class="text-base font-bold">{PRODUCT}</p>
		<h1>{heading}</h1>
		<p class="text-[14.5px] leading-normal text-muted-foreground">{lead}</p>
		<p class="text-[12.5px] text-muted-foreground">Error {page.status}</p>
		<div class="flex flex-wrap gap-2">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- Home, or a reload of this page -->
			{#if missing}
				<Button href="/" size="xl">Go to Home</Button>
			{:else}
				<Button href={page.url.pathname + page.url.search} size="xl">Try again</Button>
			{/if}
		</div>
	</div>
</main>
