<script lang="ts">
	// reports.DeepDiveIndexPage
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { Icon, SegmentedControl } from '#lib/components/norviq/index.js';
	import { reportTabs } from '#lib/features/insights/reports/cards.js';

	// Go asked for "pie-chart" and "bar-chart-3", which its icon set does not
	// carry (the lookup errors). These are the same Lucide glyphs under their
	// current names.
	const cards = [
		{
			title: t('Calendar Performance'),
			desc: t('Analyze historical returns by day and month.'),
			href: '/reports/deep-dive/calendar',
			icon: 'calendar'
		},
		{
			title: t('Sector Allocation'),
			desc: t('Breakdown of exposure across market sectors.'),
			href: '/reports/deep-dive/sectors',
			icon: 'chart-pie'
		},
		{
			title: t('Winners vs. Losers'),
			desc: t('Compare top performing assets against laggards.'),
			href: '/reports/deep-dive/winners',
			icon: 'trending-up'
		},
		{
			title: t('Stock Scorecard'),
			desc: t('Comprehensive metrics for individual holdings.'),
			href: '/reports/deep-dive/scorecard',
			icon: 'clipboard-list'
		},
		{
			title: t('Contribution Analysis'),
			desc: t('See which assets drove your portfolio returns.'),
			href: '/reports/deep-dive/contribution',
			icon: 'chart-column'
		},
		{
			title: t('Currency Split'),
			desc: t('View portfolio exposure by fiat currency.'),
			href: '/reports/deep-dive/currency',
			icon: 'coins'
		},
		{
			title: t('Notes Quality'),
			desc: t('Analyze the depth and recency of your research.'),
			href: '/reports/deep-dive/notes',
			icon: 'book-open'
		},
		{
			title: t('Volatility Snapshot'),
			desc: t('Understand portfolio risk and beta.'),
			href: '/reports/deep-dive/volatility',
			icon: 'activity'
		}
	];
</script>

<svelte:head>
	<title>{t('Deep Dive Reports')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page reports-page reports-modern-page">
	<vigil.ModernPageHeader title={t('Deep Dive')} />
	<div class="[&_a]:whitespace-nowrap [&>nav]:flex-wrap">
		<SegmentedControl items={reportTabs()} activePath="/reports/deep-dive" />
	</div>

	<div>
		<vigil.CommandDeck class="is-3col gap-(--card-pad)!">
			{#each cards as c (c.href)}
				<a href={c.href} class="glass-card card-hover flex flex-col items-start p-5 text-left">
					<div class="mb-4 rounded-xl bg-card p-3 text-[var(--color-primary)]">
						<Icon name={c.icon} class="h-6 w-6" />
					</div>
					<h3 class="nq-panel-title">{tLabel(c.title)}</h3>
					<p class="mt-2 text-sm text-muted-foreground">{tLabel(c.desc)}</p>
				</a>
			{/each}
		</vigil.CommandDeck>
	</div>
</div>
