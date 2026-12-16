<script lang="ts">
	import { PageHeader } from '@hom3lab/tenant-kit-ui';
	import { appName } from '../../lib/app.js';

	let { data } = $props();
</script>

<svelte:head><title>{appName}</title></svelte:head>

<!-- The web manifest's name: the one-word appName cannot wrap at 390 px and 200 % text. -->
<PageHeader title="Happy Baby Tracker" description="Signed in as {data.user.username}" />
