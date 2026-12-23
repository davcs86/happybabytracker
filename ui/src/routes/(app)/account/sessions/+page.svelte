<script lang="ts">
	import { PageHeader } from '@hom3lab/tenant-kit-ui';
	import DevicesPanel from '#lib/components/account/DevicesPanel.svelte';
	import { PRODUCT } from '#lib/product.js';

	let { data, form } = $props();
</script>

<svelte:head><title>Signed-in devices · {PRODUCT}</title></svelte:head>

<div class="flex max-w-md flex-col gap-3">
	<PageHeader title="Signed-in devices" back={{ href: '/account', label: 'Account' }} />
	<DevicesPanel sessions={data.sessions} form={form?.devices ?? null} />
</div>
