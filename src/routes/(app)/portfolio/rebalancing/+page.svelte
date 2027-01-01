<script lang="ts">
	// pages/portfolio/rebalancing.templ RebalancingPage. The Go simulate/plan/model
	// forms were hx-post swaps of #rebalancing-page; here they are form actions
	// with use:enhance (simulate keeps the page, the others redirect back).
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import Field from '#lib/components/norviq/Field.svelte';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import SecondarySubmitButton from '#lib/components/norviq/SecondarySubmitButton.svelte';
	import CheckboxField from '#lib/components/norviq/CheckboxField.svelte';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import RebalancingPolicyEditor from '#lib/features/portfolio/automation/RebalancingPolicyEditor.svelte';
	import {
		amount,
		basisPoints,
		defaultPlanName,
		driftBadge,
		driftTone,
		fixed,
		moment,
		severityLabel,
		signedBasisPoints,
		signedTradeAmount
	} from '#lib/features/portfolio/automation/format.js';
	import type {
		RebalancingAllocationRow,
		RebalancingViewModel
	} from '#lib/features/portfolio/automation/types.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// The simulate action renders the same page with the simulation (or its
	// error) on top of the freshly loaded view model, like the Go handler.
	const vm: RebalancingViewModel = $derived.by(() => {
		const base = data.vm;
		if (!form || !('portfolioID' in form)) return base;
		const out = { ...base };
		if ('error' in form && form.error) out.error = form.error;
		if ('simulation' in form && form.simulation) {
			out.simulation = form.simulation;
			out.cashFlow = form.cashFlow ?? 0;
		}
		return out;
	});
	const sel = $derived(vm.selected);
	const zone = $derived(data.timezone ?? 'UTC');
	const act = (name: string, extra: Record<string, string> = {}) =>
		'/portfolio/rebalancing?' +
		new URLSearchParams({ portfolio: sel?.id ?? '', ...extra }).toString() +
		'&/' +
		name;
	const trades = $derived(vm.simulation?.trades ?? []);
</script>

<svelte:head>
	<title>{t('Portfolio rebalancing')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

{#snippet simMetric(label: string, value: string)}
	<div class="rounded-xl bg-current/5 p-3">
		<p class="text-xs text-muted-foreground">{tLabel(label)}</p>
		<p class="mt-1 font-semibold tabular-nums">{value}</p>
	</div>
{/snippet}

{#snippet simulationHidden()}
	{#if vm.overview.model}
		<input type="hidden" name="modelId" value={vm.overview.model.id} />
		<input type="hidden" name="modelRevision" value={String(vm.overview.model.revision)} />
	{/if}
	<input type="hidden" name="cashFlow" value={fixed(vm.cashFlow, 2)} />
{/snippet}

{#snippet driftTableRow(row: RebalancingAllocationRow, currency: string, child: boolean)}
	<tr class={['border-b border-current/5', child && 'opacity-75']}>
		<td class={['py-3 font-medium', child && 'pl-5 text-xs']}
			>{tLabel(row.label)}
			{#if row.symbol}
				<span class="ml-2 text-xs text-muted-foreground tabular-nums">{row.symbol}</span>
			{/if}
		</td>
		<td class="py-3 text-right tabular-nums">{basisPoints(row.currentBasisPoints)}</td><td
			class="py-3 text-right text-muted-foreground tabular-nums"
			>{basisPoints(row.targetBasisPoints)}</td
		><td class={['py-3 text-right font-medium tabular-nums', driftTone(row.severity)]}
			>{signedBasisPoints(row.driftBasisPoints)}</td
		><td class="py-3 text-right text-muted-foreground tabular-nums"
			>{amount(row.driftValue, currency, locale())}</td
		>
	</tr>
{/snippet}

<div id="rebalancing-page" class="app-page-content vigil-canvas-page portfolio-modern-page">
	<vigil.ModernPageHeader title={t('Rebalancing')} />
	{#if vm.notice}
		<div class="rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-sm" role="status">
			{tLabel(vm.notice)}
		</div>
	{/if}
	{#if vm.error}
		<div class="rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-sm" role="alert">
			{tLabel(vm.error)}
		</div>
	{/if}
	<nav class="segmented-control w-fit flex-wrap" aria-label={t('Portfolio scope')}>
		{#each vm.portfolios as item (item.id)}
			{@const active = sel !== null && sel.id === item.id}
			<a
				href={'/portfolio/rebalancing?portfolio=' + item.id}
				class={['segmented-link', active && 'segmented-link-active']}>{item.name}</a
			>
		{/each}
	</nav>
	{#if sel === null}
		<section class="rounded-lg border border-dashed border-current/20 p-8 text-center">
			<h2 class="text-xl font-semibold">{t('Create a portfolio first')}</h2>
			<p class="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
				{t('Each portfolio has its own allocation policy.')}
			</p>
			<PrimaryButton href="/portfolios" class="mt-5 inline-flex" fullWidth
				>{t('Open portfolios')}</PrimaryButton
			>
		</section>
	{:else}
		<div class="vigil-command-split grid gap-4">
			<div class="vigil-command-split-main">
				<!-- rebalancingOverview -->
				<section class="glass-card overflow-hidden p-0!" aria-labelledby="drift-title">
					<div class="grid gap-px bg-current/10 md:grid-cols-[1.1fr_.9fr]">
						<div class="bg-[var(--color-card-bg)] p-4 md:p-5">
							<p class="text-footnote font-semibold text-muted-foreground">
								{sel.name.toUpperCase()}
							</p>
							<div class="mt-4 flex flex-wrap items-end justify-between gap-4">
								<div>
									<p class="text-4xl font-semibold tabular-nums">
										{amount(vm.overview.totalValue, vm.overview.baseCurrency, locale())}
									</p>
									<p class="mt-2 text-sm text-muted-foreground">{t('Current portfolio value')}</p>
								</div>
								<div class="text-right">
									<p
										class={['text-3xl font-semibold tabular-nums', driftTone(vm.overview.severity)]}
									>
										{basisPoints(vm.overview.totalDriftBasisPoints)}
									</p>
									<p class="mt-2 text-sm text-muted-foreground">{t('total allocation drift')}</p>
								</div>
							</div>
							<div class="mt-6 flex flex-wrap items-center gap-3 text-sm">
								<span
									class={['rounded-lg px-2.5 py-1 font-medium', driftBadge(vm.overview.severity)]}
									>{tLabel(severityLabel(vm.overview.severity))}</span
								>
								<span class="opacity-55">{t('Prices: %@', vm.overview.priceQuality)}</span>
								{#if vm.overview.pricedAt}
									<span class="opacity-55"
										>{t('as of %@', moment(vm.overview.pricedAt, locale(), zone))}</span
									>
								{/if}
							</div>
						</div>
						<div class="bg-[var(--color-card-bg)] p-4 md:p-5">
							<vigil.PanelHeader id="drift-title" title={t('Current vs target')} />
							{#if !vm.overview.model}
								<p class="text-sm leading-6 text-muted-foreground">
									{t('Set target weights to see how far each holding has drifted.')}
								</p>
							{:else}
								<div class="space-y-4">
									{#each vm.overview.rows ?? [] as row, i (i)}
										<div>
											<div class="flex justify-between gap-3 text-sm">
												<span>{tLabel(row.label)}</span><span class="tabular-nums opacity-65"
													>{basisPoints(row.currentBasisPoints)} / {basisPoints(
														row.targetBasisPoints
													)}</span
												>
											</div>
											<div class="mt-2 grid grid-cols-2 gap-2">
												<progress
													class="h-2 w-full accent-[var(--color-accent)]"
													max="10000"
													value={row.currentBasisPoints}
													aria-label={t('%@ current allocation', row.label)}
												></progress><progress
													class="h-2 w-full opacity-45"
													max="10000"
													value={row.targetBasisPoints}
													aria-label={t('%@ target allocation', row.label)}
												></progress>
											</div>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>
					{#if (vm.overview.warnings ?? []).length > 0}
						<div class="border-t border-current/10 p-4 md:p-5">
							{#each vm.overview.warnings ?? [] as warning, i (i)}
								<p class="text-sm text-warning">{tLabel(warning.message)}</p>
							{/each}
						</div>
					{/if}
				</section>
				{#if vm.overview.model}
					<!-- rebalancingDriftTable -->
					<section class="glass-card" aria-labelledby="allocation-drift-title">
						<vigil.PanelHeader
							id="allocation-drift-title"
							title={t('Allocation drift')}
							desc={t('Positive drift is overweight; negative drift is underweight.')}
						>
							{#snippet trailing()}
								<span class="text-sm text-muted-foreground tabular-nums"
									>{t('%@ alerts', vm.overview.openAlertCount)}</span
								>
							{/snippet}
						</vigil.PanelHeader>
						<div class="overflow-x-auto">
							<vigil.DataTable box={scrollRegion(t('Table: %@', t('Allocation drift')))}>
								<thead
									><tr
										><th>{t('Group / holding')}</th><th class="text-right">{t('Current')}</th><th
											class="text-right">{t('Target')}</th
										><th class="text-right">{t('Drift')}</th><th class="text-right"
											>{t('Value gap')}</th
										></tr
									></thead
								>
								<tbody>
									{#each vm.overview.rows ?? [] as row, i (i)}
										{@render driftTableRow(row, vm.overview.baseCurrency, false)}
										{#each row.children ?? [] as child, j (j)}
											{@render driftTableRow(child, vm.overview.baseCurrency, true)}
										{/each}
									{/each}
								</tbody>
							</vigil.DataTable>
						</div>
					</section>
					<!-- rebalancingSimulator -->
					<section class="glass-card" aria-labelledby="simulator-title">
						<vigil.PanelHeader
							id="simulator-title"
							title={t('What-if simulator')}
							desc={t(
								'Try a deposit, a withdrawal or exact trades. Nothing is ordered and no holding changes.'
							)}
						>
							{#snippet trailing()}
								<span class="rounded-lg bg-current/5 px-2 py-1 text-xs font-medium"
									>{t('Planning only')}</span
								>
							{/snippet}
						</vigil.PanelHeader>
						<form
							method="POST"
							action={act('simulate')}
							use:enhance={withSpinner(
								() =>
									async ({ update }) =>
										update({ reset: false })
							)}
						>
							{@render simulationHidden()}
							<div class="flex flex-col gap-3 sm:flex-row">
								<Field
									name="cashFlow"
									label={t('Cash contribution or withdrawal')}
									type="number"
									value={fixed(vm.cashFlow, 2)}
									class="w-full tabular-nums"
									wrapperClass="flex-1 text-sm"
									step="0.01"
								/><SubmitButton class="self-end">{t('Calculate plan')}</SubmitButton>
							</div>
							{#if vm.simulation}
								<div class="mt-4 grid gap-3 sm:grid-cols-4">
									{@render simMetric(
										t('Drift before'),
										basisPoints(vm.simulation.driftBeforeBasisPoints)
									)}
									{@render simMetric(
										t('Drift after'),
										basisPoints(vm.simulation.driftAfterBasisPoints)
									)}
									{@render simMetric(
										t('Estimated fees'),
										amount(vm.simulation.estimatedFees, vm.simulation.baseCurrency, locale())
									)}
									{@render simMetric(
										t('Est. realized G/L'),
										amount(
											vm.simulation.estimatedRealizedGainLoss,
											vm.simulation.baseCurrency,
											locale()
										)
									)}
								</div>
								<div class="mt-4 space-y-2">
									{#each trades as trade, i (i)}
										<div
											class="grid items-center gap-3 rounded-lg bg-current/5 px-4 py-3 sm:grid-cols-[5rem_1fr_8rem_10rem]"
										>
											<span
												class={[
													'text-xs font-semibold',
													trade.side === 'buy' && 'text-success',
													trade.side === 'sell' && 'text-warning'
												]}>{trade.side.toUpperCase()}</span
											>
											<div>
												<p class="font-semibold tabular-nums">{trade.symbol}</p>
												<p class="text-xs text-muted-foreground">
													{t(
														'%@ shares @ %@',
														fixed(trade.quantity, 4),
														amount(trade.price, trade.currency, locale())
													)}
												</p>
											</div>
											<span class="text-right tabular-nums"
												>{amount(trade.notional, trade.currency, locale())}</span
											><label
												><span class="sr-only">{t('Override %@ amount', trade.symbol)}</span
												><NativeInput
													data-nq-control="input"
													name="overrideAmount[]"
													type="number"
													value={fixed(signedTradeAmount(trade), 2)}
													class="w-full text-right tabular-nums"
													step="0.01"
													aria-label={t('Override amount')}
												/><input
													type="hidden"
													name="overrideSymbol[]"
													value={trade.symbol}
												/></label
											>
										</div>
									{/each}
								</div>
							{/if}
						</form>
						{#if vm.simulation}
							<form
								method="POST"
								action={act('plans')}
								use:enhance={withSpinner()}
								class="mt-4 flex flex-col gap-3 border-t border-current/10 pt-4 sm:flex-row"
							>
								{@render simulationHidden()}
								{#each trades as trade, i (i)}
									<input type="hidden" name="overrideSymbol[]" value={trade.symbol} />
									<input
										type="hidden"
										name="overrideAmount[]"
										value={fixed(signedTradeAmount(trade), 2)}
									/>
								{/each}
								<Field
									name="name"
									label={t('Plan name')}
									placeholder={t('Plan name (optional)')}
									class="w-full"
									wrapperClass="flex-1"
								/><SubmitButton>{t('Save planning record')}</SubmitButton>
							</form>
						{/if}
					</section>
				{/if}
			</div>
			<vigil.CommandSplitAside>
				<div class="flex flex-col gap-4">
					{#key data.vm}
						<RebalancingPolicyEditor {vm} />
					{/key}
					<!-- rebalancingAlerts -->
					<section class="glass-card">
						<vigil.PanelHeader
							title={t('Drift alerts')}
							desc={t('Resolve automatically below 80% of the threshold.')}
						>
							{#snippet trailing()}
								<span class="text-2xl font-semibold tabular-nums">{vm.alerts.length}</span>
							{/snippet}
						</vigil.PanelHeader>
						<div class="space-y-2">
							{#each vm.alerts as alert (alert.id)}
								<div class="rounded-lg bg-current/5 p-3">
									<div class="flex justify-between gap-3">
										<div>
											<p class="font-medium">{alert.scopeName}</p>
											<p class="mt-1 text-xs text-muted-foreground">
												{t(
													'%@, threshold %@',
													signedBasisPoints(alert.driftBasisPoints),
													basisPoints(alert.thresholdBasisPoints)
												)}
											</p>
										</div>
										{#if alert.status === 'open'}
											<form
												method="POST"
												action={act('acknowledge', { alert: alert.id })}
												use:enhance={withSpinner()}
											>
												<NativeButton
													type="submit"
													class="text-xs font-medium text-muted-foreground hover:opacity-100"
													>{t('Acknowledge')}</NativeButton
												>
											</form>
										{/if}
									</div>
								</div>
							{/each}
						</div>
						<form
							method="POST"
							action={act('preferences')}
							use:enhance={withSpinner()}
							class="mt-4 flex items-center justify-between border-t border-current/10 pt-4"
						>
							<CheckboxField
								name="pushEnabled"
								label={t('Push notifications')}
								checked={vm.preferences.pushEnabled}
								wrapperClass="flex items-center gap-2 text-sm"
							/><SecondarySubmitButton>{t('Save')}</SecondarySubmitButton>
						</form>
					</section>
					<!-- rebalancingDiscipline -->
					<section class="glass-card">
						<vigil.PanelHeader title={t('Discipline record')} />
						<div class="grid grid-cols-2 gap-3">
							{@render simMetric(t('Completed'), String(vm.history.completedCount))}
							{@render simMetric(
								t('Avg. drift before'),
								basisPoints(vm.history.averageDriftBeforeBasisPoints)
							)}
							{@render simMetric(
								t('Avg. drift after'),
								basisPoints(vm.history.averageDriftAfterBasisPoints)
							)}
							{#if vm.history.averageDaysBetweenRebalances !== null && vm.history.averageDaysBetweenRebalances !== undefined}
								{@render simMetric(
									t('Avg. cadence'),
									t('%@ days', fixed(vm.history.averageDaysBetweenRebalances, 0))
								)}
							{/if}
						</div>
					</section>
				</div>
			</vigil.CommandSplitAside>
		</div>
		<!-- rebalancingPlanHistory -->
		<section class="glass-card" aria-labelledby="plan-history-title">
			<vigil.PanelHeader
				id="plan-history-title"
				title={t('Plan history')}
				desc={t('Exports are instructions for manual review. Norviq never places these orders.')}
			/>
			<div class="grid gap-3 lg:grid-cols-2">
				{#each vm.plans as plan (plan.id)}
					<article class="rounded-lg bg-current/5 p-4">
						<div class="flex items-start justify-between gap-3">
							<div>
								<h3 class="font-semibold">{tLabel(defaultPlanName(plan.name))}</h3>
								<p class="mt-1 text-xs text-muted-foreground">
									{moment(plan.createdAt, locale(), zone)}
								</p>
							</div>
							<span class="rounded-lg bg-current/5 px-2 py-1 text-xs capitalize"
								>{tLabel(plan.status)}</span
							>
						</div>
						<div class="mt-4 grid grid-cols-3 gap-3 text-sm">
							<div>
								<p class="text-xs text-muted-foreground">{t('Trades')}</p>
								<p class="mt-1 font-semibold tabular-nums">{(plan.trades ?? []).length}</p>
							</div>
							<div>
								<p class="text-xs text-muted-foreground">{t('Before')}</p>
								<p class="mt-1 font-semibold tabular-nums">
									{basisPoints(plan.driftBeforeBasisPoints)}
								</p>
							</div>
							<div>
								<p class="text-xs text-muted-foreground">{t('After')}</p>
								<p class="mt-1 font-semibold tabular-nums">
									{basisPoints(plan.driftAfterBasisPoints)}
								</p>
							</div>
						</div>
						<div class="mt-4 flex flex-wrap gap-2">
							<a
								class="btn-secondary"
								data-sveltekit-reload
								href={`/portfolio/rebalancing/${sel.id}/plans/${plan.id}/export.csv`}>CSV</a
							><a
								class="btn-secondary"
								data-sveltekit-reload
								href={`/portfolio/rebalancing/${sel.id}/plans/${plan.id}/export.pdf`}>PDF</a
							>
							{#if plan.status === 'draft' || plan.status === 'exported'}
								<form
									method="POST"
									action={act('complete', { plan: plan.id })}
									use:enhance={withSpinner()}
									class="flex flex-1 gap-2"
								>
									<Field
										name="note"
										placeholder={t('Completion note')}
										class="min-w-0"
										wrapperClass="flex-1"
										aria-label={t('Completion note')}
									/><SubmitButton>{t('Log complete')}</SubmitButton>
								</form>
							{/if}
						</div>
					</article>
				{/each}
			</div>
			{#if vm.plans.length === 0}
				<div class="rounded-lg border border-dashed border-current/20 p-8 text-center">
					<p class="font-medium">{t('No planning records yet')}</p>
					<p class="mt-2 text-sm text-muted-foreground">
						{t('Run the simulator, review the exact trades, then save a plan.')}
					</p>
				</div>
			{/if}
		</section>
	{/if}
</div>
