<script lang="ts">
	// markets.EarningsCalendarPage
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { earningsEmptyMessage, scopeIsMine } from '#lib/features/insights/markets/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	const mine = $derived(scopeIsMine(vm));
</script>

<svelte:head>
	<title>{t('Earnings calendar')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet actions()}
	<a
		href={vm.prevHref}
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		rel="prev">{t('← Previous week')}</a
	>
	<a
		href={vm.thisWeekHref}
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		>{t('This week')}</a
	>
	<a
		href={vm.nextHref}
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		rel="next">{t('Next week →')}</a
	>
{/snippet}

<vigil.CanvasPage
	pageClass="markets-earnings-page"
	title={t('Earnings calendar')}
	subtitle={vm.weekLabel}
	{actions}
>
	<nav
		class="markets-earnings-scope flex flex-wrap items-center gap-2"
		aria-label={t('Earnings calendar scope')}
	>
		<a
			href={vm.allHref}
			class={[
				'rounded-full border border-input px-3 py-1 text-sm hover:bg-muted',
				!mine && 'bg-muted font-semibold'
			]}
			aria-current={!mine ? 'page' : undefined}
		>
			{t('All companies')}
		</a>
		<a
			href={vm.mineHref}
			class={[
				'rounded-full border border-input px-3 py-1 text-sm hover:bg-muted',
				mine && 'bg-muted font-semibold'
			]}
			aria-current={mine ? 'page' : undefined}
		>
			{t('My symbols')}
		</a>
	</nav>
	{#if vm.loadError}
		<p class="mt-4 text-sm text-muted-foreground">
			{t('The calendar is unavailable right now. Try again shortly.')}
		</p>
	{:else if vm.rowCount === 0}
		<p class="mt-4 text-sm text-muted-foreground">{tLabel(earningsEmptyMessage(vm))}</p>
	{/if}
	<div class="markets-earnings-week grid gap-(--card-pad) md:grid-cols-5">
		{#each vm.days as day (day.isoDate)}
			<section
				class={['markets-earnings-day glass-card p-4', day.isToday && 'markets-earnings-day-today']}
				aria-label={day.label + ' ' + day.dateLabel}
			>
				<header class="flex items-baseline justify-between gap-2">
					<h2 class="nq-panel-title">{tLabel(day.label)}</h2>
					<time class="text-xs text-muted-foreground" datetime={day.isoDate}
						>{tLabel(day.dateLabel)}</time
					>
				</header>
				{#if day.rows.length === 0}
					<p class="mt-3 text-xs text-muted-foreground">{t('No reports')}</p>
				{:else}
					<ul class="mt-3 space-y-3">
						{#each day.rows as row, i (i)}
							<li
								class="markets-earnings-row border-t border-border pt-3 first:border-t-0 first:pt-0"
							>
								<a href={row.detailURL} class="text-sm font-semibold hover:underline"
									>{row.symbol}</a
								>
								{#if row.isMine}
									<span
										class="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-medium"
										>{t('Yours')}</span
									>
								{/if}
								{#if row.company}
									<p class="truncate text-xs text-muted-foreground" title={row.company}>
										{row.company}
									</p>
								{/if}
								<dl class="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
									<div class="flex gap-1">
										<dt>{t('EPS est.')}</dt>
										<dd class="tabular-nums">{row.epsEstimate}</dd>
									</div>
									<div class="flex gap-1">
										<dt>{t('Rev. est.')}</dt>
										<dd class="tabular-nums">{row.revenueEstimate}</dd>
									</div>
								</dl>
							</li>
						{/each}
					</ul>
				{/if}
			</section>
		{/each}
	</div>
</vigil.CanvasPage>
