<script lang="ts">
	// H. What to watch: the narrative's list, labelled as analysis.
	let { items, label }: { items: string[]; label: string } = $props();
</script>

<p class="mi-label">{label}</p>
<ul class="mi-watch">
	{#each items as item, i (i)}
		<li>{item}</li>
	{/each}
</ul>
