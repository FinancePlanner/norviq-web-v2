<script lang="ts">
	// stock.CompareTab + CompareMetricsTable
	import Share2 from '@lucide/svelte/icons/share-2';
	import { EmptyState, SecondaryButton, SectionCard } from '#lib/components/norviq/index.js';
	import * as table from '#lib/components/norviq/tui/table/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { comparisonHref, parseComparison } from '#lib/features/insights/markets/comparison.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { staggerOnMount } from '#lib/motion.js';
	import type { CompareTabVM } from '../detail.js';
	import TroubleNote from './TroubleNote.svelte';

	let {
		vm,
		symbol,
		portfolio
	}: {
		vm: CompareTabVM;
		symbol: string;
		/** The portfolio the page is of; '' for the default one. */
		portfolio: string;
	} = $props();
	// The series is % change from the first close, so it prints as percent points.
	const spec = $derived(
		vm.chart
			? wealthLine('stock-compare-chart', vm.chart.labels, vm.chart.values, {
					valueFormat: 'percent',
					locale: locale()
				})
			: null
	);
	/** Both companies, or none when the image cannot hold one of them. */
	const shared = $derived(parseComparison(`${symbol},${vm.selectedPeer}`));
	const peerURL = (peer: string) =>
		`/portfolio/${symbol.toLowerCase()}/compare?peer=${peer.toUpperCase()}` +
		(portfolio && `&portfolio=${portfolio}`);
</script>

<div class="mt-6 space-y-4">
	{#if vm.peers.length > 0}
		<SectionCard title={t('Compare with peer')}>
			<div
				class="stock-compare-peers mt-4 flex flex-wrap gap-2"
				{@attach staggerOnMount(':scope > a', 20)}
			>
				{#each vm.peers as peer (peer.symbol)}
					<a
						href={peerURL(peer.symbol)}
						class={peer.selected
							? 'stock-compare-peer stock-compare-peer-active'
							: 'stock-compare-peer'}
					>
						{peer.symbol}
					</a>
				{/each}
			</div>
		</SectionCard>
	{/if}
	{#if vm.hasData && vm.selectedPeer !== ''}
		<SectionCard title={t('%@ vs %@', symbol, vm.selectedPeer)}>
			{#if spec}
				<div class="stock-chart-wrap overview-chart-wrap mt-2 mb-4">
					<EChart {...spec} />
				</div>
			{/if}
			<div class="stock-compare-table-wrap mt-4 overflow-x-auto">
				<table.Table class="stock-forecast-table">
					<thead>
						<tr>
							<th>{t('Metric')}</th>
							<th>{t('Primary')}</th>
							<th>{t('Peer')}</th>
						</tr>
					</thead>
					<tbody>
						{#each vm.rows as row (row.label)}
							<tr>
								<td>{tLabel(row.label)}</td>
								<td class="spring-pop" data-motion="spring">{row.primary}</td>
								<td class="spring-pop" data-motion="spring">{row.peer}</td>
							</tr>
						{/each}
					</tbody>
				</table.Table>
			</div>
			{#if shared.length === 2}
				<SecondaryButton class="mt-4" href={comparisonHref(shared)} data-compare-share>
					<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
					{t('Share comparison')}
				</SecondaryButton>
			{/if}
		</SectionCard>
	{:else if vm.trouble}
		<TroubleNote trouble={vm.trouble} />
	{:else}
		<SectionCard title={t('Compare')}>
			<EmptyState
				title={t('Pick a peer')}
				description={t('Select a peer symbol above to compare fundamentals side by side.')}
			/>
		</SectionCard>
	{/if}
</div>
