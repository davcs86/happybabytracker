<!-- tenantkit: generated, do not edit -->
<script lang="ts">
	import { navIcons, type NavEntry } from '@hom3lab/tenant-kit-ui';
	import { appName } from '../../lib/app.js';
	import { nav } from '../../lib/nav.js';
	import Layout from '../../lib/slots/Layout.svelte';

	let { data, children } = $props();

	const own: NavEntry[] = nav;
	const entries = $derived([
		...own.filter((e) => e.permission === undefined || data.permissions.includes(e.permission)),
		{ href: '/account', label: 'Account', icon: navIcons.account }
	]);
</script>

<!-- The app's shell (lib/slots/Layout.svelte): the kit's AppShell unless the app draws its own. -->
<Layout {appName} {entries} user={data.user}>
	{@render children()}
</Layout>
