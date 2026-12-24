<script lang="ts">
	// goals.goalDetail(item, suggestions) with whatIf, WhatIfResult,
	// suggestionList and projectionTable.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		Field,
		SecondarySubmitButton,
		SubmitButton,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import { formatFloat } from '#lib/format.js';
	import type {
		PlanningGoalOverviewItem,
		PlanningGoalSuggestion,
		PlanningGoalWhatIfResponse
	} from './types.js';
	import { driftLabel, money, percent, sampled, trajectoryPoints } from './view.js';

	let {
		item,
		suggestions
	}: { item: PlanningGoalOverviewItem; suggestions: PlanningGoalSuggestion[] } = $props();

	// The hx-post swap target (#what-if-result). Failures leave it untouched,
	// as htmx did for Go's non-2xx plain-text errors.
	let whatIf = $state<PlanningGoalWhatIfResponse | null>(null);

	const returnPct = $derived(item.goal.expectedAnnualReturn * 100);
</script>

{#snippet detailMetric(label: string, value: string)}
	<div>
		<p class="text-footnote text-muted-foreground">{tLabel(label)}</p>
		<p class="mt-1 text-lg font-semibold tabular-nums">{value}</p>
	</div>
{/snippet}

<section class="mt-10 space-y-6" id="goal-detail">
	<div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
		<div>
			<p class="text-footnote font-semibold text-muted-foreground">{t('Selected goal')}</p>
			<h2 class="mt-2 text-2xl font-semibold">{item.goal.name}</h2>
		</div>
		<a class="btn-secondary" href={'/goals/' + item.id + '/report.pdf'} data-sveltekit-reload
			>{t('Export goal PDF')}</a
		>
	</div>
	<div class="glass-card p-6">
		<div class="grid gap-4 sm:grid-cols-4">
			{@render detailMetric(t('Progress'), percent(item.progress.percentComplete))}
			{@render detailMetric(
				t('Projected'),
				money(item.progress.projectedValueAtTarget, item.goal.baseCurrency)
			)}
			{@render detailMetric(
				t('Planned / month'),
				money(item.progress.plannedMonthlyContribution, item.goal.baseCurrency)
			)}
			{@render detailMetric(
				t('Observed / month'),
				money(item.progress.observedMonthlyContribution, item.goal.baseCurrency)
			)}
		</div>
		<div class="mt-6 overflow-hidden rounded-lg border p-3">
			<svg
				viewBox="0 0 1000 280"
				class="h-64 w-full"
				preserveAspectRatio="none"
				role="img"
				aria-label={t('Planned and projected goal trajectory')}
				><polyline
					points={trajectoryPoints(item.progress.trajectory, false)}
					fill="none"
					stroke="currentColor"
					stroke-width="3"
					stroke-dasharray="10 8"
					opacity=".35"
				></polyline><polyline
					points={trajectoryPoints(item.progress.trajectory, true)}
					fill="none"
					stroke="var(--color-tint)"
					stroke-width="5"
				></polyline></svg
			>
			<div class="flex gap-5 text-xs text-muted-foreground">
				<span>{t('— — Planned')}</span><span class="text-[var(--color-tint)]"
					>{t('—— Projected')}</span
				>
			</div>
		</div>
	</div>
	<div class="grid gap-6 xl:grid-cols-2">
		<div class="glass-card p-6">
			<h3 class="text-lg font-semibold">{t('What-if simulator')}</h3>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('See how a different contribution or return changes the plan.')}
			</p>
			<form
				class="mt-5 space-y-4"
				method="POST"
				action="?/whatIf"
				use:enhance={withSpinner(() => async ({ result }) => {
					if (result.type === 'success' && result.data?.whatIf)
						whatIf = result.data.whatIf as PlanningGoalWhatIfResponse;
				})}
			>
				<input type="hidden" name="goalId" value={item.id} />
				<Field
					name="monthlyContribution"
					label={t('Monthly contribution')}
					type="number"
					value={formatFloat(item.progress.plannedMonthlyContribution, 0)}
					class="mt-2 w-full"
					wrapperClass="block text-sm font-medium"
					min="0"
					step="25"
				/>
				<Field
					name="expectedAnnualReturn"
					label={t('Expected annual return (%)')}
					type="number"
					value={formatFloat(returnPct, 1)}
					class="mt-2 w-full"
					wrapperClass="block text-sm font-medium"
					min={formatFloat(returnPct - 1, 1)}
					max={formatFloat(returnPct + 1, 1)}
					step="0.1"
				/>
				<SubmitButton>{t('Run scenario')}</SubmitButton>
			</form>
			<div id="what-if-result" class="mt-4">
				{#if whatIf}
					<div class="rounded-lg bg-success/10 p-4 text-sm">
						<p class="font-semibold">{t('Scenario result')}</p>
						<p class="mt-1">
							{t(
								'%@ projected at target, %@',
								money(whatIf.scenario.projectedValueAtTarget, whatIf.scenario.currency),
								driftLabel(whatIf.scenario.driftState, whatIf.scenario.driftMonths)
							)}
						</p>
						<p class="mt-2 text-xs text-muted-foreground">
							{t(
								'Baseline: %@',
								money(whatIf.baseline.projectedValueAtTarget, whatIf.baseline.currency)
							)}
						</p>
					</div>
				{/if}
			</div>
		</div>
		<div class="glass-card p-6">
			<h3 class="text-lg font-semibold">{t('Adjustment options')}</h3>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Accepting prepares a draft. It never changes a budget or places trades.')}
			</p>
			<div class="mt-5 space-y-3">
				{#if suggestions.length === 0}
					<p class="text-sm text-muted-foreground">{t('No adjustment is needed right now.')}</p>
				{/if}
				{#each suggestions as suggestion (suggestion.id)}
					<div class="rounded-lg border p-4">
						<p class="font-semibold">{tLabel(suggestion.title)}</p>
						<p class="mt-1 text-sm text-muted-foreground">{tLabel(suggestion.explanation)}</p>
						<form class="mt-3" method="POST" action="?/accept" use:enhance={withSpinner()}>
							<input type="hidden" name="goalId" value={item.id} />
							<input type="hidden" name="suggestionId" value={suggestion.id} />
							<SecondarySubmitButton class="text-sm"
								>{t('Prepare review draft')}</SecondarySubmitButton
							>
						</form>
					</div>
				{/each}
			</div>
		</div>
	</div>
	<div class="glass-card overflow-hidden">
		<div class="p-6">
			<h3 class="text-lg font-semibold">{t('Projection table')}</h3>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Selected months. The report has every month.')}
			</p>
		</div>
		<div class="overflow-x-auto">
			<table class="w-full text-left text-sm">
				<thead class="border-y bg-black/5 dark:bg-white/5"
					><tr
						><th class="p-3">{t('Date')}</th><th class="p-3">{t('Planned')}</th><th class="p-3"
							>{t('Actual')}</th
						><th class="p-3">{t('Projected')}</th></tr
					></thead
				>
				<tbody>
					{#each sampled(item.progress.trajectory) as point, i (i)}
						<tr class="border-b"
							><td class="p-3">{tLabel(point.date)}</td><td class="p-3 tabular-nums"
								>{money(point.plannedValue, item.goal.baseCurrency)}</td
							><td class="p-3 tabular-nums"
								>{#if point.actualValue !== null && point.actualValue !== undefined}{money(
										point.actualValue,
										item.goal.baseCurrency
									)}{:else}<span class="opacity-40">—</span>{/if}</td
							><td class="p-3 tabular-nums"
								>{money(point.projectedValue, item.goal.baseCurrency)}</td
							></tr
						>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</section>
