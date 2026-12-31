<script lang="ts">
	// vigil.MetricStrip — a row of Metric values (type, not a card). The module form
	// is for inside an Intelligence module: it sizes its columns by its own width.
	import type { Snippet } from 'svelte';

	let { variant = 'page', children }: { variant?: 'page' | 'module'; children?: Snippet } =
		$props();
</script>

{#if variant === 'module'}
	<div class="vigil-metric-strip-frame">
		<div class="vigil-metric-strip is-module">{@render children?.()}</div>
	</div>
{:else}
	<div class="vigil-metric-strip">
		{@render children?.()}
	</div>
{/if}
