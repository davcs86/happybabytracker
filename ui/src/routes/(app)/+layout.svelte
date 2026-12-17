<!-- tenantkit: generated, do not edit -->
<script lang="ts">
	import { appName } from '../../lib/app.js';
	import { nav } from '../../lib/nav.js';
	import Layout from '../../lib/slots/Layout.svelte';

	let { data, children } = $props();

	const entries = $derived([
		{ href: '/account', label: 'Account' },
		...nav
	]);
</script>

<!-- The app's shell (lib/slots/Layout.svelte): the kit's AppShell unless the app draws its own. -->
<Layout {appName} {entries} user={data.user}>
	{@render children()}
</Layout>
