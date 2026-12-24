<script lang="ts">
	import { tick } from 'svelte';
	import Field from '#lib/components/entry/Field.svelte';
	import { ERROR_CLASS, SELECT_CLASS } from '#lib/components/field.js';
	import { Input } from '@hom3lab/tenant-kit-ui';
	import type { VaccineCatalogue } from '#lib/types.js';
	import type { VaccineShot } from '#lib/vaccines.js';

	let {
		values,
		error,
		catalogue,
		birthDate,
		today,
		shots = null,
		shotsTicked = false,
		fullForm = null,
		prefix = ''
	}: {
		values: { antigens: string[] } & Record<string, string | string[] | undefined>;
		error: (name: string) => string | null;
		catalogue: VaccineCatalogue;
		birthDate: string;
		today: string;
		// The open shots, a row each; null lists the whole catalogue instead.
		shots?: VaccineShot[] | null;
		// The form was opened from a visit, whose open shots are ticked.
		shotsTicked?: boolean;
		// The full form's address, in the sheet: there only the open shots and what is ticked are listed.
		fullForm?: string | null;
		// Prepended to every name and id, so several blocks share one form; values and error stay unprefixed.
		prefix?: string;
	} = $props();

	const ORIGINALS = ['given_on', 'antigens', 'lot', 'product', 'note'] as const;
	const ANTIGENS_ERROR = $derived(`${prefix}vaccine-antigens-error`);
	const text = (name: string) => {
		const v = values[name];
		return typeof v === 'string' ? v : '';
	};

	const ids = (joined: string) => joined.split(',');
	const posted = $derived(Array.isArray(values.shots) ? values.shots : []);
	// A ticked shot that is no longer open is still ticked, as its vaccines.
	const closed = $derived(posted.filter((p) => !shots?.some((s) => s.antigens === p)));
	const ticked = $derived([...values.antigens, ...closed.flatMap(ids)]);
	// Listed because a chosen product names them.
	let byProduct = $state<string[]>([]);
	const others = $derived(
		catalogue.antigens.filter(({ id }) => {
			if (!shots || ticked.includes(id) || byProduct.includes(id)) return true;
			return !fullForm && !shots.some((s) => s.antigens === id);
		})
	);

	// The boxes that the chosen product ticked, until the person changes one: another product takes these back.
	const productTicks = new Set<HTMLInputElement>();

	// Progressive: without JavaScript the shortcut does nothing and the antigens are ticked by hand.
	async function chooseProduct(e: Event & { currentTarget: HTMLSelectElement }) {
		const { form, selectedOptions } = e.currentTarget;
		let rest = ids(selectedOptions[0]?.dataset.antigens ?? '');
		const boxes = (name: string) =>
			form?.querySelectorAll<HTMLInputElement>(`input[name="${prefix}${name}"]`) ?? [];
		const check = (box: HTMLInputElement) => {
			if (!box.checked) productTicks.add(box);
			box.checked = true;
		};
		for (const box of productTicks) box.checked = false;
		productTicks.clear();
		const covered: string[] = [];
		for (const box of boxes('shots')) {
			if (!ids(box.value).every((a) => rest.includes(a))) continue;
			check(box);
			covered.push(...ids(box.value));
		}
		rest = rest.filter((a) => !covered.includes(a));
		if (shots) {
			byProduct = [...byProduct, ...rest];
			await tick();
		}
		for (const box of boxes('antigens')) if (rest.includes(box.value)) check(box);
	}
</script>

<div class="flex flex-col gap-3.5">
	<Field id="{prefix}vaccine-given_on" label="Date given" error={error('given_on')}>
		{#snippet children(control)}
			<Input
				{...control}
				name="{prefix}given_on"
				type="date"
				value={text('given_on')}
				min={birthDate}
				max={today}
				required
			/>
		{/snippet}
	</Field>

	<Field id="{prefix}vaccine-product_shortcut" label="Product shortcut">
		{#snippet children(control)}
			<select
				{...control}
				name="{prefix}product_shortcut"
				class={SELECT_CLASS}
				onchange={chooseProduct}
			>
				<option value="">Choose a product</option>
				{#each catalogue.products as p (p.id)}
					<option value={p.id} data-antigens={p.antigens.join(',')}>{p.name}</option>
				{/each}
			</select>
		{/snippet}
	</Field>

	{#snippet antigenRows()}
		{#each others as a (a.id)}
			<label
				class="flex min-h-12 items-center gap-3 rounded-xl border bg-card px-3 text-[14.5px] [overflow-wrap:anywhere]"
			>
				<input
					type="checkbox"
					name="{prefix}antigens"
					value={a.id}
					checked={ticked.includes(a.id)}
					onchange={(e) => productTicks.delete(e.currentTarget)}
					aria-invalid={error('antigens') ? 'true' : undefined}
					aria-describedby={error('antigens') ? ANTIGENS_ERROR : undefined}
					class="size-5 shrink-0 accent-primary"
				/>
				{a.name}
			</label>
		{/each}
	{/snippet}

	<fieldset
		class="flex flex-col gap-2"
		aria-describedby={error('antigens') ? ANTIGENS_ERROR : undefined}
	>
		<legend class="mb-1.5 text-[13px] text-muted-foreground"
			>Vaccines given{shots ? ' · one row per shot' : ''}{shotsTicked
				? ', ticked when open'
				: ''}</legend
		>
		{#if error('antigens')}
			<p id={ANTIGENS_ERROR} class={ERROR_CLASS} role="alert">{error('antigens')}</p>
		{/if}
		{#if shots}
			{#each shots as shot (shot.antigens)}
				<label
					class="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2 has-checked:border-primary"
				>
					<input
						type="checkbox"
						name="{prefix}shots"
						value={shot.antigens}
						checked={posted.includes(shot.antigens)}
						onchange={(e) => productTicks.delete(e.currentTarget)}
						aria-invalid={error('antigens') ? 'true' : undefined}
						aria-describedby={error('antigens') ? ANTIGENS_ERROR : undefined}
						class="size-5 shrink-0 accent-primary"
					/>
					<span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
						<span class="block text-[14.5px] font-semibold">{shot.title}</span>
						<span class="block text-xs text-muted-foreground">{shot.detail}</span>
					</span>
				</label>
			{/each}
			{#if shots.length === 0}
				<p class="text-[13.5px] text-muted-foreground">Nothing is open right now.</p>
			{/if}
		{/if}
		{#if !shots || fullForm}{@render antigenRows()}{/if}
	</fieldset>

	{#if shots && fullForm}
		<p class="text-xs text-muted-foreground">
			Need a vaccine that is not listed?
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolved it -->
			<a href={fullForm} class="inline-flex min-h-11 items-center underline"
				>Open “Other vaccines” on the full form</a
			>
		</p>
	{:else if shots}
		<fieldset class="flex flex-col gap-2">
			<legend class="mb-1.5 text-[13px] text-muted-foreground">Other vaccines</legend>
			{@render antigenRows()}
		</fieldset>
	{/if}
</div>

<div class="flex flex-col gap-3.5 xl:row-span-2">
	<Field id="{prefix}vaccine-lot" label="Lot number" error={error('lot')}>
		{#snippet children(control)}
			<Input {...control} name="{prefix}lot" autocomplete="off" value={text('lot')} />
		{/snippet}
	</Field>

	<Field id="{prefix}vaccine-product" label="Product name" error={error('product')}>
		{#snippet children(control)}
			<Input {...control} name="{prefix}product" autocomplete="off" value={text('product')} />
		{/snippet}
	</Field>

	<Field id="{prefix}vaccine-note" label="Note" error={error('note')}>
		{#snippet children(control)}
			<Input {...control} name="{prefix}note" autocomplete="off" value={text('note')} />
		{/snippet}
	</Field>
</div>

{#if values.given_on_original !== undefined}
	{#each ORIGINALS as name (name)}
		<input type="hidden" name="{prefix}{name}_original" value={text(`${name}_original`)} />
	{/each}
{/if}
