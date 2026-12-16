<script lang="ts">
	import { page } from '$app/state';
	import type { Kid } from '#lib/types.js';
	import ChildrenPanel from './ChildrenPanel.svelte';

	// The section has no load: its data is unused.
	let { data: _ }: { data: unknown } = $props();

	// The parent's children come with every page (the root layout); a page without them has none.
	const kids = $derived((page.data.kids as Kid[] | undefined) ?? []);
</script>

<ChildrenPanel {kids} />
