<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '@hom3lab/tenant-kit-ui';
	import type { Kid } from '#lib/types.js';

	let {
		module,
		kept,
		kid
	}: {
		// The page's name for the module.
		module: string;
		// What is kept: "Courses and doses".
		kept: string;
		kid: Pick<Kid, 'id' | 'name' | 'role'>;
	} = $props();
</script>

<!-- DESIGN 8.5: the page of a module that is off has this card and nothing else. -->
<section
	aria-labelledby="off-heading"
	class="flex flex-col gap-3 rounded-2xl border bg-card p-3.5 xl:col-span-2"
>
	<h2 id="off-heading" class="text-[17px] font-semibold [overflow-wrap:anywhere]">
		{module} is switched off for {kid.name}
	</h2>
	<p class="text-[13.5px] text-muted-foreground">{kept} are kept. Nothing is deleted.</p>
	{#if kid.role === 'guardian'}
		<Button
			href={resolve('/(app)/kids/[kid]/modules', { kid: kid.id })}
			variant="outline"
			class="self-start px-5 whitespace-normal"
		>
			Open modules
		</Button>
	{:else}
		<p class="text-[13.5px] text-muted-foreground">A guardian can switch it on.</p>
	{/if}
</section>
