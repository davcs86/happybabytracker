<script lang="ts">
	import { Badge } from '@hom3lab/tenant-kit-ui';
	import type { Kid } from '#lib/types.js';

	// The children the parent holds a grant on, with the role.
	let { kids }: { kids: Pick<Kid, 'id' | 'name' | 'role'>[] } = $props();

	const roleLine = (role: string, label: string) => {
		const n = kids.filter((k) => k.role === role).length;
		return n ? `${label} for ${n} ${n === 1 ? 'child' : 'children'}` : null;
	};
	const summary = $derived(
		[roleLine('guardian', 'Guardian'), roleLine('caregiver', 'Caregiver')]
			.filter(Boolean)
			.join(', ') || 'No children yet'
	);
</script>

<p class="text-sm text-muted-foreground">{summary}</p>
{#if kids.length}
	<ul aria-label="Children" class="flex flex-col">
		{#each kids as k (k.id)}
			<li class="flex min-h-[52px] items-center gap-2.5 border-t">
				<span class="min-w-0 flex-1 text-[14.5px] [overflow-wrap:anywhere]">{k.name}</span>
				<Badge>{k.role === 'guardian' ? 'Guardian' : 'Caregiver'}</Badge>
			</li>
		{/each}
	</ul>
{:else}
	<p class="text-[13.5px] text-muted-foreground">None yet. A guardian can invite you.</p>
{/if}
