<script lang="ts">
	import { page } from '$app/state';
	import type { Parent } from '#lib/types.js';
	import DetailsPanel, { type DetailsForm } from './DetailsPanel.svelte';

	let { data }: { data: { parent: Parent | null } } = $props();
	const form = $derived((page.form as { details?: DetailsForm } | null)?.details ?? null);
</script>

<DetailsPanel parent={data.parent} {form} />
