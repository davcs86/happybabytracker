<script lang="ts">
	import { buttonVariants, cn } from '@hom3lab/tenant-kit-ui';
	import { notificationsPath } from '#lib/paths.js';

	// Reminders reach a device through Web Push or ntfy; each is set up on its own page, from the device itself.
	let { data }: { data: { parent: boolean } } = $props();
</script>

{#if data.parent}
	<p class="text-[13.5px] leading-normal text-muted-foreground">
		Choose which devices get reminders for which children.
	</p>
	<a
		href={notificationsPath}
		class={cn(buttonVariants({ variant: 'outline' }), 'self-start whitespace-normal')}
	>
		Manage notifications
	</a>
{:else}
	<p class="text-[13.5px] text-muted-foreground">Only parents get reminders.</p>
{/if}
