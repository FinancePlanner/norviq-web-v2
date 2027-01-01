<script lang="ts">
	// What the figures leave out or guess. Nothing to say, nothing shown.
	import { t } from '#lib/i18n/context.svelte.js';
	import { monthNames } from '../plan-text.js';
	import type { MoneyPlan, MoneyPlanLeftOutGoal } from '../plan-types.js';

	let { plan }: { plan: MoneyPlan } = $props();

	const SHOWN = 3;

	interface Note {
		key: string;
		text: string;
		goals?: MoneyPlanLeftOutGoal[];
	}

	const leftOut = (reason: MoneyPlanLeftOutGoal['reason'], text: string): Note[] => {
		const goals = plan.leftOut.filter((goal) => goal.reason === reason);
		return goals.length > 0 ? [{ key: reason, text, goals }] : [];
	};

	const notes = $derived.by((): Note[] => {
		const real = plan.realNumber;
		// Entered figures do not come from the recorded months.
		const recorded = real.spendingSource !== 'entered';
		const used = real.monthsUsed;
		const list = [
			...leftOut('no_exchange_rate', t('Not counted, because there is no exchange rate:')),
			...leftOut('no_price', t('Not counted, because no holding has a price:')),
			...leftOut('amount_too_large', t('Not counted, because an amount is too large:'))
		];
		const add = (key: string, text: string) => list.push({ key, text });
		if (recorded && used.length > 0 && used.length < 12) {
			const base =
				used.length === 1
					? t('Based on 1 month, %@.', monthNames(used))
					: t('Based on %@ months, %@.', used.length, monthNames(used));
			add('fewMonths', `${base} ${t('Costs that come once a year are probably missing.')}`);
		}
		if (plan.missingCurrencies.length > 0)
			add(
				'currencies',
				t(
					'Amounts without an exchange rate are not counted: %@.',
					plan.missingCurrencies.join(', ')
				)
			);
		for (const goal of plan.goals)
			if (goal.unpricedSymbols.length > 0)
				add(
					`${goal.id} prices`,
					t(
						'%@: holdings without a price are not counted: %@.',
						goal.name,
						goal.unpricedSymbols.join(', ')
					)
				);
		if (recorded && real.monthsWithoutSpending.length > 0)
			add(
				'spending',
				t('Months without spending are not counted: %@.', monthNames(real.monthsWithoutSpending))
			);
		if (recorded && real.monthsWithoutRate.length > 0)
			add(
				'rate',
				t(
					'Months without an exchange rate are not counted: %@.',
					monthNames(real.monthsWithoutRate)
				)
			);
		if (recorded && real.monthsWithAmountTooLarge.length > 0)
			add(
				'tooLarge',
				t('Months with an amount that is too large: %@.', monthNames(real.monthsWithAmountTooLarge))
			);
		if (recorded && real.monthsWithGuessedCurrency.length > 0)
			add(
				'guessed',
				t(
					'Months without a budget, so their currency is a guess: %@.',
					monthNames(real.monthsWithGuessedCurrency)
				)
			);
		if (plan.approximate) add('converted', t('≈ marks amounts converted at ECB rates.'));
		return list;
	});
	const more = $derived(notes.slice(SHOWN));
</script>

{#snippet items(list: Note[])}
	<ul>
		{#each list as note (note.key)}
			<li>
				{note.text}
				{#each note.goals ?? [] as goal, i (goal.id)}{i > 0 ? ', ' : ''}<a href="/goals/{goal.id}"
						>{goal.name}</a
					>{/each}
			</li>
		{/each}
	</ul>
{/snippet}

{#if notes.length > 0}
	<div class="notes">
		{@render items(notes.slice(0, SHOWN))}
		{#if more.length > 0}
			<details>
				<summary>{more.length === 1 ? t('1 more note') : t('%@ more notes', more.length)}</summary>
				{@render items(more)}
			</details>
		{/if}
	</div>
{/if}

<style>
	.notes {
		max-width: 65ch;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.4;
	}
	ul {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	a {
		color: var(--foreground);
		text-decoration: underline;
	}
	summary {
		width: fit-content;
		padding-block: var(--space-2);
		color: var(--color-tint);
		font-weight: 600;
		cursor: pointer;
	}
</style>
