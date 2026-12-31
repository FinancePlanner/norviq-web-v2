<script lang="ts">
	// Test fixture: a module beside something that loads by itself, again for each `turn`.
	import * as vigil from '../index.js';

	let {
		load,
		turn,
		state
	}: { load: (turn: number) => Promise<string>; turn: number; state: vigil.ModuleState } = $props();
</script>

<svelte:boundary>
	<p data-testid="beside">{await load(turn)}</p>
	<vigil.Module title="Owners" {state} />
	{#snippet pending()}<p>Loading</p>{/snippet}
</svelte:boundary>
