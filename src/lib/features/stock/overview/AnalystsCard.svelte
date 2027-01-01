<script lang="ts">
	// What analysts recommend. On the free plan one card stands for this and the targets.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { DetailViewModel } from '../detail.js';
	import FigureRows from './FigureRows.svelte';

	let { vm, locked }: { vm: DetailViewModel; locked: boolean } = $props();

	const consensus = $derived(vm.consensus);
	const rows = $derived([
		...consensus.buckets
			.filter((bucket) => bucket.count > 0)
			.map((bucket) => ({
				label: tLabel(bucket.label),
				value: t('%@ of %@', bucket.count, consensus.totalRatings)
			})),
		...(consensus.consensus ? [{ label: t('Consensus'), value: tLabel(consensus.consensus) }] : []),
		{ label: t('Bullish'), value: consensus.bullishPct }
	]);
</script>

<vigil.Panel class="stock-card stock-analysts-card" titleID="stock-analysts-title">
	<vigil.PanelHeader
		id="stock-analysts-title"
		title={locked ? t('Analysts and price targets') : t('Analysts')}
	>
		{#snippet trailing()}
			{#if locked}<span class="stock-pro-badge">{t('Pro')}</span>{/if}
		{/snippet}
	</vigil.PanelHeader>
	{#if locked}
		<p class="text-subhead text-muted-foreground">
			{t(
				"What analysts say about %@, and where today's price sits against your own price targets.",
				vm.symbol
			)}
		</p>
	{:else if consensus.hasData}
		<FigureRows {rows} />
	{:else}
		<p class="text-subhead text-muted-foreground">
			{consensus.error ? tLabel(consensus.error) : t('No analyst ratings for %@.', vm.symbol)}
		</p>
	{/if}
	<p class="links">
		{#if locked}<a href="/settings/subscription" class="link-tint">{t('See plans')}</a>{/if}
		<a
			href={positionActionURL(`/portfolio/${vm.symbol}/news`, '', vm.portfolio) + '#sentiment'}
			class="link-tint">{t('Open sentiment feed')}</a
		>
	</p>
</vigil.Panel>

<style>
	:global(.stock-analysts-card) {
		display: flex;
		flex-direction: column;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-6);
		margin-top: auto;
		padding-top: var(--space-4);
		font-size: var(--text-footnote);
		font-weight: 600;
	}
</style>
