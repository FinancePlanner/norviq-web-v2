<script lang="ts">
	// The stock page: toolbar and header over the active tab, and the page's dialogs.
	import { invalidateAll } from '$app/navigation';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { ChartPlaceholder, ProGateWrap, SectionCard } from '#lib/components/norviq/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import { stockTabFeature } from '#lib/nav.js';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import PositionDialog from '#lib/features/portfolio/holdings/PositionDialog.svelte';
	import AnalysisTab from './analysis/AnalysisTab.svelte';
	import ChartBuilderTab from './builder/ChartBuilderTab.svelte';
	import CadenceTab from './cadence/CadenceTab.svelte';
	import StockHeader from './StockHeader.svelte';
	import type { PositionActionKind } from './PositionActionsMenu.svelte';
	import StockToolbar from './StockToolbar.svelte';
	import { panels } from './panels.svelte.js';
	import { PRICE_CURRENCY } from './figures.js';
	import { labelTitle } from './format.js';
	import CompareTab from './tabs/CompareTab.svelte';
	import EarningsTab from './tabs/EarningsTab.svelte';
	import ForecastTab from './tabs/ForecastTab.svelte';
	import NewsTab from './tabs/NewsTab.svelte';
	import OverviewTab from './tabs/OverviewTab.svelte';
	import OwnershipTab from './tabs/OwnershipTab.svelte';
	import SentimentTab from './tabs/SentimentTab.svelte';
	import StatementsTab from './tabs/StatementsTab.svelte';
	import TranscriptPanel from './tabs/TranscriptPanel.svelte';
	import ValuationPanel from './tabs/ValuationPanel.svelte';
	import type { PriceSeries } from './price-series.js';
	import { firstQuote, holdingChanged, quoteKey } from './quote.js';
	import type { DetailViewModel, QuoteVM } from './detail.js';

	let {
		vm,
		isPro,
		series,
		today,
		shareURL
	}: {
		vm: DetailViewModel;
		isPro: boolean;
		/** The daily closes, streamed on Overview; null when there are none. */
		series: Promise<PriceSeries | null> | PriceSeries | null;
		today: string;
		/** The stock's public page; '' when it has none. */
		shareURL: string;
	} = $props();

	const overview = $derived(vm.activeTab === '' || vm.activeTab === 'overview');
	let position = $state<PositionDialog>();
	const act = (kind: PositionActionKind) =>
		position?.load(
			positionActionURL(`/portfolio/positions/${vm.positionID}/${kind}`, '', vm.portfolio)
		);

	// The closes once they are here, for the header and the chart. Undefined until
	// then, and on the tabs that do not load them.
	let arrived = $state.raw<{ from: unknown; closes: PriceSeries | null }>();
	async function receive(from: Promise<PriceSeries | null>) {
		const answer = await from.catch(() => null);
		// Those of the stock before can come after those of this one.
		if (from === series) arrived = { from, closes: answer };
	}
	$effect(() => {
		if (series instanceof Promise) void receive(series);
	});
	const closes = $derived.by(() => {
		if (!overview) return undefined;
		if (!(series instanceof Promise)) return series;
		return arrived?.from === series ? arrived.closes : undefined;
	});

	// The last quote with a price. One without keeps what is on screen, and one for
	// another stock or another state of the holding is not of this page.
	let polled = $state.raw<{ key: string; quote: QuoteVM }>();
	const key = $derived(quoteKey(vm));
	const quote = $derived(polled?.key === key ? polled.quote : firstQuote(vm));
	// Back on a stock, its page load is newer than what it was left with.
	$effect(() => {
		void key;
		return () => (polled = undefined);
	});
	function onquote(next: QuoteVM, asked: string) {
		if (asked !== key || next.symbol !== vm.symbol) return;
		if (holdingChanged(vm, next)) void invalidateAll();
		else if (next.price !== null) polled = { key, quote: next };
	}

	function tabFeatureName(tab: string): string {
		switch (tab) {
			case 'financials':
				return t('Financial statements');
			case 'valuation':
				return t('Stock analysis');
			case 'compare':
				return t('Compare stocks');
			case 'earnings':
				return t('Earnings & transcripts');
			case 'ownership':
				return t('Ownership & insider activity');
			default:
				return labelTitle(tab);
		}
	}
</script>

{#snippet tabContent()}
	{#if vm.activeTab === 'cadence'}
		<CadenceTab
			vm={vm.cadence}
			symbol={vm.symbol}
			currency={PRICE_CURRENCY}
			isHeld={vm.hasPosition}
			{isPro}
		/>
	{:else if vm.activeTab === 'financials'}
		<!-- The ids are where the addresses of the old tabs lead to (oldStockTab). -->
		<div id="charts" class="scroll-mt-6">
			<ChartBuilderTab vm={vm.chartBuilder} symbol={vm.symbol} />
		</div>
		<div id="statements" class="scroll-mt-6"><StatementsTab vm={vm.statements} /></div>
	{:else if vm.activeTab === 'valuation'}
		<div id="analysis" class="scroll-mt-6"><AnalysisTab vm={vm.analysis} symbol={vm.symbol} /></div>
		<div id="forecast" class="scroll-mt-6"><ForecastTab vm={vm.forecast} /></div>
	{:else if vm.activeTab === 'compare'}
		<CompareTab vm={vm.compare} symbol={vm.symbol} portfolio={vm.portfolio} />
	{:else if vm.activeTab === 'news'}
		<NewsTab vm={vm.news} />
		<div id="sentiment" class="scroll-mt-6">
			<ProGateWrap isPro={isPro || vm.billingUnknown} featureName={t('Sentiment')}>
				<SentimentTab vm={vm.sentiment} />
			</ProGateWrap>
		</div>
	{:else if vm.activeTab === 'earnings'}
		<EarningsTab {vm} />
	{:else if vm.activeTab === 'ownership'}
		<OwnershipTab vm={vm.ownership} />
	{:else if vm.activeTab !== '' && vm.activeTab !== 'overview'}
		<div class="mt-6">
			<SectionCard title={tLabel(labelTitle(vm.activeTab))}><ChartPlaceholder /></SectionCard>
		</div>
	{/if}
{/snippet}

<div class="app-page-content vigil-deck-page stock-detail-page stock-modern-page">
	<StockToolbar {vm} {isPro} {shareURL} onaction={act} />
	{#if vm.hasLoadError}
		<div class="stock-detail-error glass-card mt-6 p-6" role="alert">
			<p class="font-semibold">{t('Could not load %@', vm.symbol)}</p>
			<p class="mt-2 text-sm text-muted-foreground">{tLabel(vm.errorMessage)}</p>
			<a href="/portfolio" class="portfolio-retry-btn mt-4 inline-block"
				>{t('Return to holdings')}</a
			>
		</div>
	{:else}
		<StockHeader
			{vm}
			{quote}
			{onquote}
			series={closes}
			pending={overview && closes === undefined}
			{today}
		/>
		{#if overview}
			<OverviewTab {vm} {isPro} {quote} series={closes} {today} onedit={() => act('edit')} />
		{:else if stockTabFeature(vm.activeTab) !== '' && !isPro}
			<ProGateWrap {isPro} featureName={tabFeatureName(vm.activeTab)}
				>{@render tabContent()}</ProGateWrap
			>
		{:else}
			{@render tabContent()}
		{/if}
	{/if}
	<!-- Another stock is another dialog: nothing of the last one stays in it. It is there
	without a holding too, to tell what failed before the last share was sold. -->
	{#key vm.symbol}
		<PositionDialog bind:this={position} holding={vm.positionID} class="md:p-8" />
	{/key}
	<dialog.Dialog id="transcript-dialog">
		<dialog.Content
			class="glass-card vigil-modal-panel stock-transcript-panel border-0 p-6 sm:max-w-2xl md:p-8"
		>
			<TranscriptPanel vm={panels.transcript} />
		</dialog.Content>
	</dialog.Dialog>
	<dialog.Dialog id="valuation-action-dialog">
		<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
			<ValuationPanel result={panels.valuation} portfolio={vm.portfolio} />
		</dialog.Content>
	</dialog.Dialog>
</div>
