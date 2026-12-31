<script lang="ts">
	// Set-up: what a normal month looks like, and the costs that a normal month does not show.
	import { PrimaryButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { costsNotFound, countedMonths, planMonth, shownFigures } from '../../plan-state.js';
	import { amount } from '../../plan-text.js';
	import type { MoneyPlan } from '../../plan-types.js';
	import TypicalMonth from '../TypicalMonth.svelte';
	import YearlyCosts from '../YearlyCosts.svelte';

	interface Props {
		plan: MoneyPlan;
		/** The plan is from before: it could not be loaded again. */
		old: boolean;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
	}
	let { plan, old, onanswer }: Props = $props();

	const month = $derived(shownFigures(plan).month);
	/** Fewer months cannot tell what a year keeps. */
	const lessInAYear = $derived(
		month !== null && month.gap > 0 && month.real > 0 && countedMonths(plan) === 12
	);
</script>

{#if month}
	{#if lessInAYear}
		<p>
			{t(
				'A normal month seems to leave %@, but over a year you keep %@. Yearly costs usually explain it.',
				amount(month.planned, plan.currency),
				amount(month.real, plan.currency, plan.approximate)
			)}
		</p>
	{/if}
	<TypicalMonth
		{month}
		currency={plan.currency}
		approximate={plan.approximate}
		explains={!lessInAYear}
	/>
{/if}
<YearlyCosts
	costs={plan.yearlyCosts}
	currency={plan.currency}
	month={planMonth(plan)}
	notFound={costsNotFound(plan)}
	{old}
	{onanswer}
/>
<PrimaryButton href="/goals" class="min-h-12">{t('See my plan')}</PrimaryButton>

<style>
	p {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
	}
</style>
