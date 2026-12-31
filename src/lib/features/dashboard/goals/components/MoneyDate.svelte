<script lang="ts" module>
	import type { DebtToCheck } from '../plan-types.js';

	/** A month that was closed here, as it was then: the plan goes on. */
	export interface Closed {
		month: string;
		/** A goal has no name when it is gone. */
		logged: { goalId: string; name: string | null; amount: number; currency: string }[];
		unallocated: number;
		currency: string;
		debts: DebtToCheck[];
	}
</script>

<script lang="ts">
	// Once a month: what went to the goals, and after that what is still owed.
	import { tick } from 'svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { monthsBetween, monthStarted, planMonth } from '../plan-state.js';
	import { dayAndMonth, exactAmount, monthNames } from '../plan-text.js';
	import type { MoneyPlan, MoneyPlanClosedMonth } from '../plan-types.js';
	import { createSender, type Answer } from '../sender.svelte.js';
	import CloseMonth from './CloseMonth.svelte';
	import DebtCheck from './DebtCheck.svelte';

	interface Props {
		plan: MoneyPlan;
		/** Outlives this section, which goes away when a plan does not load. */
		closed: Closed | null;
		/** An answer that is shown here. */
		onanswer: (answer: unknown) => void;
	}
	let { plan, closed = $bindable(), onanswer }: Props = $props();

	const sender = createSender((answer) => onanswer(answer));
	let result: HTMLElement | undefined = $state();
	let alert: HTMLElement | undefined = $state();

	const started = $derived(monthStarted(plan));
	const opens = $derived(dayAndMonth(`${plan.openMonth}-01`));
	/** Not for the month that was just closed, while the next plan is on its way. */
	const next = $derived(
		plan.goals.some((goal) => !goal.complete) && (!closed || plan.openMonth > closed.month)
	);
	const intro = $derived.by(() => {
		const about = t('Once a month, about five minutes.');
		if (!next) return about;
		if (closed && !started) return `${about} ${t('Next one: %@.', opens)}`;
		if (monthsBetween(plan.openMonth, planMonth(plan)) !== 1) return about;
		const month = monthNames([plan.openMonth]);
		return `${about} ${t('%@ is open until %@.', month, dayAndMonth(plan.openUntil))}`;
	});

	function keep(answer: Answer) {
		const month = answer.closed as MoneyPlanClosedMonth;
		const goals = [...month.plan.goals, ...month.plan.parked, ...plan.goals];
		closed = {
			month: month.month,
			logged: month.logged.map((part) => ({
				...part,
				name: goals.find((goal) => goal.id === part.goalId)?.name ?? null
			})),
			unallocated: month.unallocated,
			currency: month.plan.currency,
			debts: answer.debts as DebtToCheck[]
		};
	}

	const submit = sender.submit({
		answered: keep,
		settled: () => void tick().then(() => result?.focus()),
		// With another month the button is a new one, and the focus is nowhere.
		refused: () =>
			void tick().then(() => {
				if (document.activeElement === document.body) alert?.focus();
			})
	});
</script>

{#if next || closed || sender.problem}
	<vigil.Section title={t('Money date')}>
		<p class="intro">{intro}</p>
		<div class="parts">
			{#if closed}
				<div class="closed">
					<h3 bind:this={result} tabindex="-1">{t('%@ is closed', monthNames([closed.month]))}</h3>
					{#if closed.logged.length > 0}
						<ul class="logged">
							{#each closed.logged as part (part.goalId)}
								<li>
									<span>{part.name ?? t('A goal no longer in your plan')}</span>
									<strong>{exactAmount(part.amount, part.currency)}</strong>
								</li>
							{/each}
						</ul>
					{:else if closed.unallocated === 0}
						<p>{t('No money was logged.')}</p>
					{/if}
					{#if closed.unallocated > 0}
						<p>
							{t(
								'%@ is left over. No goal needed it.',
								exactAmount(closed.unallocated, closed.currency)
							)}
						</p>
					{/if}
					{#if closed.debts.length > 0}
						<ul class="debts">
							{#each closed.debts as debt (`${closed.month} ${debt.id}`)}
								<DebtCheck {debt} {onanswer} />
							{/each}
						</ul>
					{/if}
				</div>
			{/if}
			{#if next && (started || !closed)}
				{#key `${plan.openMonth} ${plan.currency}`}
					<CloseMonth {plan} opens={started ? null : opens} busy={sender.busy} {submit} />
				{/key}
			{/if}
			{#if sender.problem}
				<p class="problem" role="alert" tabindex="-1" bind:this={alert}>
					{tLabel(sender.problem)}
				</p>
			{/if}
		</div>
	</vigil.Section>
{/if}

<style>
	.intro {
		margin: var(--space-1) 0 var(--space-4);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.parts {
		display: grid;
		gap: var(--space-6);
		max-width: 36rem;
		font-size: var(--text-subhead);
	}
	.parts > :global(*) {
		min-width: 0;
	}
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	h3:focus,
	.problem:focus {
		outline: none;
	}
	ul {
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	.logged li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
	}
	.logged span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.logged strong {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.closed p {
		margin: var(--space-3) 0 0;
	}
	.problem {
		margin: 0;
		color: var(--color-loss);
	}
</style>
