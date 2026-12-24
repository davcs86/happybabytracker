<script lang="ts">
	import {
		Alert,
		Button,
		Field,
		Input,
		SetPasswordForm,
		type PasswordProblem
	} from '@hom3lab/tenant-kit-ui';
	import { MIN_PASSWORD_LEN } from '../constants.js';
	import { PRODUCT } from '#lib/product.js';
	import type { SetPasswordPage } from '../set-password.js';

	// An invite or a reset link's page: a new password, single sign-on, or why the link cannot be used.
	let {
		heading,
		description,
		lifetime,
		page,
		form,
		action
	}: {
		heading: string;
		description: string;
		/** How long this kind of link lasts, in words. */
		lifetime: string;
		page: SetPasswordPage;
		/** The action's answer: a refusal's message, of a field or of none, or a link that turned out invalid. */
		form: { message?: string; problems?: PasswordProblem[]; invalid?: boolean } | null;
		/** Where the password form posts; the page's default action without it. */
		action?: string;
	} = $props();

	const invalid = $derived(!page.valid || form?.invalid === true);
	const username = $derived(page.valid ? page.username : '');
</script>

<svelte:head>
	<title>{heading} · {PRODUCT}</title>
</svelte:head>

{#snippet usernameField()}
	<Field label="Username">
		{#snippet children(control)}
			<Input {...control} value={username} autocomplete="username" readonly class="text-muted-foreground" />
		{/snippet}
	</Field>
{/snippet}

<main class="flex min-h-dvh flex-col justify-center bg-background px-5 py-6 text-foreground">
	<div class="mx-auto flex w-full max-w-100 flex-col gap-4">
		<p class="text-base font-bold">{PRODUCT}</p>
		<h1 class="text-(length:--font-size-title) leading-tight font-heading wrap-anywhere">
			{heading}
		</h1>
		{#if !invalid && page.finishBy !== 'off'}
			<p class="text-muted-foreground">{description}</p>
		{/if}
		<div class="flex flex-col gap-3.5 rounded-(--radius-card-section) border bg-card p-4">
			{#if invalid}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Description>
						<b>This link is no longer valid.</b> Ask the person who sent it for a new one. This kind of link
						lasts {lifetime}.
					</Alert.Description>
				</Alert.Root>
				<Button href="/login" variant="outline" size="xl">Go to sign in</Button>
			{:else if page.finishBy === 'off'}
				<Alert.Root variant="destructive" role="alert">
					<Alert.Description>
						{form?.message ?? 'This link works only while password sign-in is on. Ask the person who sent it.'}
					</Alert.Description>
				</Alert.Root>
				<Button href="/login" variant="outline" size="xl">Go to sign in</Button>
			{:else if page.finishBy === 'sso'}
				<form method="POST" action="?/sso" class="flex flex-col gap-3.5">
					{#if form?.message}
						<Alert.Root role="alert" variant="destructive">
							<Alert.Description>{form.message}</Alert.Description>
						</Alert.Root>
					{/if}
					{@render usernameField()}
					<Button type="submit" size="xl">Continue with single sign-on</Button>
				</form>
			{:else}
				{@render usernameField()}
				<SetPasswordForm
					action={action ?? ''}
					minLength={MIN_PASSWORD_LEN}
					error={form?.message}
					errors={form?.problems}
					labels={{ confirm: 'Confirm password' }}
				/>
			{/if}
		</div>
		{#if !invalid && page.finishBy === 'both'}
			<form method="POST" action="?/sso">
				<Button type="submit" variant="outline" size="xl" class="w-full">Continue with single sign-on</Button>
			</form>
		{/if}
	</div>
</main>
