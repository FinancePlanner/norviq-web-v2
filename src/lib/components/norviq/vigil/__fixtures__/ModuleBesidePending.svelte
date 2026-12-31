<script lang="ts">
	// Test fixture: a module beside something that loads by itself, again for each `turn`.
	import * as intelligence from '../intelligence.js';

	let {
		load,
		turn,
		state
	}: { load: (turn: number) => Promise<string>; turn: number; state: intelligence.ModuleState } =
		$props();
</script>

<svelte:boundary>
	<p data-testid="beside">{await load(turn)}</p>
	<intelligence.Module title="Owners" {state} />
	{#snippet pending()}<p>Loading</p>{/snippet}
</svelte:boundary>
