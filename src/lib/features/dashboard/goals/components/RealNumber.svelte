<script lang="ts">
	// How the real number came about: what came in, less what was spent.
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { formatLongDate } from '#lib/features/public/brief/edition/format.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT } from '../goal-form.js';
	import { countedMonths, isEntered, shownFigures } from '../plan-state.js';
	import { amount, problemText } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';
	import { createSender } from '../sender.svelte.js';

	interface Props {
		plan: MoneyPlan;
		/** The plan is from before: it could not be loaded again. */
		old: boolean;
		/** An answer that may be shown here. */
		onanswer: (answer: object) => void;
	}
	let { plan, old, onanswer }: Props = $props();

	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.changeUnsure);
	let title: HTMLElement | undefined = $state();
	// The question goes away.
	const submit = sender.submit({ settled: () => title?.focus() });

	const real = $derived(plan.realNumber);
	const shown = $derived(shownFigures(plan));
	const months = $derived(countedMonths(plan));
	const cash = (value: number | null) => amount(value ?? 0, plan.currency);

	const heading = $derived.by(() => {
		if (isEntered(plan)) return t('A month, as you entered it');
		if (months === 12) return t('Last 12 months');
		return months === 1 ? t('Over 1 month') : t('Over %@ months', months);
	});

	const rows = $derived([
		{ label: t('Money in, after tax'), value: shown.income },
		{ label: isEntered(plan) ? t('What you spend') : t('What you spent'), value: shown.spent },
		...(shown.yearly > 0
			? [{ label: t('Yearly costs not in your spending'), value: shown.yearly }]
			: []),
		{ label: t('Left over'), value: shown.left, converted: months === 1 && plan.approximate },
		...(months > 1
			? [{ label: t('A month, on average'), value: shown.real, converted: plan.approximate }]
			: [])
	]);

	const guess = $derived.by(() => {
		if (shown.guess === null || shown.guessOff === null) return '';
		if (shown.guessOff === 0) return t('You guessed right.');
		return shown.guessOff < 0
			? t('You guessed %@. The real number is %@ lower.', cash(shown.guess), cash(-shown.guessOff))
			: t('You guessed %@. The real number is %@ higher.', cash(shown.guess), cash(shown.guessOff));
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
	<h3 bind:this={title} tabindex="-1">{heading}</h3>
	<dl>
		{#each rows as row (row.label)}
			<div>
				<dt>{row.label}</dt>
				<dd>{amount(row.value ?? 0, plan.currency, row.converted)}</dd>
			</div>
		{/each}
	</dl>
	{#if guess}<p>{guess}</p>{/if}
	{#if (real.futureYou ?? 0) > 0 && !isEntered(plan)}
		<p>
			{t(
				'You also put %@ a month aside for the future. It counts as money for goals.',
				cash(real.futureYou)
			)}
		</p>
	{/if}
	{#if shown.extra > 0}
		<p>
			{t(
				'You add %@ a month on top. That makes %@ a month for your goals.',
				cash(shown.extra),
				amount(shown.available ?? 0, plan.currency, plan.approximate)
			)}
		</p>
	{/if}
	{#if question}
		<form method="POST" action="?/confirmIncome" use:enhance={submit}>
			<p>
				<strong>{t('%@ a month', cash(real.monthlyIncome))}</strong>
				{question}
			</p>
			<input type="hidden" name="currency" value={plan.currency} />
			<input type="hidden" name="monthlyIncome" value={real.monthlyIncome} />
			{#if sender.problem}
				<p class="problem" role="alert">{problemText(sender.problem, !old)}</p>
			{/if}
			<div class="choices">
				<NorviqButton kind="secondary" submit aria-disabled={sender.busy}
					>{t("Yes, it's right")}</NorviqButton
				>
				<a href="/goals/setup?step=2&from=goals">{t('Change')}</a>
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
	form .problem {
		color: var(--color-loss);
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
