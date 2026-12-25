<script lang="ts">
	import { fieldErrors } from '#lib/components/field.js';
	import TrackerForm from '#lib/components/entry/TrackerForm.svelte';
	import { TRACKER_TITLE } from '#lib/constants.js';
	import { advancedToggle } from '#lib/entry-edit.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const values = $derived(form?.values ?? data.values);
	const error = $derived(fieldErrors(form));
	const title = $derived(TRACKER_TITLE[data.kind].log);
	const toggle = $derived(advancedToggle(data.kind, values.advanced === '1'));
</script>

<TrackerForm
	kid={data.kid}
	kind={data.kind}
	stage="new"
	requestKey={form?.key ?? data.key}
	{title}
	zone={data.kid.timeZone}
	{values}
	{error}
	{toggle}
	message={form && !form.field ? form.message : null}
	refused={!!form?.field}
	running={!!form && 'running' in form}
/>
