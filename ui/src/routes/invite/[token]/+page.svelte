<script lang="ts">
	import SetPasswordPage from '../../../lib/components/SetPasswordPage.svelte';
	import { INVITE_VALIDITY } from '../../../lib/constants.js';

	let { data } = $props();
</script>

<SetPasswordPage
	heading={data.finishBy === 'sso' ? 'Finish setting up your account' : 'Set your password'}
	description={data.finishBy === 'sso'
		? 'Continue with single sign-on to finish.'
		: 'Choose a password to finish setting up your account.'}
	lifetime={INVITE_VALIDITY}
	page={data}
	form={null}
	action="?/password"
/>
