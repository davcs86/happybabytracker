<script lang="ts" module>
	// The kit's sessions of the signed-in person; posts to /account/sessions.
	export type DevicesForm = { done?: boolean; field?: null; message?: string };
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Alert, Badge, Button } from '@hom3lab/tenant-kit-ui';
	import { formatAgo } from '#lib/format.js';
	import type { SessionInfo } from '#lib/types.js';
	import { inSection } from './here.js';

	let { sessions, form }: { sessions: SessionInfo[]; form: DevicesForm | null } = $props();

	// "Last active" is read against this clock.
	const now = new Date();
	const others = $derived(sessions.filter((s) => !s.current).length);
	const pageError = $derived(form?.message ?? null);
</script>

<p class="text-[13px] leading-normal text-muted-foreground">
	Each row is a device or browser where you’re signed in. Signing one out ends that session only.
</p>
{#if pageError}<Alert.Root variant="destructive" role="alert">{pageError}</Alert.Root>{/if}
<ul aria-label="Sessions" class="flex flex-col">
	{#each sessions as s (s.id)}
		<li class="flex min-h-[52px] items-center gap-2.5 border-t py-1.5">
			<div class="min-w-0 flex-1">
				<p class="flex flex-wrap items-center gap-2 text-[14.5px] font-medium">
					{s.deviceLabel ?? (s.current ? 'This device' : 'Another device')}
					{#if s.current}<Badge>This device</Badge>{/if}
				</p>
				<p class="text-[12.5px] text-muted-foreground">
					{s.current ? 'Active now' : `Last active ${formatAgo(s.lastSeenAt, now)}`}
				</p>
			</div>
			{#if !s.current}
				<form method="POST" action="/account/sessions?/signout" use:enhance={inSection}>
					<input type="hidden" name="session_id" value={s.id} />
					<Button type="submit" variant="outline"
						>Sign out<span class="sr-only">
							{s.deviceLabel ?? 'the other device'}, last active {formatAgo(
								s.lastSeenAt,
								now
							)}</span
						></Button
					>
				</form>
			{/if}
		</li>
	{/each}
</ul>
{#if others === 0}
	<p class="text-[13.5px] text-muted-foreground">No other devices are signed in.</p>
{:else}
	<!-- Two steps without JavaScript: the button exists only inside the opened details. -->
	<details class="group rounded-xl border px-3.5" open={!!form?.message}>
		<summary
			class="flex min-h-12 cursor-pointer list-none items-center text-[15px] font-semibold [&::-webkit-details-marker]:hidden"
			>Sign out all other devices</summary
		>
		<form
			method="POST"
			action="/account/sessions?/signoutOthers"
			class="flex flex-col gap-3 pb-3.5"
			use:enhance={inSection}
		>
			<p class="text-[13.5px] leading-normal text-muted-foreground">
				This signs out {others === 1 ? 'the other device' : `${others} other devices`}. This device
				stays signed in.
			</p>
			<Button type="submit" variant="destructive" class="self-start"
				>Yes, sign out all other devices</Button
			>
		</form>
	</details>
{/if}
