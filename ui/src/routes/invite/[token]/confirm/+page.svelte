<script lang="ts">
	import SsoOutcome from '../../../../lib/components/SsoOutcome.svelte';

	let { data } = $props();
</script>

{#if data.failed}
	<SsoOutcome heading="Single sign-on did not complete" message={data.message} back={data.back} />
{:else}
	<SsoOutcome heading="Nothing to confirm" back={{ href: '/login', label: 'Go to sign in' }} />
{/if}
