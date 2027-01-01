<script lang="ts">
	// One part of a tab, under its name. The id of the name is where links to it lead.
	import type { Snippet } from 'svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';

	let {
		id,
		title,
		later = false,
		children
	}: {
		id: string;
		title: string;
		/** It comes after the rest of the page, which must not move then. */
		later?: boolean;
		children: Snippet;
	} = $props();
</script>

<section aria-labelledby={id} class={['stock-part', later && 'is-later']}>
	<vigil.PanelHeader {id} {title} />
	{@render children()}
</section>

<style>
	.stock-part :global(> .nq-panel-header .nq-panel-title) {
		scroll-margin-top: 1.5rem;
	}
	/* The room a link to the part needs below it, before and after it is here. */
	.is-later {
		min-height: 70svh;
	}
</style>
