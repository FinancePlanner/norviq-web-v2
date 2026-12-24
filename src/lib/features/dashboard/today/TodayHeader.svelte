<script lang="ts">
	// The Today header: greeting as the page's h1, the one-line summary (hidden
	// when there is nothing true to say) and the date the prices are as of.
	import { tLabel } from '#lib/i18n/context.svelte.js';
	import AsOf from '#lib/components/norviq/vigil/AsOf.svelte';

	let {
		greeting,
		summary,
		asOf
	}: { greeting: string; summary: string | null; asOf: string | null } = $props();
</script>

<header class="grid gap-1">
	<h1 class="font-display text-title1 font-semibold tracking-tight text-balance">
		{tLabel(greeting)}
	</h1>
	{#if summary}
		<p class="text-subhead text-muted-foreground">{summary}</p>
	{/if}
	{#if asOf}
		<p class="text-caption text-muted-foreground"><AsOf date={asOf} /></p>
	{/if}
</header>
