<script lang="ts">
	import { Alert, Button } from '@hom3lab/tenant-kit-ui';
	import type { Told } from '#lib/constants.js';

	// A save that did not happen, said beside its button on a page: the look of the kit's alert in a sheet or a frame.
	let { told, class: className }: { told: Told | undefined; class?: string } = $props();
</script>

{#if told}
	<Alert.Root variant="destructive" role="alert" class={className}>
		<Alert.Description>
			{#if told.title}<strong>{told.title}</strong>{/if}
			{told.sentence}
		</Alert.Description>
		{#if told.offer === 'sign-in'}
			<!-- A new tab, so that what was typed stays here. -->
			<Button variant="outline" href="/login" target="_blank">Sign in</Button>
		{:else if told.offer === 'reload'}
			<Button variant="outline" onclick={() => location.reload()}>Reload</Button>
		{/if}
	</Alert.Root>
{/if}
