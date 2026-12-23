<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button, PageHeader } from '@hom3lab/tenant-kit-ui';
	import { PRODUCT } from '#lib/product.js';

	let { data } = $props();
	const parent = $derived(data.session?.kind === 'parent' ? data.session.parent : null);
</script>

<svelte:head><title>Home · {PRODUCT}</title></svelte:head>

{#if parent}
	<div class="flex max-w-[448px] flex-col gap-3.5 pt-10">
		<h1>Welcome, {parent.displayName}</h1>
		<p class="text-[14.5px] leading-normal text-muted-foreground">
			Add a child to start logging feeds, sleep and diapers. Everyone you invite sees the same
			entries.
		</p>
		<Button href={resolve('/(app)/kids/new')} data-drawer="Add a child" size="lg"
			>Add your first child</Button
		>
	</div>
{:else}
	<!-- The kit's own sign-in tests read the line under the title on this page. -->
	<PageHeader title="Home" description="Signed in as {data.user.username}" />
	{#if data.user?.roles.includes('admin')}
		<Button href={resolve('/(app)/admin/parents')} size="lg" class="self-start">Parents</Button>
	{/if}
{/if}
