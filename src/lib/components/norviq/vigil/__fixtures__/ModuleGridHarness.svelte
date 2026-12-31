<script lang="ts">
	// Test fixture: a grid of modules in a parent of a given width.
	import * as vigil from '../index.js';

	let {
		width,
		modules,
		placeholder = false
	}: {
		width: number;
		modules: vigil.ModuleProps[];
		/** Adds a child that is not a module. */
		placeholder?: boolean;
	} = $props();
</script>

<div style:width="{width}px">
	<vigil.ModuleGrid>
		{#each modules as module (module.title)}
			<vigil.Module {...module} />
		{/each}
		{#if placeholder}<div data-testid="placeholder">Later</div>{/if}
	</vigil.ModuleGrid>
</div>
