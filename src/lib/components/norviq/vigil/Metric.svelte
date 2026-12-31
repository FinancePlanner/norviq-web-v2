<script lang="ts">
	// vigil.Metric(label, value, sentiment) — sentiment "positive" | "negative" | "".
	// A change is a fraction, and `basis` says what it is compared with. The line under the
	// value holds the change, or the caption when there is no change to give.
	import type { Sentiment } from '../types.js';
	import DeltaText from './DeltaText.svelte';

	type Change = { delta?: undefined; basis?: string } | { delta: number | null; basis: string };

	let {
		label,
		value,
		sentiment = '',
		delta,
		basis,
		caption
	}: { label: string; value: string; sentiment?: Sentiment; caption?: string } & Change = $props();

	const changed = $derived(Number.isFinite(delta) && !!basis);
</script>

<div class="command-metric">
	<span class="command-metric-label">{label}</span>
	<span
		class={[
			'command-metric-value',
			sentiment === 'positive' && 'is-positive',
			sentiment === 'negative' && 'is-negative'
		]}>{value}</span
	>{#if changed}<DeltaText fraction={delta} basis={basis ?? ''} />{:else if caption}<span
			class="command-metric-caption">{caption}</span
		>{/if}
</div>
