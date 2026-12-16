<script lang="ts">
	import SetPasswordPage from '../../../lib/components/SetPasswordPage.svelte';
	import { RESET_VALIDITY } from '../../../lib/constants.js';

	let { data, form } = $props();
</script>

<SetPasswordPage
	heading="Set a new password"
	description="Choose a new password. Your other devices will be signed out."
	lifetime={RESET_VALIDITY}
	page={data}
	{form}
/>
