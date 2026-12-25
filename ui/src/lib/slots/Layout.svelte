<script lang="ts">
	import type { Snippet } from 'svelte';
	import BellIcon from '@lucide/svelte/icons/bell';
	import { page } from '$app/state';
	import {
		AppShell,
		Badge,
		Button,
		type DrawerRoutes,
		type NavEntry
	} from '@hom3lab/tenant-kit-ui';
	import KidSwitcher from '../components/KidSwitcher.svelte';
	import { forgetPreload, withKit } from '../drawer.js';
	import { adminNav, parentNav } from '../nav.js';
	import { SAVED } from '../constants.js';
	import { PRODUCT } from '../product.js';
	import { withIcons } from '../nav-icons.js';
	import { shellOf } from '../shell.js';
	import type { ModuleState } from '../types.js';

	// happybabytracker's shell on the kit's AppShell: the current child's switcher and role in the header, and the
	// app's form pages in sheets. The child comes from the page's data (lib/shell.ts); without it the header is the kit's.
	let {
		entries,
		drawer,
		user,
		children
	}: {
		// The kit's name of the app, which stays unread: the navigation shows PRODUCT.
		appName: string;
		entries: NavEntry[];
		drawer?: DrawerRoutes;
		user: { username: string; roles: string[] };
		children: Snippet;
	} = $props();

	const NOTIFICATIONS = '/account/notifications';
	// An error page never shows a child, so a refused page reads as an unknown one.
	const shell = $derived(page.error ? null : shellOf(page.data));
	const kid = $derived(shell?.kid ?? null);
	// Without JavaScript no toast says that it was saved: the answer or the address does (server/saved.ts).
	const said = $derived.by((): string | undefined => {
		const word = page.data.saved ? page.url.searchParams.get('saved') : null;
		return page.form?.said ?? SAVED.find((s) => s === word);
	});
	const routes = $derived(withKit(drawer));
	// A sheet closed and opened again would show the data of its first opening, the time in its form included.
	$effect(() => {
		if ((page.state as { drawer?: unknown }).drawer) void forgetPreload();
	});
	// A parent's tabs and the child's sections, or the admin's parents list, before the kit's entries.
	const all = $derived<NavEntry[]>(
		shell
			? [
					...withIcons(
						parentNav({
							kidId: kid?.id ?? null,
							role: kid?.role ?? null,
							modules: (page.data.modules as ModuleState[] | null | undefined) ?? null,
							path: page.url.pathname
						})
					),
					...entries
				]
			: user.roles.includes('admin')
				? [...withIcons(adminNav()), ...entries]
				: entries
	);
</script>

{#snippet kidHeader()}
	{#if shell && kid}<KidSwitcher {shell} {kid} />{/if}
{/snippet}

{#snippet bellAndRole()}
	<Button
		href={NOTIFICATIONS}
		variant="outline"
		size="icon"
		aria-label="Notification settings"
		aria-current={page.url.pathname === NOTIFICATIONS ? 'page' : undefined}
		class="aria-[current=page]:border-primary"
	>
		<BellIcon data-chrome aria-hidden="true" class="size-5" />
	</Button>
	{#if kid}<Badge>{kid.role === 'guardian' ? 'Guardian' : 'Caregiver'}</Badge>{/if}
{/snippet}

<AppShell
	appName={PRODUCT}
	entries={all}
	drawer={routes}
	header={kid ? kidHeader : undefined}
	actions={shell ? bellAndRole : undefined}
>
	{#if said && !page.error}
		<p
			role="status"
			class="mt-5 rounded-xl border bg-card px-3 py-2.5 text-[13px] md:max-w-[720px] xl:mx-auto xl:w-[920px] xl:max-w-none"
		>
			{said}
		</p>
	{/if}
	{@render children()}
</AppShell>
