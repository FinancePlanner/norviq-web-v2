<script lang="ts">
	// The stock at a glance: its price beside your position and the key figures,
	// then what analysts, your targets and your scenarios say, then the company.
	import AboutSection from '../overview/AboutSection.svelte';
	import AnalystsCard from '../overview/AnalystsCard.svelte';
	import KeyFiguresCard from '../overview/KeyFiguresCard.svelte';
	import PositionCard from '../overview/PositionCard.svelte';
	import PriceCard from '../overview/PriceCard.svelte';
	import TargetsCard from '../overview/TargetsCard.svelte';
	import TechnicalsCard from '../overview/TechnicalsCard.svelte';
	import type { DetailViewModel, QuoteVM } from '../detail.js';
	import type { PriceSeries } from '../price-series.js';
	import PressureCard from './PressureCard.svelte';
	import TerminalCard from './TerminalCard.svelte';

	let {
		vm,
		isPro,
		quote,
		series,
		today,
		onedit,
		onvaluation
	}: {
		vm: DetailViewModel;
		isPro: boolean;
		quote: QuoteVM;
		series: PriceSeries | null | undefined;
		today: string;
		/** Opens the form the holding, and its notes, are edited in. */
		onedit: () => void;
		/** Opens the form of the user's own cases. */
		onvaluation: () => void;
	} = $props();

	// An unknown holding has its card, which says so, where the position would be.
	const holding = $derived(vm.hasPosition || vm.holdingUnknown);
	// While the plan is unknown nothing is locked: what the API gave is shown.
	const locked = $derived(!isPro && !vm.billingUnknown);
	const targets = $derived(isPro || (!locked && (vm.targets.length > 0 || vm.hasValuation)));
</script>

<div class="stock-overview">
	<div class="card-row main">
		<PriceCard {vm} {series} {today} />
		<div class="side">
			{#if holding}<PositionCard {vm} {quote} />{/if}
			<KeyFiguresCard {vm} {isPro} />
			{#if !holding}<AboutSection {vm} card />{/if}
		</div>
	</div>
	<div class="card-row more">
		<AnalystsCard {vm} {locked} />
		{#if targets}<TargetsCard {vm} {quote} {isPro} {onvaluation} />{/if}
		<TerminalCard symbol={vm.symbol} />
		<TechnicalsCard vm={vm.technicals} />
		<PressureCard symbol={vm.symbol} />
	</div>
	{#if holding}
		<AboutSection {vm} onedit={vm.positionID === '' ? undefined : onedit} />
	{/if}
</div>

<style>
	.stock-overview {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--card-gap, var(--card-pad));
	}
	.stock-overview :global(.stock-card) {
		padding: var(--card-pad);
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--card-gap, var(--card-pad));
	}
	/* In one column the cards follow each other, and the company comes last. */
	@media (max-width: 1023.98px) {
		.main,
		.side,
		.more {
			display: contents;
		}
		.side > :global(.stock-about-card) {
			order: 1;
		}
	}
	/* The column ends where the chart ends. */
	.side > :global(:last-child) {
		flex: 1;
	}
	@media (min-width: 1024px) {
		.main {
			grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr);
		}
		/* On one line with the price's title, which has the range buttons beside it. */
		.side > :global(.stock-card:first-child) {
			padding-top: calc(var(--card-pad) + var(--space-2));
		}
		/* A card without a neighbour takes the row. */
		.more > :global(:last-child:nth-child(odd)) {
			grid-column: 1 / -1;
		}
	}
</style>
