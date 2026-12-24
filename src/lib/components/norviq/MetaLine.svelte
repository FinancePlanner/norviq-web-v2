<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// Short facts side by side, separated by space instead of "a · b".
	// Empty items are skipped.
	let {
		items,
		class: className = 'text-xs text-muted-foreground'
	}: {
		items: (string | number | false | null | undefined)[];
		class?: string;
	} = $props();

	const shown = $derived(
		items.filter((item) => item !== false && item !== null && item !== undefined && item !== '')
	);
</script>

<!-- The literal space keeps the items apart for screen readers and copied text. -->
<p class={['flex flex-wrap gap-x-3', className]}>
	{#each shown as item, i (i)}<span>{typeof item === 'string' ? tLabel(item) : item}</span
		>{' '}{/each}
</p>
