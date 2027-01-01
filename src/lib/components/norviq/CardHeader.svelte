<script lang="ts">
	// components.CardHeader(title, desc) and components.ReportCardHeader (identical).
	let { title, desc = '', level = 3 }: { title: string; desc?: string; level?: 2 | 3 } = $props();
</script>

<div>
	<svelte:element this={`h${level}`} class="text-body font-semibold">{title}</svelte:element>
	{#if desc}
		<p class="mt-0.5 text-footnote text-muted-foreground">{desc}</p>
	{/if}
</div>
