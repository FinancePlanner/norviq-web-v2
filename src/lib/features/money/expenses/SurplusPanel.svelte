<script lang="ts">
	// Spending against the planned amounts, and the form that moves next month's
	// targets into investments.
	import { enhance } from '$app/forms';
	import { NativeInput, SecondarySubmitButton, SelectField } from '#lib/components/norviq/index.js';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { DASH, formatFloat } from '#lib/format.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { money } from '#lib/money.js';
	import HeadAction from './HeadAction.svelte';
	import {
		destinationGoalOptions,
		destinationPortfolioOptions,
		type BudgetDriftVM,
		type PlannerViewModel
	} from './vm.js';

	let { vm, drift, onadd }: { vm: PlannerViewModel; drift: BudgetDriftVM; onadd: () => void } =
		$props();

	// The cuts chosen in the form, added up as they move.
	let cuts = $state<HTMLFormElement | null>(null);
	let monthly = $state(0);
	function recalc() {
		if (!cuts) return;
		monthly = Array.from(cuts.querySelectorAll<HTMLInputElement>('[data-reallocation]')).reduce(
			(sum, input) => sum + (Number(input.value) || 0),
			0
		);
	}
	$effect(() => {
		if (cuts) recalc();
	});
	let destinationPortfolio = $state<HTMLSelectElement | null>(null);

	const withPercent = (amount: string, percent: string) =>
		percent ? `${amount} (${percent})` : amount;
</script>

{#snippet figure(label: string, value: string)}
	<div>
		<dt class="text-footnote text-muted-foreground">{label}</dt>
		<dd class="text-subhead font-semibold tabular-nums">{value}</dd>
	</div>
{/snippet}

{#snippet status(level: string, label: string)}
	<span
		class={[
			'budget-status-inline whitespace-nowrap',
			level ? 'budget-status-' + level : '!px-0 text-muted-foreground'
		]}>{tLabel(label)}</span
	>
{/snippet}

<section id="budget-drift-panel" aria-labelledby="budget-drift-title">
	<vigil.PanelHeader
		id="budget-drift-title"
		title={t('Monthly surplus')}
		desc={t('Spending against your targets. What is left over can go to your investment plan.')}
	>
		{#snippet trailing()}
			{#if drift.hasTargets}
				{@render status(drift.level, drift.levelLabel)}
			{:else}
				<HeadAction onclick={onadd}>{t('Add a target')}</HeadAction>
			{/if}
		{/snippet}
	</vigil.PanelHeader>
	{#if !drift.hasTargets}
		<p class="text-subhead text-muted-foreground">
			{t('Set spending targets for %@ to see your surplus.', vm.monthLabel)}
		</p>
	{:else}
		<dl class="surplus-figures">
			{@render figure(t('Actual / target'), `${drift.totalActual} / ${drift.totalTarget}`)}
			{@render figure(t('Drift'), withPercent(drift.driftAmount, drift.driftPercent))}
			{@render figure(t('Investment target'), drift.investmentTarget)}
			{@render figure(t('Overspend this month'), drift.lostCapital)}
			{#if vm.discipline}
				{@render figure(t('Discipline score'), vm.discipline.score)}
				{@render figure(t('Within plan'), vm.discipline.compliance)}
			{/if}
		</dl>
		{#if drift.categories.length > 0}
			<!-- Scrolls sideways in itself on a phone, by keyboard too. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="mt-4 overflow-x-auto"
				role="region"
				aria-labelledby="budget-drift-title"
				tabindex="0"
			>
				<table class="surplus-table w-full border-collapse text-subhead">
					<thead>
						<tr class="text-footnote text-muted-foreground">
							<th scope="col">{t('Category')}</th>
							<th scope="col">{t('Status')}</th>
							<th scope="col">{t('Actual')}</th>
							<th scope="col">{t('Target')}</th>
							<th scope="col">{t('Drift')}</th>
						</tr>
					</thead>
					<tbody>
						{#each drift.categories as row (row.id)}
							<tr class="border-t border-border">
								<th scope="row"
									>{row.title === 'Unbudgeted spending' ? t('Unbudgeted spending') : row.title}</th
								>
								<td>{@render status(row.inPlan ? row.level : '', row.levelLabel)}</td>
								<td>{row.actual}</td>
								<td>{row.target || DASH}</td>
								<td>{withPercent(row.drift, row.driftPercent)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
		{#if drift.hasSuggestions}
			<div class="mt-4 border-t border-border pt-4">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div>
						<h3 class="text-subhead font-semibold">{t('Reallocate next month’s targets')}</h3>
						<p class="text-footnote text-muted-foreground">
							{t(
								'Move spending targets into Investments. No money is transferred and no trade is placed.'
							)}
						</p>
					</div>
					{#if !vm.isPro}
						<span class="stock-pro-badge">Pro</span>
					{/if}
				</div>
				{#if vm.isPro}
					<form
						bind:this={cuts}
						method="POST"
						action="?/reallocation"
						class="mt-4 space-y-4"
						oninput={recalc}
						use:enhance={withSpinner()}
					>
						<input type="hidden" name="snapshot_id" value={drift.snapshotID} />
						<input type="hidden" name="revision" value={String(drift.revision)} />
						<input type="hidden" name="month" value={vm.monthQuery} />
						{#if vm.financialGoals.length > 0 || vm.portfolioLists.length > 0}
							<div class="grid gap-4 sm:grid-cols-2">
								<SelectField
									name="portfolio_list_id"
									label={t('Investment portfolio')}
									options={destinationPortfolioOptions(vm.portfolioLists)}
									bind:ref={destinationPortfolio}
								/>
								<SelectField
									name="financial_goal_id"
									label={t('Financial goal')}
									options={destinationGoalOptions(vm.financialGoals)}
									onchange={(e: Event) => {
										const p = (e.currentTarget as HTMLSelectElement).selectedOptions[0]?.dataset
											.portfolio;
										if (p && destinationPortfolio) destinationPortfolio.value = p;
									}}
								/>
								<p class="text-footnote text-muted-foreground sm:col-span-2">
									{t(
										'Selecting a goal also routes the contribution forecast to that goal’s portfolio.'
									)}
								</p>
							</div>
						{/if}
						{#each drift.categories as row (row.id)}
							{#if row.eligible}
								<label class="block border-t border-border pt-3">
									<span class="flex justify-between gap-3 text-subhead">
										<span class="font-semibold">{row.title}</span>
										<span class="tabular-nums">{t('%@ suggested', row.suggestedCutLabel)}</span>
									</span>
									<NativeInput
										name={'cut_' + row.id}
										type="range"
										value={formatFloat(row.suggestedCut, 2)}
										class="mt-3 w-full accent-[var(--foreground)]"
										data-reallocation={true}
										min="0"
										max={formatFloat(row.suggestedCut, 2)}
										step="1"
										aria-label={t('Reduce %@ next month', row.title)}
									/>
								</label>
							{/if}
						{/each}
						<div class="flex flex-wrap items-center justify-between gap-3">
							<p class="flex flex-wrap gap-x-4 text-subhead tabular-nums">
								<span
									><strong>{money(monthly, drift.currencyCode, locale())}</strong>
									{t('monthly')}</span
								>
								<span
									><strong>{money(monthly * 12, drift.currencyCode, locale())}</strong>
									{t('annual runway')}</span
								>
							</p>
							<SecondarySubmitButton>{t('Commit for next month')}</SecondarySubmitButton>
						</div>
					</form>
				{:else}
					<a class="btn-secondary mt-4 inline-flex" href="/settings/subscription"
						>{t('Unlock simulator')}</a
					>
				{/if}
			</div>
		{/if}
	{/if}
</section>

<style>
	.surplus-figures {
		display: grid;
		gap: var(--space-4);
		grid-template-columns: repeat(auto-fit, minmax(min(9.5rem, 100%), 1fr));
	}
	.surplus-table :is(th, td) {
		padding: var(--space-3) 0 var(--space-3) var(--space-4);
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		text-align: right;
		white-space: nowrap;
	}
	.surplus-table thead th {
		padding-top: 0;
		padding-bottom: var(--space-2);
	}
	.surplus-table :is(th, td):first-child {
		padding-left: 0;
		text-align: left;
	}
	.surplus-table tbody th {
		min-width: 8rem;
		font-weight: 600;
		white-space: normal;
	}
	.surplus-table :is(th, td):nth-child(2) {
		text-align: left;
	}
</style>
