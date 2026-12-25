<script lang="ts">
	import { Alert, Button, Sheet, toast } from '@hom3lab/tenant-kit-ui';
	import LinkFields, { type NamedLink } from './LinkFields.svelte';

	let { link, onclose }: { link: NamedLink | undefined; onclose: () => void } = $props();
	let failed = $state(false);

	async function copy(url: string) {
		failed = false;
		try {
			await navigator.clipboard.writeText(url);
			toast('Link copied');
		} catch {
			failed = true;
		}
	}
	function close() {
		failed = false;
		onclose();
	}
</script>

<Sheet.Root open={link !== undefined} onOpenChange={(open) => !open && close()}>
	{#if link}
		<!-- A tap beside it, such as the second of a double tap, must not lose a link that is shown once. -->
		<Sheet.Content onInteractOutside={(e) => e.preventDefault()}>
			<Sheet.Header><Sheet.Title>One-time link</Sheet.Title></Sheet.Header>
			<LinkFields {link} />
			{#if failed}
				<Alert.Root variant="destructive" role="alert">Copy failed, select the link</Alert.Root>
			{/if}
			<Sheet.Footer>
				<Button size="lg" variant="outline" onclick={close}>Done</Button>
				{#if 'clipboard' in navigator}
					<Button size="lg" onclick={() => copy(link.url)}>Copy link</Button>
				{/if}
			</Sheet.Footer>
		</Sheet.Content>
	{/if}
</Sheet.Root>
