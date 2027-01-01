<script lang="ts">
	// One part of a tab, under its name. The id of the name is where links to it lead.
	import type { Snippet } from 'svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';

	let {
		id,
		title,
		children
	}: {
		id: string;
		title: string;
		children: Snippet;
	} = $props();
</script>

<section aria-labelledby={id} class="stock-part">
	<vigil.PanelHeader {id} {title} />
	{@render children()}
</section>

<style>
	.stock-part :global(> .nq-panel-header .nq-panel-title) {
		scroll-margin-top: 1.5rem;
	}
</style>
