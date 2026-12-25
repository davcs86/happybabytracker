<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import CheckIcon from '@lucide/svelte/icons/check';
	import Consequences from '#lib/components/admin/Consequences.svelte';
	import DisableDialog from '#lib/components/admin/DisableDialog.svelte';
	import LinkFields, { type NamedLink } from '#lib/components/admin/LinkFields.svelte';
	import LinkSheet from '#lib/components/admin/LinkSheet.svelte';
	import { ERROR_CLASS } from '#lib/components/field.js';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { Alert, Badge, Button, buttonVariants, Card, Input, Label } from '@hom3lab/tenant-kit-ui';
	import { DISPLAY_NAME_MAX_LEN, USERNAME_MAX_LEN, USERNAME_MIN_LEN } from '#lib/constants.js';
	import { lastActiveLine, linkLine } from '#lib/admin-lines.js';
	import { PRODUCT } from '#lib/product.js';
	import { pageForms } from '#lib/saved.svelte.js';
	import type { AdminParent, ParentLink } from '#lib/types.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const forms = pageForms();
	// The answer that the page came with, to a form sent without JavaScript: later ones to Disable are in its dialog.
	const first = untrack(() => form);
	let creating = $state(untrack(() => !!form?.values));
	let link = $state.raw<NamedLink>();
	let disabling = $state.raw<AdminParent>();

	const fieldError = (f: string) => (form?.field === f ? form.message : null);
	const createError = $derived(form && form.field === null && form.message ? form.message : null);
	const values = $derived(form?.values ?? null);
	const nameOf = (id: string) => data.parents.find((p) => p.id === id)?.displayName ?? '';
	/** The answer to one of p's own forms. */
	const answerFor = (p: AdminParent) => (form?.id === p.id && !form.created ? form : null);
	function refusalFor(p: AdminParent) {
		const answer = answerFor(p);
		if (answer?.code === 'sole_guardian')
			return `${p.displayName} is the only guardian of at least one child. Another guardian must be added first.`;
		return answer?.code === 'gone' ? 'That parent no longer exists' : (answer?.message ?? null);
	}
	const UNLINKED = 'Single sign-on unlinked. Their sessions and notification devices were removed.';
	const SAID = {
		disabled: (p: AdminParent) => `Disabled ${p.displayName}`,
		enabled: (p: AdminParent) => `Enabled ${p.displayName}`,
		unlinked: () => UNLINKED
	};
	type Status = 'active' | 'invited' | 'disabled';
	const STATUS_LABEL: Record<Status, string> = {
		active: 'Active',
		invited: 'Invited',
		disabled: 'Disabled'
	};
	const FILTERS: [string, string][] = [
		['all', 'All'],
		['active', 'Active'],
		['invited', 'Invited'],
		['disabled', 'Disabled']
	];
	// The activity and link lines are read against this clock.
	const now = new Date();
	const status = (p: AdminParent): Status =>
		p.disabled ? 'disabled' : p.hasPassword ? 'active' : 'invited';
	const count = (s: Status) => data.parents.filter((p) => status(p) === s).length;
	const counts = $derived(
		[
			`${data.parents.length} ${data.parents.length === 1 ? 'parent' : 'parents'}`,
			`${count('active')} active`,
			...(count('invited') ? [`${count('invited')} invited`] : []),
			...(count('disabled') ? [`${count('disabled')} disabled`] : [])
		].join(' · ')
	);
	const shown = $derived.by(() => {
		const f = page.url.searchParams.get('show');
		return FILTERS.some(([k]) => k === f) ? f : 'all';
	});
	const rows = $derived(data.parents.filter((p) => shown === 'all' || status(p) === shown));
</script>

<svelte:head>
	<title>Parents · {PRODUCT}</title>
</svelte:head>

{#snippet shownOnce(link: ParentLink, name: string)}
	<div
		role="region"
		aria-label="One-time link"
		class="flex basis-full flex-col gap-3 rounded-xl border bg-card p-4"
	>
		<LinkFields link={{ ...link, name }} />
	</div>
{/snippet}

<LinkSheet {link} onclose={() => (link = undefined)} />
{#if disabling}
	<DisableDialog
		parent={disabling}
		refusal={refusalFor(disabling)}
		onclose={() => (disabling = undefined)}
	/>
{/if}

<!-- eslint-disable svelte/no-navigation-without-resolve -- the filter is a query on this page -->
<div
	class="mt-6.5 flex max-w-[720px] flex-col gap-3.5 xl:mx-auto xl:grid xl:w-[920px] xl:max-w-none xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6 xl:gap-y-[18px]"
>
	<div class="flex flex-wrap items-center gap-x-2 gap-y-3.5 xl:col-span-2">
		<h1 class="min-w-0 flex-1">Parents</h1>
		<details class="peer" bind:open={creating}>
			<summary
				class="{buttonVariants()} cursor-pointer list-none [&::-webkit-details-marker]:hidden"
				>Create parent</summary
			>
		</details>
		<form
			method="POST"
			action="?/create"
			class="hidden basis-full flex-col gap-3 rounded-2xl border bg-card p-4 peer-open:flex"
			novalidate
			use:enhance={forms.stays({
				at: 'create',
				done: (sent, element, data) => {
					link = { ...data?.link, name: String(sent.get('display_name')).trim() };
					element.reset();
					creating = false;
				}
			})}
		>
			{#if fieldError('username') || fieldError('display_name')}
				<Alert.Root variant="destructive" role="alert">Check the fields with a message.</Alert.Root>
			{/if}
			<div class="flex flex-col gap-1.5">
				<Label for="username" class="text-xs">Username</Label>
				<Input
					id="username"
					name="username"
					autocomplete="off"
					autocapitalize="none"
					maxlength={USERNAME_MAX_LEN}
					value={values?.username ?? ''}
					required
					aria-invalid={fieldError('username') ? 'true' : undefined}
					aria-describedby="username-help{fieldError('username') ? ' username-error' : ''}"
				/>
				<p id="username-help" class="text-xs text-muted-foreground">
					{USERNAME_MIN_LEN} to {USERNAME_MAX_LEN} characters: a–z, 0–9, dot, underscore or hyphen
				</p>
				{#if fieldError('username')}
					<p id="username-error" class={ERROR_CLASS}>{fieldError('username')}</p>
				{/if}
			</div>
			<div class="flex flex-col gap-1.5">
				<Label for="display_name" class="text-xs">Display name</Label>
				<Input
					id="display_name"
					name="display_name"
					maxlength={DISPLAY_NAME_MAX_LEN}
					value={values?.displayName ?? ''}
					required
					aria-invalid={fieldError('display_name') ? 'true' : undefined}
					aria-describedby="display_name-help{fieldError('display_name')
						? ' display_name-error'
						: ''}"
				/>
				<p id="display_name-help" class="text-xs text-muted-foreground">
					1 to {DISPLAY_NAME_MAX_LEN} characters
				</p>
				{#if fieldError('display_name')}
					<p id="display_name-error" class={ERROR_CLASS}>{fieldError('display_name')}</p>
				{/if}
			</div>
			{#if createError}
				<Alert.Root variant="destructive" role="alert">{createError}</Alert.Root>
			{/if}
			<SaveAlert told={forms.told('create')} />
			<Button type="submit">Create parent</Button>
		</form>
		{#if form?.created && form.link}{@render shownOnce(form.link, nameOf(form.id))}{/if}
	</div>

	<div class="-mt-1.5 flex flex-col gap-1.5 xl:col-span-2">
		<div aria-hidden="true" class="border-t"></div>
		<p class="text-sm text-muted-foreground">{counts}</p>
		{#if data.kidsWithoutGuardian}
			<!-- Spec §8.3: a child left without an active guardian is counted here, never named. -->
			<p class="text-sm font-semibold">
				{data.kidsWithoutGuardian}
				{data.kidsWithoutGuardian === 1 ? 'child has' : 'children have'} no active guardian
			</p>
		{/if}
	</div>

	<Alert.Root role="note" class="xl:col-span-2">
		<p>
			<b>What this screen can do.</b> Create parents, issue a one-time invite or reset link, and disable
			or enable parents. It never shows children or their names.
		</p>
	</Alert.Root>

	<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
		<div role="group" aria-label="Show" class="flex flex-wrap gap-2">
			{#each FILTERS as [key, label] (key)}
				<a
					href="?show={key}"
					aria-current={shown === key ? 'true' : undefined}
					class="{buttonVariants({ variant: 'outline' })} aria-[current=true]:border-primary aria-[current=true]:bg-accent aria-[current=true]:font-semibold"
				>
					{#if shown === key}<CheckIcon aria-hidden="true" class="size-3.5" />{/if}{label}
				</a>
			{/each}
		</div>
		{#if rows.length === 0}
			<div class="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">
				Nobody matches this filter.
			</div>
		{/if}
		<ul class="flex flex-col gap-3.5 xl:gap-[18px]">
			{#each rows as p (p.id)}
				{@const s = status(p)}
				{@const answer = answerFor(p)}
				{@const refusal = refusalFor(p)}
				<li id="parent-{p.id}" class="flex flex-col gap-2 rounded-2xl border bg-card p-4">
					<div class="flex flex-wrap items-center gap-2">
						<p class="text-base font-semibold [overflow-wrap:anywhere]">{p.displayName}</p>
						<Badge
							class={s === 'disabled'
								? 'border-[1.5px] border-dashed border-foreground text-foreground'
								: ''}>{STATUS_LABEL[s]}</Badge
						>
						{#if p.ssoLinked}<Badge>Single sign-on</Badge>{/if}
					</div>
					<p class="font-mono text-[13px] [overflow-wrap:anywhere] text-muted-foreground">
						{p.username}
					</p>
					<p class="text-[13px] text-muted-foreground">{lastActiveLine(p, now)}</p>
					{#if p.link}
						<p class="text-[13px] [overflow-wrap:anywhere] text-muted-foreground">
							{linkLine(p.link, now)}
						</p>
					{/if}
					{#if answer?.done}
						<Alert.Root role="status">{SAID[answer.done](p)}</Alert.Root>
					{/if}
					{#if answer?.link}{@render shownOnce(answer.link, p.displayName)}{/if}
					{#if refusal && !disabling}
						<Alert.Root variant="destructive" role="alert" class="[overflow-wrap:anywhere]">
							{refusal}
						</Alert.Root>
					{/if}
					<SaveAlert told={forms.told(p.id)} />
					<div class="flex flex-wrap items-start gap-2">
						{#if s !== 'disabled'}
							<form
								method="POST"
								action="?/link#parent-{p.id}"
								use:enhance={forms.stays({
									at: p.id,
									done: (_sent, _form, data) => (link = { ...data?.link, name: p.displayName })
								})}
							>
								<input type="hidden" name="parent_id" value={p.id} />
								<Button type="submit" variant="outline">
									New {s === 'invited' ? 'invite' : 'reset'} link<span class="sr-only">
										for {p.displayName}
									</span>
								</Button>
							</form>
							<!-- Two steps without JavaScript: the button exists only inside the opened details. -->
							<details
								class="open:w-full"
								open={form === first && answer?.code === 'sole_guardian'}
							>
								<summary
									aria-haspopup="dialog"
									class="{buttonVariants({
										variant: 'outline'
									})} w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"
									onclick={(e) => {
										e.preventDefault();
										disabling = p;
									}}
								>Disable<span class="sr-only"> {p.displayName}</span></summary
								>
								<form
									method="POST"
									action="?/disable#parent-{p.id}"
									class="mt-2 flex flex-col gap-3 rounded-xl border-[1.5px] border-destructive bg-card p-3"
								>
									<input type="hidden" name="parent_id" value={p.id} />
									<Consequences name={p.displayName} />
									<Button type="submit" variant="destructive">Disable {p.displayName}</Button>
								</form>
							</details>
						{:else}
							<form
								method="POST"
								action="?/enable#parent-{p.id}"
								use:enhance={forms.stays({ at: p.id, said: SAID.enabled(p), guarded: true })}
							>
								<input type="hidden" name="parent_id" value={p.id} />
								<Button type="submit" variant="outline"
									>Enable<span class="sr-only"> {p.displayName}</span></Button
								>
							</form>
						{/if}
						{#if p.ssoLinked}
							<details class="open:w-full">
								<summary
									class="{buttonVariants({
										variant: 'outline'
									})} w-fit cursor-pointer list-none [&::-webkit-details-marker]:hidden"
									>Unlink single sign-on<span class="sr-only"> for {p.displayName}</span></summary
								>
								<form
									method="POST"
									action="?/unlink#parent-{p.id}"
									class="mt-2 flex flex-col gap-3 rounded-xl border-[1.5px] border-destructive bg-card p-3"
									use:enhance={forms.stays({ at: p.id, said: UNLINKED })}
								>
									<input type="hidden" name="parent_id" value={p.id} />
									<ul class="list-disc pl-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
										<li>
											{p.displayName} is signed out everywhere and their notification devices are removed.
										</li>
										<li>Their password still works, if they have one.</li>
									</ul>
									<Button type="submit" variant="destructive"
										>Unlink single sign-on<span class="sr-only"> for {p.displayName}</span></Button
									>
								</form>
							</details>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</div>

	<div class="contents xl:flex xl:flex-col xl:gap-[18px]">
		<p class="text-[12.5px] leading-normal text-muted-foreground">
			The admin’s own username can’t be changed. The operator resets the admin password with the
			admin command; that signs the admin out.
		</p>
		<form method="POST" action="/logout">
			<Button type="submit" variant="outline" class="w-full">Sign out of admin</Button>
		</form>
	</div>
</div>
