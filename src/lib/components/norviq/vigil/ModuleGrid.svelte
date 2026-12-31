<script lang="ts">
	// intelligence.ModuleGrid { children }: modules side by side, as many as the grid's own
	// width allows. The frame is what the queries measure, because an element cannot
	// query itself.
	import type { Snippet } from 'svelte';

	let { children }: { children?: Snippet } = $props();
</script>

<div class="nq-module-grid-frame">
	<div class="nq-module-grid">{@render children?.()}</div>
</div>

<style>
	/* The limits are 640px and 1100px at the default text size; in rem, so larger text
	 * gets fewer columns. */
	.nq-module-grid-frame {
		container: module-grid / inline-size;
		width: 100%;
	}
	.nq-module-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.75rem;
	}
	@media (min-width: 600px) {
		.nq-module-grid {
			gap: 1rem;
		}
	}
	@container module-grid (40rem <= width < 68.75rem) {
		.nq-module-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.nq-module-grid > :global(.nq-module.is-large) {
			grid-column: 1 / -1;
		}
	}
	@container module-grid (width >= 68.75rem) {
		.nq-module-grid {
			grid-template-columns: repeat(12, minmax(0, 1fr));
		}
		/* Medium, and any child that is not itself a module, such as a lazy placeholder. */
		.nq-module-grid > :global(*) {
			grid-column: span 6;
		}
		.nq-module-grid > :global(.nq-module.is-small) {
			grid-column: span 4;
		}
		.nq-module-grid > :global(.nq-module.is-large) {
			grid-column: 1 / -1;
		}
	}
</style>
