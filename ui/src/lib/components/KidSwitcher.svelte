<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { buttonVariants, Field, Input, Sheet } from '@hom3lab/tenant-kit-ui';
	import ChildRow from './ChildRow.svelte';
	import { FIND_CHILD_MIN } from '../constants.js';
	import type { ShellData, ShellKid } from '../shell.js';
	import { switchTarget } from '../switch-target.js';

	// The header's child button and its Switch child sheet; without JavaScript the button is the Choose a child page.
	let { shell, kid }: { shell: ShellData; kid: ShellKid } = $props();

	let open = $state(false);
	let query = $state('');
	const to = $derived(switchTarget(page.url.pathname));
	const age = $derived(shell.kidAge);
	const shown = $derived(
		shell.kids.filter((k) => k.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
	);
	const guardian = $derived(shell.kids.some((k) => k.role === 'guardian'));

	// Not by page.url: a load of the page's data makes a new one.
	afterNavigate(() => {
		open = false;
	});
</script>

<!-- As wide as its text, up to what the bell and the role leave: the kit's header wraps, and a long name would. -->
<a
	href="/kids?to={to}"
	class={buttonVariants({
		variant: 'outline',
		class: 'h-auto max-w-fit min-w-24 grow basis-0 gap-2 px-3 py-1'
	})}
	onclick={(e) => {
		if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
		e.preventDefault();
		open = true;
	}}
>
	<span
		aria-hidden="true"
		class="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-semibold text-primary-ink"
		>{[...kid.name][0]?.toUpperCase()}</span
	>
	<!-- The name is the visible text with its separators: axe's label-content-name-mismatch holds. -->
	<span class="flex min-w-0 flex-col text-left leading-tight">
		<span class="truncate"><span class="sr-only">Child: </span>{kid.name}</span>
		{#if age}
			<span class="truncate text-(length:--font-size-meta-sm) font-normal text-muted-foreground"
				><span class="sr-only">, </span>{age.born}</span
			>
			{#if age.corrected}
				<!-- Wraps: the weeks at birth at its end are why there is a corrected age. -->
				<span class="text-(length:--font-size-meta-sm) font-normal text-muted-foreground">
					<span class="sr-only">, </span>{age.corrected}
				</span>
			{/if}
		{/if}
		<span class="sr-only">. Switch child</span>
	</span>
	<ChevronDownIcon aria-hidden="true" class="size-4 shrink-0" />
</a>

<Sheet.Root bind:open>
	<Sheet.Content>
		<Sheet.Header>
			<Sheet.Title>Switch child</Sheet.Title>
			<Sheet.Description class="sr-only">Pick the child to show.</Sheet.Description>
		</Sheet.Header>
		{#if shell.kids.length > FIND_CHILD_MIN}
			<Field label="Find a child">
				{#snippet children(control)}
					<Input {...control} bind:value={query} autocomplete="off" />
				{/snippet}
			</Field>
		{/if}
		<ul class="grid gap-2">
			{#each shown as k (k.id)}
				<li>
					<ChildRow
						href="/kids/{k.id}{to ? `/${to}` : ''}"
						name={k.name}
						age={shell.ages[k.id] ?? ''}
						current={k.id === kid.id}
					/>
				</li>
			{:else}
				<li class="py-3 text-muted-foreground">No child matches</li>
			{/each}
		</ul>
		{#if guardian}
			<a
				href="/kids/new"
				data-drawer="Add a child"
				class="flex min-h-12 items-center font-semibold text-primary">Add a child</a
			>
		{:else}
			<p class="text-(length:--font-size-secondary-sm) text-muted-foreground">
				Ask a guardian to add a child.
			</p>
		{/if}
	</Sheet.Content>
</Sheet.Root>
