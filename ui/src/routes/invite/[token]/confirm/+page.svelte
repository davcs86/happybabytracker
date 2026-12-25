<script lang="ts">
	import { Button } from '@hom3lab/tenant-kit-ui';
	import SsoOutcome from '../../../../lib/components/SsoOutcome.svelte';
	import { PRODUCT } from '#lib/product.js';

	let { data, form } = $props();
	// An answer to Confirm or Cancel replaces what the page loaded with.
	const view = $derived(form ?? data);
</script>

<svelte:head>
	{#if view.state === 'confirm'}
		<title>You are linking {view.label} to {view.username} · {PRODUCT}</title>
	{/if}
</svelte:head>

{#if view.state === 'confirm'}
	<main class="flex min-h-screen flex-col justify-center px-5 py-6">
		<div class="mx-auto flex w-full max-w-[400px] flex-col gap-4">
			<p class="text-base font-bold">{PRODUCT}</p>
			<h1 class="[overflow-wrap:anywhere]">You are linking {view.label} to {view.username}</h1>
			<form method="POST" class="flex flex-col gap-3.5 rounded-2xl border bg-card p-4">
				<Button type="submit" name="choice" value="confirm" size="xl">Confirm</Button>
				<Button type="submit" name="choice" value="cancel" variant="outline" size="xl">Cancel</Button>
			</form>
		</div>
	</main>
{:else if view.state === 'failed'}
	<SsoOutcome heading="Single sign-on did not complete" message={view.message} back={view.back} />
{:else}
	<SsoOutcome heading="Nothing to confirm" back={{ href: '/login', label: 'Go to sign in' }} />
{/if}
