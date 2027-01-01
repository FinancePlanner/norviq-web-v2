<script lang="ts">
	// scenarios.Page(vm) — norviq-web internal/pages/scenarios/page.templ.
	//
	// Fragment routes → v2 (all at the Go URLs, all behind the same gate):
	//   POST /scenarios/snapshot-review   → +server.ts JSON → SnapshotReview.svelte
	//   POST /scenarios/runs, /scenarios/configurations/{id}/runs → { redirect }
	//   GET/DELETE /scenarios/runs/{id}   → JSON polled / cancelled by RunCard.svelte
	//   POST /scenarios/compare           → JSON → Comparison.svelte
	//   POST /scenarios/risk-profiles, DELETE …/risk-profiles/{id}, DELETE …/configurations/{id} → { redirect }
	//
	// Go oddity not kept: @Management(vm.Workspace) sat inside the runs loop
	// (and inside the compare <form>), so it rendered once per run, with nested
	// forms the browser dropped. v2 renders it once, after the runs list, and
	// only when there are runs, as Go did.
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { civilDateLabel } from '#lib/as-of.js';
	import { goto } from '$app/navigation';
	import {
		CheckboxField,
		EmptyState,
		Field,
		FormErrorBanner,
		NativeInput,
		SecondarySubmitButton,
		SelectField,
		SkeletonBlock,
		SubmitButton,
		TextareaField
	} from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { postForm } from '#lib/features/planning-tools/scenarios/client.js';
	import Comparison from '#lib/features/planning-tools/scenarios/Comparison.svelte';
	import Management from '#lib/features/planning-tools/scenarios/Management.svelte';
	import RunCard from '#lib/features/planning-tools/scenarios/RunCard.svelte';
	import SnapshotReview from '#lib/features/planning-tools/scenarios/SnapshotReview.svelte';
	import type {
		CompareResponse,
		ScenarioRun,
		SnapshotReviewResponse
	} from '#lib/features/planning-tools/scenarios/types.js';
	import { goG, uid } from '#lib/features/planning-tools/scenarios/view.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const workspace = $derived(data.workspace);

	// #scenario-form-error, #scenario-snapshot-review and #scenario-comparison.
	let formError = $state('');
	let review = $state<
		{ kind: 'review'; review: SnapshotReviewResponse } | { kind: 'error'; message: string } | null
	>(null);
	let comparison = $state<ScenarioRun[] | null>(null);
	let reviewPending = $state(false);
	let comparePending = $state(false);

	const assetClassOptions: Option[] = [
		{ value: 'stock', label: t('Stock') },
		{ value: 'etf', label: 'ETF' },
		{ value: 'mutual_fund', label: t('Mutual fund') },
		{ value: 'crypto', label: t('Crypto') },
		{ value: 'cash', label: t('Cash') },
		{ value: 'bond', label: t('Bond') },
		{ value: 'real_estate', label: t('Real estate / REIT') },
		{ value: 'commodity', label: t('Commodity') }
	];

	// options.go
	const portfolioOptions = $derived<Option[]>([
		{ value: '', label: t('Choose portfolio') },
		...workspace.portfolios.map((p) => ({ value: uid(p.id), label: p.name }))
	]);
	const goalOptions = $derived<Option[]>([
		{ value: '', label: t('No linked goal') },
		...workspace.goals.map((g) => ({ value: uid(g.id), label: g.name }))
	]);
	const historicalPresetOptions = $derived<Option[]>(
		workspace.catalog.historicalScenarios.map((item) => ({
			value: item.id,
			label: `${item.name} (${civilDateLabel(item.startDate, locale())} – ${civilDateLabel(item.endDate, locale())})`
		}))
	);

	// HX-Redirect: a full navigation in Go, so the page starts over.
	async function navigate(to: string) {
		formError = '';
		review = null;
		comparison = null;
		await goto(to, { invalidateAll: true });
	}

	async function reviewSnapshot(event: SubmitEvent) {
		event.preventDefault();
		reviewPending = true;
		const result = await postForm<SnapshotReviewResponse>(
			'/scenarios/snapshot-review',
			new FormData(event.currentTarget as HTMLFormElement)
		);
		reviewPending = false;
		if (result?.kind === 'ok') review = { kind: 'review', review: result.data };
		else if (result?.kind === 'formError') review = { kind: 'error', message: result.message };
	}

	async function compare(event: SubmitEvent) {
		event.preventDefault();
		comparePending = true;
		const result = await postForm<CompareResponse>(
			'/scenarios/compare',
			new FormData(event.currentTarget as HTMLFormElement)
		);
		comparePending = false;
		if (result?.kind === 'ok') comparison = result.data.runs;
	}
</script>

<svelte:head>
	<title>{t('Scenario planning')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-canvas-page scenarios-modern-page">
	<vigil.ModernPageHeader title={t('Scenario planning')} />
	{#if data.errorMessage !== ''}
		<div>
			<FormErrorBanner message={tLabel(data.errorMessage)} />
		</div>
	{/if}
	{#if data.errorMessage === ''}
		<div class="vigil-command-split flex flex-col gap-[var(--card-pad)]">
			<div class="vigil-command-split-main">
				<vigil.Panel>
					<vigil.PanelHeader title={t('Build a stress test')} />
					<form onsubmit={reviewSnapshot} class="space-y-5">
						<div id="scenario-form-error">
							{#if formError}<FormErrorBanner message={tLabel(formError)} />{/if}
						</div>
						<Field
							name="name"
							label={t('Name')}
							value="Portfolio stress test"
							required
							class="mt-2 w-full"
							wrapperClass="block text-sm font-medium"
						/>
						<div class="grid gap-4 sm:grid-cols-2">
							<SelectField
								name="portfolioId"
								label={t('Portfolio')}
								required
								class="mt-2"
								wrapperClass="block text-sm font-medium"
								options={portfolioOptions}
							/>
							<Field
								name="baseCurrency"
								label={t('Base currency')}
								value="USD"
								required
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								maxlength={3}
							/>
							{#if workspace.cryptoHoldings.length > 0}
								<fieldset class="rounded-lg border p-4 sm:col-span-2">
									<legend class="px-1 text-sm font-medium">{t('Include crypto holdings')}</legend>
									<div class="mt-2 grid gap-2 sm:grid-cols-2">
										{#each workspace.cryptoHoldings as holding (holding.id)}
											<label class="flex items-center gap-2 text-sm">
												<CheckboxField name="cryptoHoldingId" value={uid(holding.id)} />
												<span>{holding.symbol} ({goG(holding.quantity, 8)})</span>
											</label>
										{/each}
									</div>
									<p class="mt-2 text-xs text-muted-foreground">
										{t('Only the crypto you select is included.')}
									</p>
								</fieldset>
							{/if}
						</div>
						<SelectField
							name="financialGoalId"
							label={t('Financial goal (optional)')}
							class="mt-2"
							wrapperClass="block text-sm font-medium"
							options={goalOptions}
						/>
						<fieldset>
							<legend class="text-sm font-medium">{t('Scenario type')}</legend>
							<div class="mt-2 grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-2">
								<label class="cursor-pointer rounded-lg border p-3 text-center text-sm">
									<NativeInput type="radio" name="kind" value="historical" class="mr-1" checked />
									{t('Historical')}
								</label>
								<label class="cursor-pointer rounded-lg border p-3 text-center text-sm">
									<NativeInput type="radio" name="kind" value="custom" class="mr-1" />
									{t('Custom')}
								</label>
								<label class="cursor-pointer rounded-lg border p-3 text-center text-sm">
									<NativeInput type="radio" name="kind" value="monte_carlo" class="mr-1" />
									{t('Monte Carlo')}
								</label>
							</div>
						</fieldset>
						<SelectField
							name="historicalPreset"
							label={t('Historical event')}
							class="mt-2"
							wrapperClass="block text-sm font-medium"
							options={historicalPresetOptions}
						/>
						<div class="grid gap-4 sm:grid-cols-2">
							<SelectField
								name="assetClassTarget"
								label={t('Asset class')}
								options={assetClassOptions}
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
							/>
							<Field
								name="assetClassShock"
								label={t('Asset-class shock (%)')}
								type="number"
								value="-20"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="-100"
								max="100"
								step="0.1"
							/>
							<SelectField
								name="recovery"
								label={t('Recovery')}
								options={[
									{ value: 'none', label: t('None') },
									{ value: 'linear', label: t('Linear') },
									{ value: 'mean_reverting', label: t('Mean reverting') }
								]}
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
							/>
							<Field
								name="customHorizonMonths"
								label={t('Custom horizon (months)')}
								type="number"
								value="12"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="1"
								max="120"
							/>
							<Field
								name="rateShiftBps"
								label={t('Rate shift (bps)')}
								type="number"
								value="0"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="-5000"
								max="5000"
							/>
							<Field
								name="volatilityMultiplier"
								label={t('Volatility multiplier')}
								type="number"
								value="1"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="0"
								max="10"
								step="0.1"
							/>
							<Field
								name="monteCarloHorizonMonths"
								label={t('Monte Carlo horizon (months)')}
								type="number"
								value="360"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="1"
								max="600"
							/>
							<Field
								name="paths"
								label={t('Paths')}
								type="number"
								value="10000"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="100"
								max="50000"
							/>
							<SelectField
								name="distribution"
								label={t('Distribution')}
								options={[
									{ value: 'block_bootstrap', label: t('Block bootstrap') },
									{ value: 'normal', label: t('Multivariate normal') },
									{ value: 'student_t', label: t('Student-t') }
								]}
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
							/>
							<Field
								name="annualReturn"
								label={t('Expected annual return (%)')}
								type="number"
								value="7"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="-100"
								max="100"
								step="0.1"
							/>
							<Field
								name="annualVolatility"
								label={t('Annual volatility (%)')}
								type="number"
								value="15"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="0"
								max="500"
								step="0.1"
							/>
							<Field
								name="inflation"
								label={t('Inflation (%)')}
								type="number"
								value="2"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="-20"
								max="100"
								step="0.1"
							/>
							<Field
								name="monthlyContribution"
								label={t('Monthly contribution')}
								type="number"
								value="0"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="0"
								step="1"
							/>
							<Field
								name="contributionGrowth"
								label={t('Annual contribution growth (%)')}
								type="number"
								value="0"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="-100"
								max="100"
								step="0.1"
							/>
							<Field
								name="degreesOfFreedom"
								label={t('Student-t degrees of freedom')}
								type="number"
								value="5"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="2.01"
								max="100"
								step="0.1"
							/>
							<Field
								name="bootstrapBlockMonths"
								label={t('Bootstrap block (months)')}
								type="number"
								value="6"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
								min="1"
								max="120"
							/>
							<Field
								name="seed"
								label={t('Random seed (optional)')}
								type="number"
								class="mt-2 w-full"
								wrapperClass="block text-sm font-medium"
							/>
						</div>
						<details class="rounded-lg border p-4">
							<summary class="cursor-pointer text-sm font-medium"
								>{t('Scoped custom shocks')}</summary
							>
							<p class="mt-2 text-xs text-muted-foreground">
								{t(
									'Optional target and percentage pairs. Applicable shocks compound; a holding target overrides broader percentage shocks.'
								)}
							</p>
							<div class="mt-4 grid gap-4 sm:grid-cols-2">
								<Field
									name="holdingShockTarget"
									label={t('Holding ID')}
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
								/><Field
									name="holdingShock"
									label={t('Holding shock (%)')}
									type="number"
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
									min="-100"
									max="100"
									step="0.1"
								/>
								<Field
									name="sectorShockTarget"
									label={t('Sector')}
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
								/><Field
									name="sectorShock"
									label={t('Sector shock (%)')}
									type="number"
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
									min="-100"
									max="100"
									step="0.1"
								/>
								<Field
									name="regionShockTarget"
									label={t('Region')}
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
								/><Field
									name="regionShock"
									label={t('Region shock (%)')}
									type="number"
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
									min="-100"
									max="100"
									step="0.1"
								/>
								<Field
									name="currencyShockTarget"
									label={t('Currency')}
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
									maxlength={3}
								/><Field
									name="currencyShock"
									label={t('Currency shock (%)')}
									type="number"
									class="mt-2 w-full"
									wrapperClass="block text-sm font-medium"
									min="-100"
									max="100"
									step="0.1"
								/>
							</div>
						</details>
						<details class="rounded-lg border p-4">
							<summary class="cursor-pointer text-sm font-medium"
								>{t('Advanced multi-asset assumptions')}</summary
							>
							<p class="mt-2 text-xs text-muted-foreground">
								{t('Optional JSON arrays using the same asset order. Covariance is annualized.')}
							</p>
							<div class="mt-4 grid gap-4">
								<TextareaField
									name="assetWeights"
									label={t('Asset weights')}
									placeholder="[0.6, 0.4]"
									class="mt-2 min-h-20 w-full font-mono text-xs"
									wrapperClass="block text-sm font-medium"
								/>
								<TextareaField
									name="assetAnnualReturns"
									label={t('Annual returns')}
									placeholder="[0.08, 0.04]"
									class="mt-2 min-h-20 w-full font-mono text-xs"
									wrapperClass="block text-sm font-medium"
								/>
								<TextareaField
									name="annualCovariance"
									label={t('Annual covariance matrix')}
									placeholder="[[0.04, 0.006], [0.006, 0.01]]"
									class="mt-2 min-h-24 w-full font-mono text-xs"
									wrapperClass="block text-sm font-medium"
								/>
							</div>
						</details>
						<CheckboxField
							name="isSaved"
							label={t('Save this configuration')}
							value="true"
							wrapperClass="flex items-center gap-2 text-sm"
						/>
						<SubmitButton class="w-full">{t('Review snapshot')}</SubmitButton>
					</form>
					<div
						id="scenario-snapshot-loading"
						class="skeleton-indicator mt-5"
						class:htmx-request={reviewPending}
					>
						<SkeletonBlock heightClass="h-40" />
					</div>
					<div id="scenario-snapshot-review" class="mt-5">
						{#if review?.kind === 'review'}
							<SnapshotReview
								snapshot={review.review.snapshot}
								values={review.review.values}
								onformerror={(message) => (formError = message)}
								onredirect={navigate}
							/>
						{:else if review?.kind === 'error'}
							<FormErrorBanner message={tLabel(review.message)} />
						{/if}
					</div>
				</vigil.Panel>
			</div>
			<vigil.CommandSplitAside>
				<div class="flex items-end justify-between">
					<h2 class="text-title3 font-semibold">{t('Recent runs')}</h2>
					<span class="text-footnote text-muted-foreground tabular-nums"
						>{t('%@ runs', workspace.runs.length)}</span
					>
				</div>
				<form onsubmit={compare}>
					<div class="vigil-dense-list mt-4 gap-[var(--card-pad)]!">
						{#if workspace.runs.length === 0}
							<EmptyState
								title={t('No scenarios yet')}
								description={t(
									'Build your first stress test to see its progress and results here.'
								)}
							/>
						{/if}
						{#each workspace.runs as run (run.id)}
							<div class="flex items-start gap-3">
								{#if run.state === 'completed'}
									<CheckboxField
										name="runId"
										value={uid(run.id)}
										wrapperClass="mt-6"
										aria-label={t('Include run in comparison')}
									/>
								{/if}
								<div class="min-w-0 flex-1"><RunCard {run} /></div>
							</div>
						{/each}
					</div>
					<SecondarySubmitButton class="mt-4 w-full"
						>{t('Compare selected runs')}</SecondarySubmitButton
					>
				</form>
				{#if workspace.runs.length > 0}
					<Management
						{workspace}
						onformerror={(message) => (formError = message)}
						onredirect={navigate}
					/>
				{/if}
				<div
					id="scenario-comparison-loading"
					class="skeleton-indicator mt-6"
					class:htmx-request={comparePending}
				>
					<SkeletonBlock heightClass="h-40" />
				</div>
				<div id="scenario-comparison" class="mt-6">
					{#if comparison}<Comparison runs={comparison} />{/if}
				</div>
			</vigil.CommandSplitAside>
		</div>
	{/if}
</div>
