<script lang="ts">
	import { page } from '$app/state';
	import { Alert } from '@hom3lab/tenant-kit-ui';
	import type { SessionInfo } from '#lib/types.js';
	import DevicesPanel, { type DevicesForm } from './DevicesPanel.svelte';

	let { data }: { data: { sessions: SessionInfo[] | null } } = $props();
	const form = $derived((page.form as { devices?: DevicesForm } | null)?.devices ?? null);
</script>

{#if data.sessions}
	<DevicesPanel sessions={data.sessions} {form} />
{:else}
	<Alert.Root variant="destructive" role="alert">
		The signed-in devices cannot be listed right now. Try again soon.
	</Alert.Root>
{/if}
