<script lang="ts" module>
	import type { Units } from '#lib/types.js';

	// The profile's display name and units; posts to /account/profile, whose answer comes back here as form.
	export type DetailsForm = {
		values?: { displayName: string; units: Units };
		field?: string | null;
		message?: string;
	};
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { Alert, Button, Input, Label } from '@hom3lab/tenant-kit-ui';
	import { ERROR_CLASS, SELECT_CLASS } from '#lib/components/field.js';
	import SaveAlert from '#lib/components/SaveAlert.svelte';
	import { DISPLAY_NAME_MAX_LEN } from '#lib/constants.js';
	import { pageForms } from '#lib/saved.svelte.js';
	import type { Parent } from '#lib/types.js';

	let { parent, form }: { parent: Parent | null; form: DetailsForm | null } = $props();

	const UNITS: { key: keyof Units; label: string; options: [string, string][] }[] = [
		{
			key: 'weight',
			label: 'Weight',
			options: [
				['kg', 'kg'],
				['lb', 'lb']
			]
		},
		{
			key: 'length',
			label: 'Length',
			options: [
				['cm', 'cm'],
				['in', 'in']
			]
		},
		{
			key: 'volume',
			label: 'Volume',
			options: [
				['ml', 'ml'],
				['floz', 'fl oz']
			]
		},
		{
			key: 'temp',
			label: 'Temperature',
			options: [
				['c', '°C'],
				['f', '°F']
			]
		}
	];

	const forms = pageForms();
	const profile = $derived(form?.values ?? null);
	const fieldError = (f: string) => (form?.field === f ? (form.message ?? null) : null);
	const pageError = $derived(form && !form.field && form.message ? form.message : null);
	const refused = $derived(!!form?.field);
	const describe = (id: string, error: string | null) => (error ? `${id}-error` : undefined);

</script>

{#if parent}
	<form
		method="POST"
		action="/account/profile?/profile"
		class="flex flex-col gap-3"
		novalidate
		use:enhance={forms.stays({ said: 'Saved', repeats: true })}
	>
		{#if refused}<Alert.Root variant="destructive" role="alert">
				Check the fields with a message.
			</Alert.Root>{/if}
		{#if pageError}<Alert.Root variant="destructive" role="alert">{pageError}</Alert.Root>{/if}
		<div class="flex flex-col gap-1.5">
			<Label for="display_name" class="text-xs">Display name</Label>
			<Input
				id="display_name"
				name="display_name"
				maxlength={DISPLAY_NAME_MAX_LEN}
				value={profile?.displayName ?? parent.displayName}
				required
				aria-invalid={fieldError('display_name') ? 'true' : undefined}
				aria-describedby={describe('display_name', fieldError('display_name'))}
			/>
			{#if fieldError('display_name')}
				<p id="display_name-error" class={ERROR_CLASS}>{fieldError('display_name')}</p>
			{/if}
		</div>
		<div>
			<p class="text-xs text-muted-foreground">Username</p>
			<p class="font-mono text-[15px] [overflow-wrap:anywhere]">{parent.username}</p>
			<p class="text-xs text-muted-foreground">Your username is permanent.</p>
		</div>
		<div class="grid grid-cols-2 gap-3">
			{#each UNITS as unit (unit.key)}
				<div class="flex flex-col gap-1.5">
					<Label for="unit-{unit.key}" class="text-xs">{unit.label}</Label>
					<select
						id="unit-{unit.key}"
						name={unit.key}
						class={SELECT_CLASS}
						value={profile?.units[unit.key] ?? parent.units[unit.key]}
						aria-invalid={fieldError(unit.key) ? 'true' : undefined}
						aria-describedby={describe(`unit-${unit.key}`, fieldError(unit.key))}
					>
						{#each unit.options as [value, label] (value)}
							<option {value}>{label}</option>
						{/each}
					</select>
					{#if fieldError(unit.key)}
						<p id="unit-{unit.key}-error" class={ERROR_CLASS}>{fieldError(unit.key)}</p>
					{/if}
				</div>
			{/each}
		</div>
		<SaveAlert told={forms.told()} />
		<Button type="submit" class="self-start">Save</Button>
	</form>
{:else}
	<p class="text-[13.5px] text-muted-foreground">This account has no parent profile.</p>
{/if}
