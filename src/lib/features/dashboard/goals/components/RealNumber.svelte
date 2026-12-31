<script lang="ts">
	// How the real number came about: the counted months, less what was spent.
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { formatLongDate } from '#lib/features/public/brief/edition/format.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { submitPlan } from '../plan-form.js';
	import { countedMonths } from '../plan-state.js';
	import { amount } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';

	let { plan }: { plan: MoneyPlan } = $props();

	const real = $derived(plan.realNumber);
	const months = $derived(countedMonths(plan));
	const cash = (value: number) => amount(value, plan.currency);

	const rows = $derived([
		{ label: t('Money in, after tax'), value: (real.monthlyIncome ?? 0) * months },
		{ label: t('What you spent'), value: (real.monthlySpending ?? 0) * months },
		...((real.yearlyCostsNotInSpending ?? 0) > 0
			? [
					{
						label: t('Yearly costs not in your spending'),
						value: (real.yearlyCostsNotInSpending ?? 0) * months
					}
				]
			: []),
		{ label: t('Left over'), value: (real.amount ?? 0) * months },
		{ label: t('A month, on average'), value: real.amount ?? 0 }
	]);

	const guess = $derived.by(() => {
		if (real.guess === null || real.guessDifference === null) return '';
		const off = Math.round(real.guessDifference);
		if (off === 0) return t('You guessed right.');
		return off < 0
			? t('You guessed %@. The real number is %@ lower.', cash(real.guess), cash(-off))
			: t('You guessed %@. The real number is %@ higher.', cash(real.guess), cash(off));
	});

	const question = $derived.by(() => {
		if (real.monthlyIncome === null) return '';
		if (real.incomeSource === 'budget')
			return t('Your income comes from the salary in your budget. Is it right?');
		if (!real.askIncomeAgain || !real.incomeConfirmedAt) return '';
		const day = formatLongDate(real.incomeConfirmedAt.slice(0, 10), locale());
		return t('You confirmed your income on %@. Still right?', day);
	});
</script>

<div>
	<h3>{months === 1 ? t('1 month') : t('Last %@ months', months)}</h3>
	<dl>
		{#each rows as row (row.label)}
			<div>
				<dt>{row.label}</dt>
				<dd>{cash(row.value)}</dd>
			</div>
		{/each}
	</dl>
	{#if guess}<p>{guess}</p>{/if}
	{#if (real.futureYou ?? 0) > 0}
		<p>
			{t(
				'You also put %@ a month aside for the future. It counts as money for goals.',
				cash(real.futureYou ?? 0)
			)}
		</p>
	{/if}
	{#if plan.extraPerMonth > 0 && plan.available !== null}
		<p>
			{t(
				'You add %@ a month on top. That makes %@ a month for your goals.',
				cash(plan.extraPerMonth),
				amount(plan.available, plan.currency, plan.approximate)
			)}
		</p>
	{/if}
	{#if question}
		<form method="POST" action="?/confirmIncome" use:enhance={submitPlan}>
			<p>
				<strong>{t('%@ a month', cash(real.monthlyIncome ?? 0))}</strong>
				{question}
			</p>
			<input type="hidden" name="currency" value={plan.currency} />
			<input type="hidden" name="monthlyIncome" value={real.monthlyIncome} />
			<div class="choices">
				<NorviqButton kind="secondary" submit>{t("Yes, it's right")}</NorviqButton>
				<a href="/goals/setup?step=2">{t('Change')}</a>
			</div>
		</form>
	{/if}
</div>

<style>
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	dl {
		margin: 0 0 var(--space-3);
		font-size: var(--text-subhead);
		font-variant-numeric: tabular-nums;
	}
	dl > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
	}
	dd {
		margin: 0;
		font-weight: 600;
		white-space: nowrap;
	}
	p {
		margin: 0 0 var(--space-2);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.4;
	}
	form {
		margin-top: var(--space-4);
	}
	form p {
		color: var(--foreground);
		font-size: var(--text-subhead);
	}
	form strong {
		display: block;
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}
	a {
		color: var(--color-tint);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	a:hover {
		text-decoration: underline;
	}
</style>
