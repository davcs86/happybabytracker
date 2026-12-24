<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import { ERROR_CLASS } from '#lib/components/field.js';
	import { Alert, Badge, Button, FormFrame, Input, Label, loadAgain } from '@hom3lab/tenant-kit-ui';
	import { reloadSheet } from '#lib/drawer.js';
	import { saved, sheetOpen, stays, type Undo } from '#lib/saved.svelte.js';
	import { PRODUCT } from '#lib/product.js';
	import type { Grant, Role } from '#lib/types.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const ROLES: [Role, string][] = [
		['caregiver', 'Caregiver'],
		['guardian', 'Guardian']
	];
	const roleLabel = (r: Role) => (r === 'guardian' ? 'Guardian' : 'Caregiver');
	const fieldError = (f: string) =>
		form?.action === 'add' && 'field' in form && form.field === f ? form.message : null;
	const pageError = $derived(
		form && 'message' in form && (form.action !== 'add' || !form.field) ? form.message : null
	);
	// A disabled guardian does not count, as on the server.
	const onlyGuardian = $derived(
		data.grants.filter((g) => g.role === 'guardian' && !g.disabled).length === 1
	);
	// An undo posts to this page's own actions, whichever page the sheet opened over.
	const action = (name: string) => `/kids/${data.kid.id}/access?/${name}`;

	// The person's until Give access has worked: each change loads the list that stands beside it.
	let username = $state(
		untrack(() => (form?.action === 'add' && 'username' in form ? (form.username ?? '') : ''))
	);
	let role = $state<Role>('caregiver');
	let gone = false;
	onDestroy(() => (gone = true));
	// The list is on this form page or in its sheet; the page under it loads too, once no sheet is open.
	const again = () =>
		new Promise<void>((done) => {
			const load = sheetOpen() ? reloadSheet : refreshAll;
			if (gone) done();
			else loadAgain(() => load().finally(done));
			loadAgain();
		});
	// The role is the one before the change: the list may have loaded again by its answer.
	const asBefore = (username: string, before: Role, undone: string): Undo => ({
		action: action('role'),
		fields: { username, role: before },
		undone
	});
	const undoOf = (g: Grant, undone: string) => () => {
		const back = asBefore(g.username, g.role, undone);
		return () => back;
	};
	const CARD = 'flex flex-col gap-3 rounded-2xl border bg-card p-4';
</script>

<FormFrame
	class="mt-5 flex flex-col gap-[18px] xl:grid xl:grid-cols-[448px_448px] xl:items-start xl:gap-x-6"
	documentTitle="Access · {PRODUCT}"
>
	{#snippet chrome()}
		<div class="flex flex-col gap-1.5 xl:col-span-2">
			<h1>Access</h1>
			<p class="text-sm leading-snug [overflow-wrap:anywhere] text-muted-foreground">
				Who can see {data.kid.name}
			</p>
		</div>
	{/snippet}
	{#if pageError}
		<Alert.Root variant="destructive" role="alert" class="xl:col-span-2">{pageError}</Alert.Root>
	{/if}

	<div class="contents xl:block">
		<section aria-labelledby="people-heading" class={CARD}>
			<h2 id="people-heading" class="text-base font-semibold">People with access</h2>
			<p class="text-[13px] leading-normal [overflow-wrap:anywhere] text-muted-foreground">
				Guardians can change who sees {data.kid.name}. Caregivers can log, view and export. A child
				always keeps at least one active guardian.
			</p>
			<ul aria-label="People with access" class="flex flex-col">
				{#each data.grants as g (g.parentId)}
					{@const self = g.parentId === data.me}
					{@const target = g.role === 'guardian' ? 'caregiver' : 'guardian'}
					<li class="flex flex-col gap-2 border-t py-3 last:pb-0">
						<div class="flex flex-wrap items-center gap-2">
							<span class="font-medium [overflow-wrap:anywhere]">{g.displayName}</span>
							<Badge>{roleLabel(g.role)}</Badge>
							{#if self}<Badge>You</Badge>{/if}
							{#if g.disabled}<Badge
									class="border-[1.5px] border-dashed border-foreground text-foreground"
									>Account disabled</Badge
								>{/if}
						</div>
						<span class="font-mono text-[12.5px] [overflow-wrap:anywhere] text-muted-foreground"
							>{g.username}</span
						>
						{#if self}
							{#if onlyGuardian && g.role === 'guardian'}
								<p class="text-[13px] leading-normal text-muted-foreground">
									You are {data.kid.name}’s only active guardian. Give another person guardian
									access before you leave or change your role.
								</p>
							{:else}
								<DeleteReveal
									look="row"
									action="?/remove"
									trigger="Leave"
									confirm="Leave {data.kid.name}"
									message={null}
									submit={saved('You left', { follow: true })}
								>
									<input type="hidden" name="parent_id" value={g.parentId} />
									<p>
										You will stop seeing {data.kid.name}. Entries stay for everyone else, and a
										guardian can invite you again.
									</p>
								</DeleteReveal>
							{/if}
						{:else}
							<div class="flex flex-wrap gap-2">
								<form
									method="POST"
									action="?/role"
									use:enhance={stays({ undo: undoOf(g, 'Role restored'), again, guarded: true })}
								>
									<input type="hidden" name="username" value={g.username} />
									<input type="hidden" name="role" value={target} />
									<Button type="submit" variant="outline">
										<span aria-hidden="true">Make {target}</span>
										<span class="sr-only">Make {g.displayName} a {target}</span>
									</Button>
								</form>
								<form
									method="POST"
									action="?/remove"
									use:enhance={stays({ undo: undoOf(g, 'Access restored'), again, guarded: true })}
								>
									<input type="hidden" name="parent_id" value={g.parentId} />
									<Button type="submit" variant="outline">
										<span aria-hidden="true">Remove access</span>
										<span class="sr-only">Remove {g.displayName}’s access to {data.kid.name}</span>
									</Button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	</div>

	<div class="contents xl:block">
		<section aria-labelledby="add-heading" class={CARD}>
			<h2 id="add-heading" class="text-base font-semibold">Add a person</h2>
			<p class="text-[13px] leading-normal [overflow-wrap:anywhere] text-muted-foreground">
				Give an existing parent access to {data.kid.name}. Parent accounts are created by the admin.
				A guardian can change the role later.
			</p>
			<form
				method="POST"
				action="?/add"
				class="flex flex-col gap-4"
				novalidate
				use:enhance={stays({
					undo:
						() =>
						({ data: given }) => {
							if (given?.before)
								return asBefore(given.before.username, given.before.role, 'Role restored');
							if (!given?.parentId) return null;
							return {
								action: action('remove'),
								fields: { parent_id: given.parentId },
								undone: 'Access removed'
							};
						},
					done: () => {
						username = '';
						role = 'caregiver';
					},
					again
				})}
			>
				<div class="grid gap-1.5">
					<Label for="add-username">Parent’s username</Label>
					<Input
						id="add-username"
						name="username"
						autocomplete="off"
						autocapitalize="none"
						bind:value={username}
						required
						aria-invalid={fieldError('username') ? 'true' : undefined}
						aria-describedby={fieldError('username') ? 'add-username-error' : undefined}
					/>
					{#if fieldError('username')}
						<p id="add-username-error" class={ERROR_CLASS}>{fieldError('username')}</p>
					{/if}
				</div>
				<fieldset
					role="radiogroup"
					aria-labelledby="add-role-legend"
					class="flex flex-col"
					aria-invalid={fieldError('role') ? 'true' : undefined}
					aria-describedby={fieldError('role') ? 'add-role-error' : undefined}
				>
					<legend id="add-role-legend" class="mb-1 p-0 text-[13px] text-muted-foreground"
						>Role</legend
					>
					{#each ROLES as [value, label] (value)}
						<label class="flex min-h-11 items-center gap-3 text-[15px]">
							<input
								type="radio"
								name="role"
								{value}
								bind:group={role}
								class="size-5 shrink-0 accent-primary"
							/>
							{label}
						</label>
					{/each}
					{#if fieldError('role')}
						<p id="add-role-error" class="{ERROR_CLASS} mt-1">{fieldError('role')}</p>
					{/if}
				</fieldset>
				<Button type="submit">Give access</Button>
			</form>
		</section>
	</div>
</FormFrame>
