<script lang="ts">
	// intelligence.InsightLine(text): one sentence that says what the figures show.
	let { text }: { text: string } = $props();
</script>

<p class="nq-insight">{text}</p>

<style>
	.nq-insight {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.125rem;
		color: var(--muted-foreground);
		overflow-wrap: anywhere;
	}
</style>
