<script lang="ts">
	import { PageHeader } from '@hom3lab/tenant-kit-ui';
	import DetailsPanel from '#lib/components/account/DetailsPanel.svelte';

	let { data, form } = $props();
</script>

<svelte:head><title>Details · happybabytracker</title></svelte:head>

<div class="flex max-w-md flex-col gap-3">
	<PageHeader title="Details" back={{ href: '/account', label: 'Account' }} />
	<DetailsPanel parent={data.parent} form={form?.details ?? null} />
</div>
