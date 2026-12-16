<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { AppShell, Badge, type DrawerRoutes, type NavEntry } from '@hom3lab/tenant-kit-ui';
	import KidSwitcher from '../components/KidSwitcher.svelte';
	import { withKit } from '../drawer.js';
	import { shellOf } from '../shell.js';

	// happybabytracker's shell on the kit's AppShell: the current child's switcher and role in the header, and the
	// app's form pages in sheets. The child comes from the page's data (lib/shell.ts); without it the header is the kit's.
	let {
		appName,
		entries,
		drawer,
		children
	}: {
		appName: string;
		entries: NavEntry[];
		drawer?: DrawerRoutes;
		user: { username: string; roles: string[] };
		children: Snippet;
	} = $props();

	const shell = $derived(shellOf(page.data));
	const kid = $derived(shell?.kid ?? null);
	const routes = $derived(withKit(drawer));
</script>

{#snippet kidHeader()}
	{#if shell && kid}<KidSwitcher {shell} {kid} />{/if}
{/snippet}

{#snippet kidRole()}
	{#if kid}<Badge>{kid.role === 'guardian' ? 'Guardian' : 'Caregiver'}</Badge>{/if}
{/snippet}

<AppShell
	{appName}
	{entries}
	drawer={routes}
	header={kid ? kidHeader : undefined}
	actions={kid ? kidRole : undefined}
>
	{@render children()}
</AppShell>
