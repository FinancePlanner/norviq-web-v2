<script lang="ts">
	// economy.Page(vm) — internal/pages/economy/page.templ. Strings are English
	// literals because the Go templ has no i18n.T calls (pt-PT shows English there too).
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { readableDates } from '#lib/as-of.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import SegmentedControl from '#lib/components/norviq/SegmentedControl.svelte';
	import { formatFloat } from '#lib/format.js';
	import EconomyNewsSection from '#lib/features/insights/economy/EconomyNewsSection.svelte';
	import EconomyNewsShell from '#lib/features/insights/economy/EconomyNewsShell.svelte';
	import {
		COUNTRY_OPTIONS,
		countryChipClass,
		countryHref,
		moverClass,
		pageSubtitle,
		pageTitle,
		sectionActivePath,
		sectionBasePath,
		sectionTabs
	} from '#lib/features/insights/economy/types.js';

	let { data } = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>{tLabel(data.title)}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page economy-page economy-modern-page">
	<vigil.ModernPageHeader
		title={tLabel(pageTitle(vm.section))}
		subtitle={tLabel(pageSubtitle(vm.section))}
	/>
	<div class="[&_a]:whitespace-nowrap [&>nav]:flex-wrap">
		<SegmentedControl
			items={sectionTabs(vm.countryQuery)}
			activePath={sectionActivePath(vm.section, vm.countryQuery)}
		/>
	</div>
	<div class="mt-4 flex flex-wrap gap-2" role="group" aria-label={t('Country')}>
		{#each COUNTRY_OPTIONS as opt (opt.code)}
			<a
				href={countryHref(sectionBasePath(vm.section), opt.code)}
				class={countryChipClass(vm.country, opt.code)}
			>
				{opt.code}
				<span> {tLabel(opt.label)}</span>
			</a>
		{/each}
	</div>
	{#if vm.errorMessage}
		<div class="glass-card p-6" role="alert">
			<p class="font-semibold">{t('Could not load economy data')}</p>
			<p class="mt-2 text-sm text-muted-foreground">{tLabel(vm.errorMessage)}</p>
		</div>
	{:else}
		{#if vm.coverage.length > 0 || vm.missing.length > 0}
			<div class="mt-4 flex flex-wrap gap-2">
				{#each vm.coverage as tag, i (i)}
					<span class="rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success"
						>{tag}</span
					>
				{/each}
				{#each vm.missing as tag, i (i)}
					<span class="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning"
						>{t('%@: limited data', tag)}</span
					>
				{/each}
			</div>
		{/if}
		{#if vm.section === 'personal'}
			{@render personalInflationBody()}
		{:else if vm.section === 'housing'}
			{@render indicatorGrid()}
		{:else if vm.section === 'growth'}
			{@render growthBody()}
		{:else if vm.section === 'fed'}
			{@render fedBody()}
		{:else}
			{@render inflationBody()}
		{/if}
		<!-- One block: the date and source belong to the note above them. -->
		{#if vm.notes || vm.asOf}
			<div>
				{#if vm.notes}
					<p class="text-sm text-muted-foreground">{vm.notes}</p>
				{/if}
				{#if vm.asOf}
					<MetaLine
						class="mt-2 text-xs text-muted-foreground"
						items={[
							t('As of %@', readableDates(vm.asOf, locale())),
							vm.source,
							vm.updatedAt && t('Updated %@', readableDates(vm.updatedAt, locale()))
						]}
					/>
				{/if}
			</div>
		{/if}
	{/if}
</div>

{#snippet inflationBody()}
	<vigil.CommandDeck class="is-3col gap-(--card-pad)!">
		<vigil.Panel class="rounded-lg p-6" titleID="inflation-headline">
			<h2 id="inflation-headline" class="nq-panel-title">{t('Headline inflation')}</h2>
			<p class="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
				{tLabel(vm.headline.nowValue)}
			</p>
			<p class="mt-1 text-sm text-muted-foreground">{tLabel(vm.headline.name)}</p>
			{#if vm.headline.hasOfficial && vm.headline.gap}
				<MetaLine
					class="mt-2 text-sm text-muted-foreground"
					items={[t('Official %@', vm.headline.officialValue), t('Gap %@', vm.headline.gap)]}
				/>
			{/if}
			{#if vm.hasNextPrint}
				<div class="mt-4 border-t border-border pt-3 text-sm">
					<p class="font-semibold">{t('Next print')}</p>
					{#if vm.nextPrint.daysRemaining}
						<p class="mt-1 text-muted-foreground">{tLabel(vm.nextPrint.daysRemaining)}</p>
					{/if}
					{#if vm.nextPrint.date}
						<p class="text-muted-foreground">
							{readableDates(tLabel(vm.nextPrint.date), locale())}
						</p>
					{/if}
					{#if vm.nextPrint.forecast || vm.nextPrint.consensus}
						<p class="mt-1 text-muted-foreground">
							{vm.nextPrint.forecast ? t('Forecast %@', vm.nextPrint.forecast) : ''}
							{vm.nextPrint.consensus ? t('Consensus %@', vm.nextPrint.consensus) : ''}
						</p>
					{/if}
				</div>
			{/if}
		</vigil.Panel>
		{#if vm.gauges.length > 0}
			<vigil.Panel class="rounded-lg p-6" titleID="inflation-gauges">
				<h2 id="inflation-gauges" class="nq-panel-title">{t('Gauges')}</h2>
				<div class="mt-4 divide-y divide-border">
					{#each vm.gauges as g, i (i)}
						<div class="flex items-center justify-between gap-3 py-3">
							<span class="text-sm">{tLabel(g.name)}</span>
							<span class="font-semibold tabular-nums">{tLabel(g.nowValue)}</span>
						</div>
					{/each}
				</div>
			</vigil.Panel>
		{/if}
		{#if vm.movers.length > 0}
			<vigil.Panel class="rounded-lg p-6" titleID="inflation-movers">
				<h2 id="inflation-movers" class="nq-panel-title">{t('Top movers')}</h2>
				<div class="mt-4 space-y-3">
					{#each vm.movers as m, i (i)}
						<div class="flex items-center justify-between gap-3 text-sm">
							<span>{tLabel(m.category)}</span>
							<span class={moverClass(m.direction)}>{t('%@ YoY', m.changeYoY)}</span>
						</div>
					{/each}
				</div>
			</vigil.Panel>
		{/if}
	</vigil.CommandDeck>
	{#if vm.trend.points}
		<vigil.Panel class="rounded-lg p-6" titleID="inflation-trend">
			<h2 id="inflation-trend" class="nq-panel-title">{t('Official inflation trend')}</h2>
			<div class="mt-5 overflow-hidden rounded-lg border border-current/10 p-3">
				<div class="mb-2 flex justify-between text-xs text-muted-foreground">
					<span>{tLabel(vm.trend.maxLabel)}</span><span>{t('YoY')}</span>
				</div>
				<svg
					viewBox="0 0 1000 250"
					class="h-52 w-full"
					preserveAspectRatio="none"
					role="img"
					aria-label={t('Headline inflation history')}
				>
					<polyline
						points={vm.trend.points}
						fill="none"
						stroke="currentColor"
						stroke-width="7"
						stroke-linecap="round"
						stroke-linejoin="round"
					></polyline>
				</svg>
				<div class="mt-2 flex justify-between text-xs text-muted-foreground">
					<span>{readableDates(tLabel(vm.trend.startLabel), locale())}</span><span
						>{t('Low %@', vm.trend.minLabel)}</span
					><span>{readableDates(tLabel(vm.trend.endLabel), locale())}</span>
				</div>
			</div>
		</vigil.Panel>
	{/if}
	{#if vm.components.length > 0}
		<vigil.Panel class="rounded-lg p-6" titleID="inflation-components">
			<h2 id="inflation-components" class="nq-panel-title">{t('Inflation components')}</h2>
			<div class="mt-4 grid gap-3 sm:grid-cols-2">
				{#each vm.components as component, i (i)}
					<div class="rounded-lg border border-current/10 p-4">
						<div class="flex items-start justify-between gap-3">
							<span class="text-sm font-medium">{tLabel(component.category)}</span><span
								class="font-semibold tabular-nums">{component.rate}</span
							>
						</div>
						{#if component.weight}
							<p class="mt-2 text-xs text-muted-foreground">{tLabel(component.weight)}</p>
						{/if}
					</div>
				{/each}
			</div>
		</vigil.Panel>
	{/if}
	{#if vm.items.length > 0}
		<vigil.Panel class="rounded-lg p-6" titleID="inflation-items">
			<h2 id="inflation-items" class="nq-panel-title">{t('Everyday prices')}</h2>
			<div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{#each vm.items as item, i (i)}
					<div class="rounded-lg border border-current/10 p-4">
						<p class="text-sm"><span class="mr-1">{item.emoji}</span>{item.name}</p>
						<p class="mt-2 text-lg font-semibold tabular-nums">{tLabel(item.value)}</p>
						{#if item.change}
							<p class="mt-1 text-xs text-muted-foreground">{item.change}</p>
						{/if}
					</div>
				{/each}
			</div>
		</vigil.Panel>
	{/if}
	<!-- economyNewsShell: Go lazy-loaded /economy/news so a provider fetch never blocked the page. -->
	<div id="economy-news-section">
		{#await data.news}
			<EconomyNewsShell />
		{:then news}
			<EconomyNewsSection items={news?.items ?? null} />
		{/await}
	</div>
{/snippet}

{#snippet personalInflationBody()}
	<section class="glass-card p-6">
		<h2 class="nq-panel-title">
			{t('Your spending-weighted rate')}
		</h2>
		{#if vm.personal.hasRate}
			<p class="mt-3 text-5xl font-semibold tracking-tight text-[var(--color-tint)]">
				{vm.personal.rate}
			</p>
			{#if vm.personal.comparison}
				<p class="mt-2 font-medium">{tLabel(vm.personal.comparison)}</p>
			{/if}
		{:else}
			<p class="mt-3 text-2xl font-bold">{t('Not enough mapped spending yet')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t(
					'Add groceries, housing, utilities, transport, or other everyday expenses to build your rate.'
				)}
			</p>
		{/if}
		<div class="mt-5 grid gap-3 sm:grid-cols-3">
			<div class="rounded-lg border border-current/10 p-4">
				<p class="text-xs text-muted-foreground">{t('Official inflation')}</p>
				<p class="mt-1 text-xl font-semibold">{vm.personal.officialRate}</p>
			</div>
			<div class="rounded-lg border border-current/10 p-4">
				<p class="text-xs text-muted-foreground">{t('Average monthly spend')}</p>
				<p class="mt-1 text-xl font-semibold">{vm.personal.monthlySpend}</p>
			</div>
			{#if vm.personal.annualImpact}
				<div class="rounded-lg border border-current/10 p-4">
					<p class="text-xs text-muted-foreground">{t('Estimated annual price impact')}</p>
					<p class="mt-1 text-xl font-semibold">{vm.personal.annualImpact}</p>
				</div>
			{/if}
		</div>
	</section>
	<section class="glass-card p-6">
		<div class="flex items-center justify-between">
			<h2 class="nq-panel-title">{t('Expense coverage')}</h2>
			<span class="font-semibold tabular-nums">{tLabel(vm.personal.coverage)}</span>
		</div>
		<progress
			class="mt-3 h-2 w-full overflow-hidden rounded-full"
			value={formatFloat(vm.personal.coverageValue, 0)}
			max="100"
			aria-label={t('Mapped expense coverage')}
		></progress>
		<p class="mt-3 text-sm text-muted-foreground">
			{t(
				'%@ of %@ matched to an official category, from %@ expenses over %@ months',
				vm.personal.mappedSpend,
				vm.personal.totalSpend,
				vm.personal.expenseCount,
				vm.personal.periodMonths
			)}
		</p>
	</section>
	{#if vm.personal.components.length > 0}
		<section class="glass-card p-6">
			<h2 class="nq-panel-title">{t('What drives your rate')}</h2>
			<p class="mt-0.5 text-footnote text-muted-foreground">
				{t('Official components weighted by your expenses')}
			</p>
			<div class="mt-4 divide-y divide-current/10">
				{#each vm.personal.components as component, i (i)}
					<div class="flex items-center justify-between gap-4 py-4">
						<div>
							<p class="font-medium">{tLabel(component.category)}</p>
							<MetaLine
								class="mt-1 text-xs text-muted-foreground"
								items={[component.macroCategory, component.weight]}
							/>
						</div>
						<div class="text-right">
							<p class="font-semibold tabular-nums">{component.rate}</p>
							<p class="mt-1 text-xs text-muted-foreground">{tLabel(component.spend)}</p>
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}
	<p class="mt-4 text-xs text-muted-foreground">
		{t(
			'Calculated from recorded expenses. Savings, investments, and categories without an official match are excluded.'
		)}
	</p>
{/snippet}

{#snippet growthBody()}
	{#if vm.riskLabel || vm.officialRecession !== null || vm.yieldCurveSpread}
		<section class="glass-card p-6">
			<h2 class="nq-panel-title">{t('Risk snapshot')}</h2>
			<div class="mt-4 grid gap-3 sm:grid-cols-3">
				{#if vm.riskLabel}
					<div class="rounded-lg border border-current/10 p-4">
						<p class="text-xs text-muted-foreground">{t('Risk label')}</p>
						<p class="mt-1 text-lg font-semibold capitalize">{tLabel(vm.riskLabel)}</p>
					</div>
				{/if}
				{#if vm.officialRecession !== null}
					<div class="rounded-lg border border-current/10 p-4">
						<p class="text-xs text-muted-foreground">{t('Official recession')}</p>
						<p class="mt-1 text-lg font-semibold">{vm.officialRecession ? t('Yes') : t('No')}</p>
					</div>
				{/if}
				{#if vm.yieldCurveSpread}
					<div class="rounded-lg border border-current/10 p-4">
						<p class="text-xs text-muted-foreground">{t('10Y–2Y spread')}</p>
						<p class="mt-1 text-lg font-semibold">{tLabel(vm.yieldCurveSpread)}</p>
					</div>
				{/if}
			</div>
		</section>
	{/if}
	{@render indicatorGrid()}
{/snippet}

{#snippet fedBody()}
	<section class="glass-card p-6">
		<div class="flex flex-wrap items-start justify-between gap-3">
			<div>
				<h2 class="nq-panel-title">{vm.institution}</h2>
				<MetaLine
					class="mt-2 text-sm text-muted-foreground"
					items={[
						t('Inflation vs %@ target', vm.inflationTarget),
						t('Gap %@', vm.distanceToTarget)
					]}
				/>
			</div>
			{#if vm.stance}
				<span
					class="rounded-full bg-[var(--color-tint)]/15 px-3 py-1 text-xs font-semibold capitalize"
					>{tLabel(vm.stance)}</span
				>
			{/if}
		</div>
		{#if vm.hasMeeting}
			<div class="mt-5 rounded-lg border border-current/10 px-4 py-3">
				<p class="font-semibold">{readableDates(tLabel(vm.meeting.label), locale())}</p>
				{#if vm.meeting.daysRemaining}
					<p class="mt-1 text-sm text-muted-foreground">{tLabel(vm.meeting.daysRemaining)}</p>
				{/if}
				{#if vm.meeting.hasOdds}
					<div class="mt-3 space-y-2">
						{#each vm.meeting.odds as odd, i (i)}
							<div class="flex justify-between text-sm">
								<span>{odd.move}</span>
								<span class="font-semibold">{odd.probability}</span>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</section>
	{@render indicatorGrid()}
{/snippet}

{#snippet indicatorGrid()}
	<vigil.CommandDeck class="is-2col gap-(--card-pad)!">
		{#each vm.indicators as ind, i (i)}
			<!-- Go passes the label as the panel's titleID (aria-labelledby); kept as-is. -->
			<vigil.Panel class="rounded-lg p-5" titleID={ind.label}>
				<p class="command-metric-label">{tLabel(ind.label)}</p>
				{#if ind.covered}
					<p class="mt-2 text-2xl font-bold tabular-nums">{tLabel(ind.value)}</p>
					{#if ind.detail}
						<p class="mt-1 text-sm text-muted-foreground">{tLabel(ind.detail)}</p>
					{/if}
					{#if ind.asOf}
						<p class="mt-2 text-xs text-muted-foreground">
							{readableDates(tLabel(ind.asOf), locale())}
						</p>
					{/if}
				{:else}
					<p class="mt-2 text-sm font-semibold text-muted-foreground">{t('Not covered')}</p>
					<span
						class="mt-3 inline-flex rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning"
						>{t('limited coverage')}</span
					>
				{/if}
			</vigil.Panel>
		{/each}
	</vigil.CommandDeck>
{/snippet}
