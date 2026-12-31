<script lang="ts">
	// What the plan says about one goal, and the button that parks it.
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { planProblem } from '../goal-form.js';
	import { knowsMoney, monthLabel, planGoal } from '../plan-state.js';
	import { amount, debtText, goalNeed, goalPrice, verdict } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';
	import { createSender, type Answer } from '../sender.svelte.js';
	import type { GoalPlan } from '../types.js';

	interface Props {
		goal: GoalPlan;
		/** Null when it could not be loaded. */
		plan: MoneyPlan | null;
		/** The plan is from before, or not here: it could not be loaded again. */
		old: boolean;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is parked, or active again, and the page shows it. */
		onsaved: (answer: Answer) => void;
	}
	let { goal, plan, old, onanswer, onsaved }: Props = $props();

	const sender = createSender((answer) => onanswer(answer));
	const send = sender.submit({ settled: (answer) => onsaved(answer) });

	const active = $derived(goal.status === 'active');
	const row = $derived(active ? planGoal(plan, goal.id) : null);
	/** The plan can say when. Without the numbers it would call every goal late. */
	const knows = $derived(plan !== null && knowsMoney(plan));
	const said = $derived(row && (knows || row.complete || row.datePassed) ? verdict(row) : null);
	const debt = $derived(row && plan && debtText(row, plan));
	const need = $derived(
		row && plan && !row.complete && !row.datePassed && !debt ? goalNeed(row, plan) : ''
	);
	const price = $derived.by(() => {
		if (row && plan) return goalPrice(row, plan.currency);
		const owed = goal.kind === 'debt' ? (goal.debtBalance ?? goal.targetAmount) : null;
		const month = monthLabel(goal.targetDate.slice(0, 7), locale());
		return owed === null
			? t('%@ by %@', amount(goal.targetAmount, goal.baseCurrency), month)
			: t('%@ to clear by %@', amount(owed, goal.baseCurrency), month);
	});
	const why = $derived.by(() => {
		if (goal.status === 'paused') return t('Parked goals cost nothing until you make them active.');
		if (goal.status === 'completed')
			return t('This goal is completed, so the plan does not count it.');
		if (!active) return t('This goal is archived, so the plan does not count it.');
		if (!plan) return t('The plan could not be loaded.');
		const id = goal.id.toLowerCase();
		switch (plan.leftOut.find((one) => one.id.toLowerCase() === id)?.reason) {
			case 'no_exchange_rate':
				return t('Not counted, because there is no exchange rate.');
			case 'no_price':
				return t('Not counted, because no holding has a price.');
			case 'amount_too_large':
				return t('Not counted, because an amount is too large.');
			default:
				return '';
		}
	});
</script>

{#snippet park()}
	<form method="POST" action="?/status" use:enhance={send}>
		<input type="hidden" name="goalId" value={goal.id} />
		<input type="hidden" name="status" value={active ? 'paused' : 'active'} />
		<NorviqButton kind="secondary" submit class="min-h-11" aria-disabled={sender.busy}
			>{active ? t('Park') : t('Make active')}</NorviqButton
		>
	</form>
{/snippet}

<vigil.Section
	title={t('What the plan says')}
	action={active || goal.status === 'paused' ? park : undefined}
>
	<div class="says">
		{#if sender.problem}<p class="problem" role="alert">
				{tLabel(planProblem(sender.problem, !old))}
			</p>{/if}
		<div class="row">
			<div>
				<strong>{price}</strong>
				{#if need}<span>{need}{said || !row?.isEstimate ? '' : `, ${t('estimate')}`}</span>{/if}
			</div>
			{#if said}
				<div class="finish">
					{#if said.finish}<strong>{said.finish}</strong>{/if}
					<span class:warn={said.warn}
						>{said.text}{row?.isEstimate && !row.complete ? `, ${t('estimate')}` : ''}</span
					>
				</div>
			{/if}
		</div>
		{#if debt}
			<p>{t('Pay each month')} <strong>{debt.payment}</strong></p>
			{#if debt.about}<p>{debt.about}</p>{/if}
			{#if debt.minimum}<p>{debt.minimum}</p>{/if}
		{/if}
		{#if why}<p>{why}</p>{/if}
		{#if row && !said && goal.kind !== 'invest'}
			<p>
				{t('Norviq can tell when you get there once it knows what is really left each month.')}
				<a href="/goals">{t('Check your numbers')}</a>
			</p>
		{/if}
	</div>
</vigil.Section>

<style>
	.says {
		container-type: inline-size;
		display: grid;
		gap: var(--space-2);
		margin-top: var(--space-2);
		font-size: var(--text-subhead);
		font-variant-numeric: tabular-nums;
	}
	.row {
		display: grid;
		gap: var(--space-2) var(--space-6);
	}
	.row > div {
		display: grid;
		align-content: start;
		gap: 0.125rem;
	}
	strong {
		font-weight: 600;
	}
	.row strong {
		font-size: var(--text-body);
	}
	.row span {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.row .warn {
		color: var(--color-warning);
	}
	p {
		max-width: 65ch;
		margin: 0;
	}
	.problem {
		color: var(--color-loss);
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 600;
		text-decoration: underline;
	}
	@container (min-width: 28rem) {
		.row {
			grid-template-columns: 1fr auto;
		}
		.finish {
			text-align: end;
		}
	}
</style>
