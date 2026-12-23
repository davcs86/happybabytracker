<script lang="ts">
	import Field from '#lib/components/entry/Field.svelte';
	import { ERROR_CLASS, SELECT_CLASS } from '#lib/components/field.js';
	import { Input, Label } from '@hom3lab/tenant-kit-ui';
	import { LENGTH_UNITS, WEIGHT_UNITS } from '#lib/constants.js';

	let {
		values,
		error,
		birthDate,
		today,
		edit = false,
		prefix = ''
	}: {
		values: Record<string, string>;
		error: (name: string) => string | null;
		birthDate: string;
		today: string;
		edit?: boolean;
		// Prepended to every name and id, so several blocks share one form; values and error stay unprefixed.
		prefix?: string;
	} = $props();

	const ORIGINALS = [
		'measured_on',
		'weight_unit',
		'weight_kg',
		'weight_lb',
		'weight_oz',
		'length_unit',
		'length',
		'head_unit',
		'head'
	] as const;
	const FLIP_HINT = 'Changing the unit reads the number in the new unit';

	// "Enter at least one" marks every measure's texts, as no single one is wrong.
	const MEASUREMENTS_ERROR = $derived(`${prefix}growth-measurements-error`);
	const invalid = (name: string) =>
		error(name) || error('measurements') ? ('true' as const) : undefined;
	const describedBy = (own: string | undefined) =>
		[own, error('measurements') ? MEASUREMENTS_ERROR : null].filter(Boolean).join(' ') || undefined;
	const weightDescribedBy = $derived(
		describedBy(error('weight') ? `${prefix}growth-weight-error` : undefined)
	);
</script>

<div class="flex flex-col gap-[18px]">
	<Field id="{prefix}growth-measured_on" label="Date" error={error('measured_on')}>
		{#snippet children(control)}
			<Input
				{...control}
				name="{prefix}measured_on"
				type="date"
				value={values.measured_on}
				min={birthDate}
				max={today}
				required
			/>
		{/snippet}
	</Field>

	<fieldset class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
		<legend class="mb-2 p-0 text-xs text-muted-foreground">Measurements · fill at least one</legend>
		{#if error('measurements')}
			<p id={MEASUREMENTS_ERROR} class={ERROR_CLASS} role="alert">
				{error('measurements')}
			</p>
		{/if}

		<!-- CSS shows the texts the chosen unit uses, so this works without JavaScript. -->
		<div class="group/weight flex min-w-0 flex-col gap-2">
			<div class="flex items-end gap-2">
				<div
					class="hidden min-w-0 flex-1 flex-col gap-1 group-has-[option[value=kg]:checked]/weight:flex"
				>
					<Label for="{prefix}growth-weight_kg">Weight, kilograms</Label>
					<Input
						id="{prefix}growth-weight_kg"
						name="{prefix}weight_kg"
						inputmode="decimal"
						autocomplete="off"
						value={values.weight_kg}
						aria-invalid={invalid('weight')}
						aria-describedby={weightDescribedBy}
					/>
				</div>
				<div class="hidden min-w-0 flex-1 gap-2 group-has-[option[value=lb]:checked]/weight:flex">
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<Label for="{prefix}growth-weight_lb">Weight, pounds</Label>
						<Input
							id="{prefix}growth-weight_lb"
							name="{prefix}weight_lb"
							inputmode="numeric"
							autocomplete="off"
							value={values.weight_lb}
							aria-invalid={invalid('weight')}
							aria-describedby={weightDescribedBy}
						/>
					</div>
					<div class="flex min-w-0 flex-1 flex-col gap-1">
						<Label for="{prefix}growth-weight_oz">Ounces</Label>
						<Input
							id="{prefix}growth-weight_oz"
							name="{prefix}weight_oz"
							inputmode="decimal"
							autocomplete="off"
							value={values.weight_oz}
							aria-invalid={invalid('weight')}
							aria-describedby={weightDescribedBy}
						/>
					</div>
				</div>
				<div class="w-24 shrink-0">
					<label for="{prefix}growth-weight_unit" class="sr-only">Weight unit</label>
					<select
						id="{prefix}growth-weight_unit"
						name="{prefix}weight_unit"
						class={SELECT_CLASS}
						value={values.weight_unit}
						aria-invalid={invalid('weight')}
					>
						{#each WEIGHT_UNITS as unit (unit)}
							<option value={unit}>{unit}</option>
						{/each}
					</select>
				</div>
			</div>
			{#if error('weight')}
				<p id="{prefix}growth-weight-error" class={ERROR_CLASS} role="alert">{error('weight')}</p>
			{/if}
		</div>

		{#each [['length', 'Length or height', 'Length unit'], ['head', 'Head circumference', 'Head circumference unit']] as [name, measure, unitLabel] (name)}
			<div class="group/length">
				<Field id="{prefix}growth-{name}" error={error(name)} hint={edit ? FLIP_HINT : null}>
					{#snippet label()}
						<!-- CSS shows the unit that is chosen, here too. -->
						<span>
							{measure},
							<span class="hidden group-has-[option[value=cm]:checked]/length:inline">
								centimeters
							</span><span class="hidden group-has-[option[value=in]:checked]/length:inline">
								inches
							</span>
						</span>
					{/snippet}
					{#snippet children(control)}
						<div class="flex gap-2">
							<div class="min-w-0 flex-1">
								<Input
									{...control}
									name="{prefix}{name}"
									inputmode="decimal"
									autocomplete="off"
									value={values[name]}
									aria-invalid={invalid(name)}
									aria-describedby={describedBy(control['aria-describedby'])}
								/>
							</div>
							<div class="w-24 shrink-0">
								<label for="{prefix}growth-{name}_unit" class="sr-only">{unitLabel}</label>
								<select
									id="{prefix}growth-{name}_unit"
									name="{prefix}{name}_unit"
									class={SELECT_CLASS}
									value={values[`${name}_unit`]}
									aria-invalid={invalid(name)}
								>
									{#each LENGTH_UNITS as unit (unit)}
										<option value={unit}>{unit}</option>
									{/each}
								</select>
							</div>
						</div>
					{/snippet}
				</Field>
			</div>
		{/each}
	</fieldset>
</div>

<div class="xl:row-span-2">
	<Field id="{prefix}growth-note" label="Note" error={error('note')}>
		{#snippet children(control)}
			<Input {...control} name="{prefix}note" autocomplete="off" value={values.note} />
		{/snippet}
	</Field>
	{#if values.measured_on_original !== undefined}
		{#each ORIGINALS as name (name)}
			<input type="hidden" name="{prefix}{name}_original" value={values[`${name}_original`]} />
		{/each}
	{/if}
</div>
