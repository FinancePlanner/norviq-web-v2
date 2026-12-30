<script lang="ts">
	// DS 2.0 P4.1: the Today value hero. One figure in the data's currency, a
	// change that names its range, and a chart that is only drawn when there is
	// a trend to show. Stale, short, empty, failed and mixed-currency data each
	// say so instead of drawing a line. The prices-as-of line lives in the page
	// header (once per section, spec §5.4); the hero adds its own only when stale.
	import { page } from '$app/state';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { civilDateLabel } from '#lib/as-of.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { money } from '#lib/money.js';
	import { PORTFOLIO_RANGES, type RangeKey, type RangeURL } from '#lib/ranges.js';
	import type { HeroVM } from './types.js';

	let { hero, range, url = page.url }: { hero: HeroVM; range: RangeKey; url?: RangeURL } = $props();

	const mixed = $derived(hero.state === 'mixed');
	const value = $derived(
		mixed
			? hero.subtotals.map((s) => money(s.value, s.currency, locale())).join(' + ')
			: hero.total
				? money(hero.total.value, hero.total.currency, locale())
				: '—'
	);
	const pointsOnly = $derived(hero.state === 'sparse');
	const chart = $derived(
		(hero.state === 'ok' || hero.state === 'sparse') && hero.points.length > 0
			? wealthLine(
					'today-chart',
					hero.points.map((p) => civilDateLabel(p.date, locale())),
					hero.points.map((p) => p.value),
					{ currency: hero.total?.currency ?? null, locale: locale(), trend: 'direction' },
					pointsOnly
				)
			: null
	);
</script>

{#snippet delta()}
	{#if hero.delta && !mixed}
		<vigil.DeltaText
			fraction={hero.delta.fraction}
			basis={hero.delta.basis}
			amount={hero.total ? { value: hero.delta.amount, currency: hero.total.currency } : undefined}
		/>
	{/if}
{/snippet}

<vigil.Hero label={tLabel(hero.label)} {value} {delta}>
	{#if mixed}
		<p class="text-caption text-muted-foreground">
			{t('Not converted. A combined total needs exchange rates (coming).')}
		</p>
	{/if}
	{#if hero.note}
		<p class="text-caption text-muted-foreground">{hero.note}</p>
	{/if}
	{#if !mixed}
		{#if hero.asOf && hero.stale}
			<p class="text-caption text-muted-foreground"><vigil.AsOf date={hero.asOf} /></p>
		{/if}
		{#if hero.state === 'error'}
			<vigil.ErrorRetry message={t('Could not load your portfolio history.')} />
		{:else if hero.state === 'empty'}
			<p class="mt-2 text-subhead text-muted-foreground">
				{t('No history yet. Your first snapshot is taken tonight.')}
			</p>
		{:else if chart}
			{#if hero.chartSummary}<p class="sr-only">{tLabel(hero.chartSummary)}</p>{/if}
			<div
				class="today-hero-chart mt-2 min-h-[160px] md:min-h-[180px]"
				data-points-only={pointsOnly ? '' : undefined}
			>
				<EChart {...chart} />
			</div>
		{/if}
		<vigil.RangeControl ranges={PORTFOLIO_RANGES} active={range} {url} label={t('Chart range')} />
	{/if}
</vigil.Hero>
