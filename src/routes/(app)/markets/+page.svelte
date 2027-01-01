<script lang="ts">
	// markets.Page + markets.Overview (the /markets/overview fragment).
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { readableDates } from '#lib/as-of.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { ConnectAgentPill, EmptyState, SkeletonBlock } from '#lib/components/norviq/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { marketHeatmap } from '#lib/charts/index.js';
	import EconomyNewsSection from '#lib/features/insights/economy/EconomyNewsSection.svelte';
	import MarketShareButton from '#lib/features/insights/markets/MarketShareButton.svelte';
	import MarketMoodPanel from '#lib/features/insights/markets/mood/MarketMoodPanel.svelte';
	import type { MoverVM, OverviewVM } from '#lib/features/insights/markets/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Markets')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet actions()}
	<a
		href="/markets/earnings"
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		data-markets-earnings-link>{t('Earnings calendar')}</a
	>
	<a
		href="/markets/congress"
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		data-markets-congress-link>{t('Congressional trades')}</a
	>
	<ConnectAgentPill />
{/snippet}

{#snippet moversTable(title: string, movers: MoverVM[], positive: boolean)}
	<vigil.Panel class="p-5 md:p-6">
		<h2 class="nq-panel-title">{title}</h2>
		{#if movers.length === 0}
			<p class="mt-4 text-sm text-muted-foreground">{t('No data right now.')}</p>
		{:else}
			<vigil.DataTable class="mt-4">
				<thead>
					<tr
						><th>{t('Symbol')}</th><th>{t('Name')}</th><th class="text-right">{t('Price')}</th><th
							class="text-right">{t('Today')}</th
						></tr
					>
				</thead>
				<tbody>
					{#each movers as mover, i (i)}
						<tr>
							<td class="vigil-mono font-semibold tabular-nums">
								<a class="hover:text-[var(--color-tint)]" href={'/portfolio/' + mover.symbol}
									>{mover.symbol}</a
								>
							</td>
							<td class="w-full max-w-0 truncate text-muted-foreground">{mover.name}</td>
							<td class="vigil-mono text-right tabular-nums">{mover.price}</td>
							<td
								class={[
									'vigil-mono text-right font-semibold tabular-nums',
									positive && 'text-[var(--color-success,#089981)]',
									!positive && 'text-[var(--color-danger)]'
								]}>{mover.change}</td
							>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		{/if}
	</vigil.Panel>
{/snippet}

{#snippet overview(vm: OverviewVM)}
	{@const heatmap = marketHeatmap('markets_heatmap', vm.heatmapTiles)}
	{#if vm.indices.length > 0}
		<vigil.CommandDeck class="is-2col mt-6 gap-(--card-pad)!">
			{#each vm.indices as index, i (i)}
				<vigil.Panel class="p-4">
					<p class="text-footnote font-semibold text-muted-foreground">
						{tLabel(index.label)}
						{#if index.isProxy}
							<span class="ml-1 font-normal">({index.proxy})</span>
						{/if}
					</p>
					<p class="command-metric-value mt-1">{index.price}</p>
					<p
						class={[
							'vigil-mono mt-1 text-sm font-semibold tabular-nums',
							index.changePct >= 0 && 'text-[var(--color-success,#089981)]',
							index.changePct < 0 && 'text-[var(--color-danger)]'
						]}
					>
						{index.change}
					</p>
				</vigil.Panel>
			{/each}
		</vigil.CommandDeck>
	{/if}
	{#if heatmap}
		<vigil.Panel class="mt-6 p-4 md:p-5" titleID="markets-heatmap-title">
			<div class="flex items-start justify-between gap-3 px-1">
				<div>
					<h2 id="markets-heatmap-title" class="nq-panel-title">{t('Heat-map')}</h2>
					<p class="text-footnote text-muted-foreground">
						{t('Top 150 companies. Size shows market cap, color shows today’s change.')}
					</p>
				</div>
				<MarketShareButton card="heatmap" title={t('Heat-map')} />
			</div>
			<div class="markets-heatmap mt-3">
				<EChart {...heatmap} />
			</div>
		</vigil.Panel>
	{/if}
	<vigil.CommandDeck class="is-2col mt-6 gap-(--card-pad)!">
		{@render moversTable(t('Top gainers'), vm.gainers, true)}
		{@render moversTable(t('Top losers'), vm.losers, false)}
	</vigil.CommandDeck>
	<!-- The image is drawn from the heat map's prices, not from these lists. -->
	{#if heatmap}
		<div class="mt-3 flex items-start justify-between gap-3">
			<p class="text-footnote text-muted-foreground">
				{t('The shared image shows the biggest moves among the 150 largest US companies.')}
			</p>
			<MarketShareButton card="movers" title={t('Top gainers and losers')} />
		</div>
	{/if}
	{#if vm.asOf}
		<p class="mt-4 text-xs text-muted-foreground">
			{t('As of %@', readableDates(vm.asOf, locale()))}
		</p>
	{/if}
	{#if vm.indices.length === 0 && !heatmap && vm.gainers.length === 0 && vm.losers.length === 0}
		<div class="mt-6">
			<EmptyState
				title={t('Markets are warming up')}
				description={t('Market data is temporarily unavailable. Try again in a minute.')}
			/>
		</div>
	{/if}
{/snippet}

<div class="app-page-content vigil-deck-page markets-page markets-modern-page">
	<vigil.ModernPageHeader title={t('Markets')} {actions} />
	<!-- No skeleton: with the feature off there is nothing to wait for. -->
	{#await data.mood then mood}
		{#if mood}<div><MarketMoodPanel {mood} /></div>{/if}
	{/await}
	<a
		href="/markets/compare"
		class="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-4 py-3 hover:bg-muted"
		data-markets-compare-link
	>
		<span>
			<span class="block text-sm font-semibold">{t('Compare companies')}</span>
			<span class="block text-sm text-muted-foreground"
				>{t('Set two or three side by side and share the image')}</span
			>
		</span>
		<ChevronRight class="h-4 w-4 shrink-0" aria-hidden="true" data-lucide="icon" />
	</a>
	<div id="markets-overview">
		{#await data.overview}
			<div aria-hidden="true">
				<div class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
					<SkeletonBlock heightClass="h-24 rounded-lg" />
					<SkeletonBlock heightClass="h-24 rounded-lg" />
					<SkeletonBlock heightClass="h-24 rounded-lg" />
					<SkeletonBlock heightClass="h-24 rounded-lg" />
				</div>
				<SkeletonBlock heightClass="mt-6 h-96 rounded-lg" />
				<div class="mt-6 grid gap-5 lg:grid-cols-2">
					<SkeletonBlock heightClass="h-64 rounded-lg" />
					<SkeletonBlock heightClass="h-64 rounded-lg" />
				</div>
			</div>
		{:then vm}
			{@render overview(vm)}
		{/await}
	</div>
	<div id="markets-headlines">
		{#await data.headlines}
			<section class="glass-card p-5 md:p-6" aria-hidden="true">
				<h2 class="nq-panel-title">{t('Headlines')}</h2>
				<div class="mt-4 space-y-3">
					<SkeletonBlock heightClass="h-10 rounded-xl" />
					<SkeletonBlock heightClass="h-10 rounded-xl" />
				</div>
			</section>
		{:then items}
			<EconomyNewsSection {items} />
		{/await}
	</div>
</div>
