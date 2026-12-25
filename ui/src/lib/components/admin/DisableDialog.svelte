<script lang="ts">
	import { enhance } from '$app/forms';
	import { AlertDialog, Alert, Button } from '@hom3lab/tenant-kit-ui';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { pageForms } from '#lib/saved.svelte.js';
	import type { AdminParent } from '#lib/types.js';
	import Consequences from './Consequences.svelte';

	type Props = {
		parent: AdminParent;
		/** What the page says of a refusal, once this dialog has sent. */
		refusal: string | null;
		onclose: () => void;
	};
	let { parent, refusal, onclose }: Props = $props();
	const forms = pageForms();
	// An answer from before this dialog opened is not about it.
	let asked = $state(false);
</script>

<AlertDialog.Root open onOpenChange={(open) => !open && onclose()}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>Disable parent</AlertDialog.Title>
			<AlertDialog.Description>Disable {parent.displayName}?</AlertDialog.Description>
		</AlertDialog.Header>
		<Consequences name={parent.displayName} />
		{#if asked && refusal}
			<Alert.Root variant="destructive" role="alert">{refusal}</Alert.Root>
		{/if}
		<SaveAlert told={forms.told()} />
		<form
			method="POST"
			action="?/disable"
			onsubmit={() => (asked = true)}
			use:enhance={forms.stays({ said: `Disabled ${parent.displayName}`, done: onclose })}
		>
			<input type="hidden" name="parent_id" value={parent.id} />
			<AlertDialog.Footer>
				<Button type="submit" size="lg" variant="destructive">Disable {parent.displayName}</Button>
				<!-- Without a type the kit's Cancel is a submit button of this form. -->
				<AlertDialog.Cancel type="button" size="lg">Cancel</AlertDialog.Cancel>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
