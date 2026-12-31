<script lang="ts">
	// Test fixture: a grid of modules in a parent of a given width.
	import * as intelligence from '../intelligence.js';

	let {
		width,
		modules,
		placeholder = false
	}: {
		width: number;
		modules: intelligence.ModuleProps[];
		/** Adds a child that is not a module. */
		placeholder?: boolean;
	} = $props();
</script>

<div style:width="{width}px">
	<intelligence.ModuleGrid>
		{#each modules as module (module.title)}
			<intelligence.Module {...module} />
		{/each}
		{#if placeholder}<div data-testid="placeholder">Later</div>{/if}
	</intelligence.ModuleGrid>
</div>
