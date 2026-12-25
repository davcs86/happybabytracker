<script lang="ts">
	// What disabling a parent does, in its dialog and without JavaScript in the parent's row.
	let { name }: { name: string } = $props();
</script>

<ul class="list-disc pl-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
	<li>{name} is signed out everywhere and can’t sign in.</li>
	<li>Entries they logged stay and keep their name.</li>
	<li>You can enable the account again any time.</li>
</ul>
