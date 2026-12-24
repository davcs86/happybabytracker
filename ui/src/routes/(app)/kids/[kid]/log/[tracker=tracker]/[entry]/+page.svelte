<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { fieldErrors } from '#lib/components/field.js';
	import DeleteReveal from '#lib/components/DeleteReveal.svelte';
	import TrackerForm from '#lib/components/entry/TrackerForm.svelte';
	import { MAX_SESSION_HOURS, TRACKER_TITLE } from '#lib/constants.js';
	import { saved } from '#lib/saved.svelte.js';
	import { advancedToggle } from '#lib/entry-edit.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const save = $derived(form?.form === 'save' ? form : null);
	const del = $derived(form?.form === 'delete' ? form : null);
	// Once a stale result brings the finished values they stay: the session cannot run again, and
	// enhance keeps the loaded data, so every later failure must still show them.
	let seen = $state<{ entry: string; values: typeof data.values } | null>(null);
	$effect.pre(() => {
		if (save && 'stale' in save) seen = { entry: page.params.entry ?? '', values: save.values };
	});
	const ended = $derived(seen && seen.entry === page.params.entry ? seen.values : null);
	// The originals are the loaded ones (or the finished ones), never the posted.
	const values = $derived({
		...(ended ?? data.values),
		...Object.fromEntries(
			Object.entries(save?.values ?? {}).filter(([name]) => !name.endsWith('_original'))
		)
	});
	const error = $derived(fieldErrors(save));
	const title = $derived(TRACKER_TITLE[data.kind].edit);
	const toggle = $derived(advancedToggle(data.kind, values.advanced === '1'));
</script>

<TrackerForm
	kid={data.kid}
	kind={data.kind}
	stage={data.running && !ended ? 'running' : 'done'}
	{title}
	zone={data.kid.timeZone}
	{values}
	{error}
	{toggle}
	estimate={data.estimate}
	notice={data.overrun
		? `A timer can last at most ${MAX_SESSION_HOURS} hours; set the end time or delete it`
		: null}
	message={save && !save.field ? save.message : null}
	refused={!!save?.field}
>
	{#snippet footer()}
		<DeleteReveal
			look="red"
			class="mt-4"
			trigger="Delete this entry"
			confirm="Yes, delete this entry"
			message={del?.message}
			submit={saved('Entry deleted', {
				// The stored values are the form's own fields: posting them to the create action restores the entry.
				undo: () => ({
					action: `/kids/${data.kid.id}/log/${data.kind}?/save`,
					fields: { ...values },
					undone: 'Entry restored'
				})
			})}
		>
			<p class="text-muted-foreground">
				This removes the entry for everyone with access to {data.kid.name}.
			</p>
		</DeleteReveal>
	{/snippet}
</TrackerForm>
