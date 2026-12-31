<script lang="ts">
	// Test fixture: a grid of modules in a parent of a given width.
	import * as vigil from '../index.js';

	let { width, modules }: { width: number; modules: vigil.ModuleProps[] } = $props();
</script>

<div style:width="{width}px">
	<vigil.ModuleGrid>
		{#each modules as module (module.title)}
			<vigil.Module {...module} />
		{/each}
	</vigil.ModuleGrid>
</div>
