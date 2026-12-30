<script lang="ts">
	// pages/portfolio/hero.templ HeroCard: the portfolio figure on the page
	// surface, the range change as a delta chip, the chart and the range picker.
	// DS 2.0 P1: the figure is in the data's currency, the change carries the
	// range it was measured over, and stale, short or mixed-currency history
	// says so instead of drawing a trend.
	import { page } from '$app/state';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import SentimentRollup from '../SentimentRollup.svelte';
	import { PERF_RANGES } from './hero-vm.js';
	import type { HoldingsViewModel } from './types.js';

	let { vm }: { vm: HoldingsViewModel } = $props();

	const hero = $derived(vm.hero);
	// charts.WealthLine("portfolio-chart", labels, values), as the Go loader built it.
	const chart = $derived(
		vm.chartLabels.length > 0
			? wealthLine('portfolio-chart', vm.chartLabels, vm.chartValues, {
					currency: vm.hero?.currency,
					locale: locale(),
					trend: 'direction',
					summary: vm.hero?.chartSummary
				})
			: null
	);
	const sentiment = (d: 'up' | 'down' | 'flat') =>
		d === 'up' ? 'positive' : d === 'down' ? 'negative' : '';
</script>

{#snippet delta()}
	{#if hero?.delta}
		<vigil.HeroDelta
			text={`${hero.delta.text} ${hero.delta.basis}`}
			sentiment={sentiment(hero.delta.direction)}
		/>
	{/if}
{/snippet}

<vigil.Hero label={tLabel(vm.heroLabel)} value={vm.totalValue} {delta}>
	{#if vm.heroSubtitle !== ''}
		<p class="text-subhead text-muted-foreground">{tLabel(vm.heroSubtitle)}</p>
	{/if}
	{#if hero?.mixedCaption}
		<p class="text-caption text-muted-foreground">{tLabel(hero.mixedCaption)}</p>
	{/if}
	{#if hero?.unpricedNote}
		<p class="text-caption text-muted-foreground">{hero.unpricedNote}</p>
	{/if}
	{#if hero?.asOfCaption}
		<p class="text-caption text-muted-foreground">{tLabel(hero.asOfCaption)}</p>
	{/if}
	<SentimentRollup vm={vm.sentiment} />
	{#if chart}
		<div class="portfolio-hero-chart mt-2 min-h-[160px] md:min-h-[180px]">
			<EChart {...chart} />
		</div>
	{:else if hero?.historyNote}
		<p class="mt-2 text-subhead text-muted-foreground">{tLabel(hero.historyNote)}</p>
	{/if}
	{#if hero}
		<vigil.RangeControl
			ranges={PERF_RANGES}
			active={hero.range}
			url={page.url}
			label={t('Chart range')}
		/>
	{/if}
</vigil.Hero>
