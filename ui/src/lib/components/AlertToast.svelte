<script lang="ts">
	let { message }: { message: string } = $props();
</script>

<!-- A toast that interrupts (DESIGN 8.1), as the kit's failure toast is, for a failure that no second try helps. -->
<p role="alert" class="py-2 pr-2.5 font-medium">{message}</p>
