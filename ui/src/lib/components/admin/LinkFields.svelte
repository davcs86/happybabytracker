<script lang="ts" module>
	import type { ParentLink } from '#lib/types.js';

	export type NamedLink = ParentLink & { name: string };
</script>

<script lang="ts">
	import { Input, Label } from '@hom3lab/tenant-kit-ui';
	import { INVITE_VALIDITY, RESET_VALIDITY } from '#lib/constants.js';
	import { formatInstant } from '#lib/format.js';

	// A one-time link as it is shown once: in its sheet, and without JavaScript in the answer to the form.
	let { link }: { link: NamedLink } = $props();
	const id = $props.id();
</script>

<p class="text-sm leading-normal [overflow-wrap:anywhere]">
	This {link.kind} link for {link.name} is shown once. Copy it now and hand it over by a channel you trust.
	It works once and is valid for {link.kind === 'invite' ? INVITE_VALIDITY : RESET_VALIDITY}
	(until {formatInstant(link.expiresAt)}).
	{#if link.kind === 'reset'}Using it also signs the parent out everywhere.{/if}
</p>
<div class="flex flex-col gap-1.5">
	<Label for="{id}-link" class="text-xs">One-time link</Label>
	<Input
		id="{id}-link"
		readonly
		value={link.url}
		autocomplete="off"
		spellcheck={false}
		data-testid="parent-link"
		aria-describedby="{id}-help"
		class="font-mono text-[13px]"
		onfocus={(e) => e.currentTarget.select()}
	/>
	<p id="{id}-help" class="text-xs leading-normal text-muted-foreground">
		Closing this window removes the link. You can issue another.
	</p>
</div>
