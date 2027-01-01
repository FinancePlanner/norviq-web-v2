<script lang="ts">
	// The form that closes the open month. What was typed belongs to that month.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { Checkbox, NorviqButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { costsFrom, leftToLog, planMonth, shownFigures, typedAmount } from '../plan-state.js';
	import { amount, exactAmount, monthNames, yearMonth } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';

	interface Props {
		plan: MoneyPlan;
		/** The day from which the month can be closed, null when it can be now. */
		opens: string | null;
		busy: boolean;
		submit: SubmitFunction;
	}
	let { plan, opens, busy, submit }: Props = $props();

	const id = $props.id();
	/** Null while the field shows what the plan says. */
	let typed = $state<string | null>(null);

	const left = $derived(leftToLog(plan));
	const text = $derived(typed ?? (left === null ? '' : String(left)));
	const value = $derived(typedAmount(text));

	const logged = $derived(plan.goals.reduce((sum, goal) => sum + goal.loggedThisMonth, 0));
	const loggedText = $derived(
		exactAmount(
			logged,
			plan.currency,
			plan.goals.some((goal) => goal.loggedThisMonth > 0 && goal.currency !== plan.currency)
		)
	);

	const off = $derived.by(() => {
		if (opens !== null) return t('Opens on %@', opens);
		if (value !== null) return '';
		return text === ''
			? t('Enter the amount you put aside.')
			: t('Enter 0 or more, with at most two decimals.');
	});

	const boxes = $derived.by(() => {
		const { available, month } = shownFigures(plan);
		const taken = plan.goals.reduce((sum, goal) => sum + (goal.thisMonth ?? 0), 0);
		// The month before today's can still be open: then today's costs come next.
		const from = [plan.openMonth, planMonth(plan)].toSorted()[0];
		const cost = costsFrom(plan.yearlyCosts, from).at(0);
		return [
			{
				name: 'transfersDone',
				label: t('The transfers to your goals went out'),
				note:
					available !== null && available > 0 && Math.round(taken) === available
						? t('%@ a month', amount(available, plan.currency, plan.approximate))
						: ''
			},
			...(month
				? [
						{
							name: 'spendingNormal',
							label: t('Spending was close to a normal month'),
							note: t(
								'Normal is %@',
								amount(month.fundamentals + month.fun + month.other, plan.currency)
							)
						}
					]
				: []),
			{
				name: 'yearlyCostsKnown',
				label: t('You know which yearly costs come next'),
				note: cost
					? t(
							'%@ in %@, %@',
							cost.name,
							yearMonth(cost.month),
							exactAmount(cost.amount, cost.currency)
						)
					: t("Costs that don't come every month, such as insurance.")
			}
		];
	});
</script>

<form method="POST" action="?/closeMonth" novalidate use:enhance={submit}>
	<h3>{t('Close %@', monthNames([plan.openMonth]))}</h3>
	<input type="hidden" name="month" value={plan.openMonth} />
	<input type="hidden" name="currency" value={plan.currency} />
	{#each boxes as box (box.name)}
		<label class="check">
			<Checkbox
				class="size-6 bg-[var(--color-card-bg)] checked:border-foreground checked:bg-foreground checked:bg-none"
				name={box.name}
				aria-labelledby="{id}-{box.name}"
				aria-describedby={box.note ? `${id}-${box.name}-note` : undefined}
			/>
			<span>
				<span class="label" id="{id}-{box.name}">{box.label}</span>
				{#if box.note}<span class="note" id="{id}-{box.name}-note">{box.note}</span>{/if}
			</span>
		</label>
	{/each}
	<div class="amount">
		<label class="field-label" for="{id}-amount"
			>{t('Put aside for your goals, in %@', plan.currency)}</label
		>
		<input
			id="{id}-amount"
			class="form-input"
			type="number"
			name="amount"
			min="0"
			step="0.01"
			inputmode="decimal"
			value={text}
			aria-describedby={logged > 0 ? `${id}-logged` : undefined}
			oninput={(event) => (typed = event.currentTarget.value)}
		/>
		{#if logged > 0}
			<p class="note" id="{id}-logged">
				{t('%@ is logged already. This comes on top.', loggedText)}
			</p>
		{/if}
	</div>
	<div class="send">
		<NorviqButton
			kind="secondary"
			submit
			class="min-h-11"
			disabled={off !== ''}
			aria-disabled={busy}
			aria-describedby={off ? `${id}-off` : undefined}
			>{value ? t('Log %@', exactAmount(value, plan.currency)) : t('Close the month')}</NorviqButton
		>
		{#if off}<p id="{id}-off">{off}</p>{/if}
	</div>
</form>

<style>
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.check {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		min-height: 2.75rem;
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
		cursor: pointer;
	}
	.label {
		display: block;
		font-weight: 500;
	}
	.note {
		display: block;
		margin: 0.125rem 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		overflow-wrap: anywhere;
	}
	.amount {
		display: grid;
		gap: var(--space-1);
		padding-top: var(--space-4);
	}
	.amount input {
		max-width: 12rem;
		min-height: 2.75rem;
		font-variant-numeric: tabular-nums;
	}
	.send {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-top: var(--space-4);
	}
	.send p {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
</style>
