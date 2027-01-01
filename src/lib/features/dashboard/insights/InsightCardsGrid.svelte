<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// dashboard.InsightCardsGrid(cards) + InsightCard.
	import type { InsightCardVM } from '../types.js';
	import InsightIcon from './InsightIcon.svelte';

	// `lift` is off where the cards must stay still under the pointer.
	let { cards, lift = true }: { cards: InsightCardVM[] | null | undefined; lift?: boolean } =
		$props();
</script>

{#if cards && cards.length > 0}
	<div class="insight-cards-grid">
		{#each cards as card, i (i)}
			<div class={'dash-panel insight-card' + (lift ? ' card-hover' : '')}>
				<div class="insight-card-head">
					<span class={'dash-kpi-icon dash-kpi-icon-' + card.tone} aria-hidden="true">
						<InsightIcon kind={card.iconKind} />
					</span>
					<p class="insight-card-title">{tLabel(card.title)}</p>
				</div>
				<p class="insight-card-value">{card.value}</p>
				<p class="insight-card-detail">{tLabel(card.detail)}</p>
			</div>
		{/each}
	</div>
{/if}
