<script lang="ts">
	// automation.ForecastPage(vm) + ForecastResults(run) — norviq-web
	// internal/pages/automation/page.templ. Plain form posts, as in Go:
	// POST /forecast is this page's default action; /forecast/{id},
	// /forecast/{id}/run and /forecast/{id}/delete are +server.ts handlers.
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import {
		CheckboxField,
		EmptyState,
		Field,
		GhostButton,
		SelectField,
		SubmitButton
	} from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import * as table from '#lib/components/norviq/tui/table/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import { formatFloat } from '#lib/format.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		cashFlowSourceLabel,
		forecastAction,
		forecastSubmitLabel,
		forecastValue,
		money
	} from '#lib/features/planning-tools/forecast/view.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);

	// portfolioOptions(vm.Portfolios, selectedPortfolio, "Choose portfolio"). Go
	// compared the forecast's portfolioListId string with uuid.String() (lower case).
	const portfolioOptions = $derived<Option[]>([
		{ value: '', label: t('Choose portfolio') },
		...vm.portfolios.map((p) => {
			const id = p.id.toLowerCase();
			return {
				value: id,
				label: p.name,
				selected: vm.editing != null && vm.editing.portfolioListId === id
			};
		})
	]);

	const run = $derived(vm.run);
	const currency = $derived(run?.assumptions.baseCurrency ?? '');
	/** A forecast amount in its currency and the page locale. */
	const fmt = (value: number, code: string) => money(value, code, locale());

	function confirmDelete(event: SubmitEvent) {
		if (!confirm(t('Delete this forecast and its runs?'))) event.preventDefault();
	}
</script>

<svelte:head>
	<title>{t('Net worth forecast')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

<div class="app-page-content vigil-deck-page automation-modern-page">
	<vigil.ModernPageHeader
		title={t('Net worth forecast')}
		subtitle={t('Projected from your portfolio, income, spending, cash, and crypto.')}
	/>
	{#if vm.error !== ''}
		<div class="rounded-xl border border-danger p-4" role="alert">{tLabel(vm.error)}</div>
	{/if}
	<section class="glass-card">
		<vigil.PanelHeader
			title={t('Forecast assumptions')}
			desc={vm.defaults
				? t(
						'Suggested from %@: income %@, spending %@, net flow %@.',
						cashFlowSourceLabel(vm.defaults.cashFlowSource, t),
						fmt(vm.defaults.monthlyIncome, vm.defaults.baseCurrency),
						fmt(vm.defaults.monthlySpending, vm.defaults.baseCurrency),
						fmt(vm.defaults.monthlyNetFlow, vm.defaults.baseCurrency)
					)
				: ''}
		>
			{#snippet trailing()}
				{#if vm.editing}
					<GhostButton href="/forecast">{t('Cancel editing')}</GhostButton>
				{/if}
			{/snippet}
		</vigil.PanelHeader>
		<form class="grid gap-4 md:grid-cols-4" method="post" action={forecastAction(vm)}>
			<SelectField
				name="portfolio_id"
				label={t('Portfolio')}
				required
				disabled={vm.editing != null}
				wrapperClass="grid gap-1 text-sm"
				options={portfolioOptions}
			/>
			<Field
				name="name"
				label={t('Name')}
				value={forecastValue(vm, 'name')}
				required
				wrapperClass="grid gap-1 text-sm"
			/>
			<Field
				name="base_currency"
				label={t('Base currency')}
				value={forecastValue(vm, 'baseCurrency')}
				required
				class="tabular-nums"
				wrapperClass="grid gap-1 text-sm"
				minlength={3}
				maxlength={3}
			/>
			<Field
				name="horizon"
				label={t('Horizon (months)')}
				type="number"
				value={forecastValue(vm, 'horizon')}
				required
				wrapperClass="grid gap-1 text-sm"
				min="12"
				max="600"
			/>
			<Field
				name="path_count"
				label={t('Simulation paths')}
				type="number"
				value={forecastValue(vm, 'pathCount')}
				required
				wrapperClass="grid gap-1 text-sm"
				min="100"
				max="10000"
				step="100"
			/>
			<Field
				name="income"
				label={t('Monthly income override')}
				type="number"
				value={forecastValue(vm, 'income')}
				placeholder={t('Use suggested')}
				wrapperClass="grid gap-1 text-sm"
				step="0.01"
				min="0"
			/>
			<Field
				name="spending"
				label={t('Monthly spending override')}
				type="number"
				value={forecastValue(vm, 'spending')}
				placeholder={t('Use suggested')}
				wrapperClass="grid gap-1 text-sm"
				step="0.01"
				min="0"
			/>
			<Field
				name="target"
				label={t('Target amount')}
				type="number"
				value={forecastValue(vm, 'target')}
				wrapperClass="grid gap-1 text-sm"
				step="0.01"
				min="0"
			/>
			<Field
				name="income_growth"
				label={t('Income growth %')}
				type="number"
				value={forecastValue(vm, 'incomeGrowth')}
				wrapperClass="grid gap-1 text-sm"
				step="0.1"
			/>
			<Field
				name="spending_growth"
				label={t('Spending growth %')}
				type="number"
				value={forecastValue(vm, 'spendingGrowth')}
				wrapperClass="grid gap-1 text-sm"
				step="0.1"
			/>
			<Field
				name="inflation"
				label={t('Inflation %')}
				type="number"
				value={forecastValue(vm, 'inflation')}
				wrapperClass="grid gap-1 text-sm"
				step="0.1"
				min="0"
			/>
			<CheckboxField
				name="cash"
				label={t('Include cash')}
				checked={vm.editing == null || vm.editing.includeCash}
				wrapperClass="flex items-center gap-2 text-sm"
			/>
			<CheckboxField
				name="crypto"
				label={t('Include crypto')}
				checked={vm.editing != null && vm.editing.includeCrypto}
				wrapperClass="flex items-center gap-2 text-sm"
			/>
			<div><SubmitButton class="btn-primary">{tLabel(forecastSubmitLabel(vm))}</SubmitButton></div>
		</form>
	</section>
	<section class="grid gap-4 md:grid-cols-2">
		{#each vm.forecasts as forecast (forecast.id)}
			<article class="glass-card">
				<h2 class="font-semibold">{forecast.name}</h2>
				<MetaLine
					class="text-sm text-muted-foreground"
					items={[
						t('%@ months', forecast.horizonMonths),
						t('%@ simulated outcomes', forecast.pathCount),
						forecast.baseCurrency
					]}
				/>
				<div class="mt-3 flex flex-wrap gap-2">
					<form method="post" action={'/forecast/' + forecast.id + '/run'}>
						<SubmitButton class="btn-primary">{t('Run now')}</SubmitButton>
					</form>
					<GhostButton href={'/forecast?edit=' + forecast.id}>{t('Edit')}</GhostButton>
					<form
						method="post"
						action={'/forecast/' + forecast.id + '/delete'}
						onsubmit={confirmDelete}
					>
						<SubmitButton>{t('Delete')}</SubmitButton>
					</form>
				</div>
			</article>
		{:else}
			<div class="md:col-span-2">
				<EmptyState
					title={t('No forecast yet')}
					description={t('Save a forecast to see where your net worth could be.')}
				/>
			</div>
		{/each}
	</section>
	{#if run}
		<section class="rounded-lg border border-border p-4 md:p-5">
			<vigil.PanelHeader
				title={t('Latest projection')}
				desc={t(
					'Starting value %@. Income and spending remain separate throughout the simulation.',
					fmt(run.startingValue, currency)
				)}
			/>
			{#if run.targetProbability != null}
				<p class="mt-2 font-semibold">
					{t('Target probability: %@%%', formatFloat(run.targetProbability * 100, 1))}
				</p>
			{/if}
			<div class="mt-4 overflow-x-auto" {@attach scrollRegion(t('Latest projection'))}>
				<table.Table class="w-full text-sm [&_td+td]:pl-3 [&_th+th]:pl-3">
					<thead
						><tr class="text-left"
							><th>{t('Month')}</th><th class="text-right">{t('Income')}</th><th class="text-right"
								>{t('Spending')}</th
							><th class="text-right">P10</th><th class="text-right">P50</th><th class="text-right"
								>P90</th
							></tr
						></thead
					>
					<tbody>
						{#each run.timeline as point, index (index)}
							{#if index === 0 || index === run.timeline.length - 1 || point.month % 12 === 0}
								<tr class="border-t border-border">
									<td class="py-2 tabular-nums">{point.month}</td>
									<td class="text-right tabular-nums">{fmt(point.monthlyIncome, currency)}</td>
									<td class="text-right tabular-nums">{fmt(point.monthlySpending, currency)}</td>
									{#each point.bands as band, bandIndex (bandIndex)}
										{#if band.percentile === 10 || band.percentile === 50 || band.percentile === 90}
											<td class="text-right tabular-nums">{fmt(band.value, currency)}</td>
										{/if}
									{/each}
								</tr>
							{/if}
						{/each}
					</tbody>
				</table.Table>
			</div>
		</section>
	{/if}
</div>
