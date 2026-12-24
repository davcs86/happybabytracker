<script lang="ts" module>
	import type { Nursing, Sleep } from '#lib/types.js';

	export type Timer =
		| { kind: 'sleep'; entry: Sleep }
		| { kind: 'tummy'; entry: Sleep }
		| { kind: 'nursing'; entry: Nursing };
	// The home action that ends each timer, and its button.
	export const END_TIMER = {
		sleep: { form: 'endSleep', label: 'End sleep' },
		nursing: { form: 'endNursing', label: 'End nursing' },
		tummy: { form: 'endTummy', label: 'End tummy time' }
	} as const;
</script>

<script lang="ts">
	import HeartIcon from '@lucide/svelte/icons/heart';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import TurtleIcon from '@lucide/svelte/icons/turtle';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { ERROR_CLASS } from '#lib/components/field.js';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { Alert, Button } from '@hom3lab/tenant-kit-ui';
	import { MAX_SESSION_HOURS, TRACKER_TITLE } from '#lib/constants.js';
	import { inSentence, when } from '#lib/dates.js';
	import { formatElapsed } from '#lib/format.js';
	import { entryPath } from '#lib/paths.js';
	import { pageForms } from '#lib/saved.svelte.js';

	let {
		timer,
		zone,
		kidId,
		now,
		actions = ''
	}: {
		timer: Timer;
		zone: string;
		kidId: string;
		now: Date;
		// The path the End and Switch side forms post to: this page by default, else the kid's home.
		actions?: string;
	} = $props();

	const forms = pageForms();
	const since = (instant: string) => inSentence(when(instant, now, zone));
	// A refusal of this timer, from whichever page its forms were sent.
	const refusal = $derived.by(() => {
		const own: string[] = [END_TIMER[timer.kind].form];
		if (timer.kind === 'nursing') own.push('switchSide');
		return own.includes(page.form?.form) ? page.form : null;
	});

	const other = (side: 'left' | 'right') => (side === 'left' ? 'right' : 'left');

	// The stored seconds exclude the side being fed now: that one runs from sideSince.
	const sides = $derived.by(() => {
		if (timer.kind !== 'nursing') return null;
		const e = timer.entry;
		const running = e.side
			? Math.max(0, Math.floor((now.getTime() - Date.parse(e.sideSince ?? e.startedAt)) / 1000))
			: 0;
		return {
			left: e.leftSeconds + (e.side === 'left' ? running : 0),
			right: e.rightSeconds + (e.side === 'right' ? running : 0)
		};
	});
	const elapsed = $derived(
		sides
			? sides.left + sides.right
			: Math.floor((now.getTime() - Date.parse(timer.entry.startedAt)) / 1000)
	);
</script>

<li class="flex flex-col gap-3 rounded-2xl border-[1.5px] border-primary bg-card p-3.5">
	<div class="flex flex-wrap items-center gap-3">
		<span class="tracker-chip size-11 tracker-{timer.kind}">
			{#if timer.kind === 'sleep'}
				<MoonIcon aria-hidden="true" class="size-5" />
			{:else if timer.kind === 'tummy'}
				<TurtleIcon aria-hidden="true" class="size-5" />
			{:else}
				<HeartIcon aria-hidden="true" class="size-5" />
			{/if}
		</span>
		<div class="flex-1">
			{#if timer.kind === 'sleep'}
				<p class="text-[15px] font-semibold">
					Asleep since {since(timer.entry.startedAt)}
				</p>
			{:else if timer.kind === 'tummy'}
				<p class="text-[15px] font-semibold">
					Tummy time since {since(timer.entry.startedAt)}
				</p>
			{:else}
				<p class="text-[15px] font-semibold">
					Nursing, {timer.entry.side} since {since(timer.entry.sideSince ?? timer.entry.startedAt)}
				</p>
				<p class="text-[12.5px] text-muted-foreground">
					Started {since(timer.entry.startedAt)}
				</p>
			{/if}
		</div>
		<p class="font-mono text-2xl font-medium tracking-tight">{formatElapsed(elapsed)}</p>
	</div>
	{#if sides && timer.kind === 'nursing'}
		<div class="grid grid-cols-2 gap-2">
			{#each [{ label: 'Left', side: 'left', seconds: sides.left }, { label: 'Right', side: 'right', seconds: sides.right }] as tile (tile.side)}
				{@const active = timer.entry.side === tile.side}
				<div class="rounded-xl border bg-background px-2.5 py-2 {active ? 'border-primary' : ''}">
					<p class="text-xs text-muted-foreground">{tile.label}</p>
					<p class="font-mono text-[17px] font-medium">{formatElapsed(tile.seconds)}</p>
					<p class="min-h-3.5 text-xs font-semibold text-muted-foreground">
						{active ? 'Feeding now' : tile.seconds > 0 ? 'Last side' : ''}
					</p>
				</div>
			{/each}
		</div>
	{/if}
	{#if refusal?.overrun}
		<Alert.Root role="alert">
			<p>
				This timer ran over {MAX_SESSION_HOURS} hours:
				<!-- eslint-disable svelte/no-navigation-without-resolve -- resolve() renders a relative href without JavaScript, and the link keeps an absolute path -->
				<a
					href={entryPath(kidId, timer.kind, timer.entry.id)}
					data-drawer={TRACKER_TITLE[timer.kind].edit}
					class="underline">set the end time</a
				>
				<!-- eslint-enable svelte/no-navigation-without-resolve -->
			</p>
		</Alert.Root>
	{:else if refusal?.message}
		<p class={ERROR_CLASS} role="alert">{refusal.message}</p>
	{/if}
	<SaveAlert told={forms.told()} />
	<div class="flex flex-wrap gap-2">
		{#if timer.kind === 'nursing' && timer.entry.side}
			<form
				method="POST"
				action="{actions}?/switchSide"
				class="flex flex-1"
				use:enhance={forms.stays({ guarded: true })}
			>
				<input type="hidden" name="id" value={timer.entry.id} />
				<input type="hidden" name="side" value={other(timer.entry.side)} />
				<Button type="submit" variant="outline" class="w-full">Switch side</Button>
			</form>
		{/if}
		<form
			method="POST"
			action="{actions}?/{END_TIMER[timer.kind].form}"
			class="flex flex-1"
			use:enhance={forms.stays({ guarded: true })}
		>
			<input type="hidden" name="id" value={timer.entry.id} />
			<Button type="submit" class="w-full">{END_TIMER[timer.kind].label}</Button>
		</form>
	</div>
</li>
