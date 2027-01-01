<script lang="ts">
	// Set-up: what a goal costs each month, from the plan that has it.
	import { t } from '#lib/i18n/context.svelte.js';
	import { planGoal } from '../../plan-state.js';
	import { debtText, monthlyNeed, whyLeftOut } from '../../plan-text.js';
	import type { MoneyPlan } from '../../plan-types.js';

	let { id, parked, plan }: { id: string; parked: boolean; plan: MoneyPlan } = $props();

	const row = $derived(planGoal(plan, id));
	const debt = $derived(row && debtText(row, plan));
	const why = $derived(whyLeftOut(plan, id));
</script>

{#if parked}
	<p>{t('Parked goals cost nothing until you make them active.')}</p>
{:else if row?.complete}
	<p>{t('You already have enough for this goal.')}</p>
{:else if row}
	<div>
		<p class="muted">{debt ? t('Pay each month') : t('This goal needs')}</p>
		<p class="figure">
			<strong>{debt ? debt.payment : monthlyNeed(row, plan)}</strong>
			{#if debt}
				{row.monthsLeft === 1 ? t('for 1 month') : t('for %@ months', row.monthsLeft)}
			{:else}
				{row.monthsLeft === 1
					? t('a month for 1 month')
					: t('a month for %@ months', row.monthsLeft)}{row.isEstimate ? `, ${t('estimate')}` : ''}
			{/if}
		</p>
		{#if debt?.about}<p>{debt.about}</p>{/if}
		{#if debt?.minimum}<p class="muted small">{debt.minimum}</p>{/if}
	</div>
{:else if why}
	<p>{why}</p>
{/if}

<style>
	div {
		display: grid;
		gap: var(--space-1);
	}
	p {
		margin: 0;
		font-size: var(--text-subhead);
	}
	.muted {
		color: var(--muted-foreground);
	}
	.small {
		margin-top: var(--space-1);
		font-size: var(--text-footnote);
	}
	.figure {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
		font-size: var(--text-body);
		font-variant-numeric: tabular-nums;
	}
	.figure strong {
		font-size: var(--text-display);
		font-weight: 600;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
</style>
