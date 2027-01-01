<script lang="ts">
	// Money that was put into a goal, with the last entries: after a lost answer they tell whether
	// it is logged. It works on a page that has the action log.
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT, goalProblem } from '../goal-form.js';
	import { monthLabel } from '../plan-state.js';
	import { exactAmount, monthNames } from '../plan-text.js';
	import type { GoalKind } from '../plan-types.js';
	import { createSender, type Answer } from '../sender.svelte.js';
	import type { GoalContribution } from '../types.js';
	import FormRow from './FormRow.svelte';

	interface Props {
		kind: GoalKind;
		currency: string;
		/** The day of the server, as 'YYYY-MM-DD'. */
		today: string;
		/** Last month as 'YYYY-MM', while closing it still logs something to this goal. Else null. */
		lastMonth: string | null;
		/** Null when it could not be loaded. */
		logged: GoalContribution[] | null;
		/** The list is from before: it could not be loaded again. */
		old: boolean;
		/** Whether the goal itself loaded the last time. */
		loaded: boolean;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is logged, and the page shows it. */
		onsaved: (answer: Answer) => void;
		/** The goal has another currency than was shown here. */
		onchanged: () => void;
	}
	let {
		kind,
		currency,
		today,
		lastMonth,
		logged,
		old,
		loaded,
		onanswer,
		onsaved,
		onchanged
	}: Props = $props();

	const SHOWN = 5;

	/** By when it was logged, not by its day: the last one is what a lost answer is about. */
	const latest = $derived(
		logged?.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, SHOWN)
	);

	const id = $props.id();
	let amount = $state<number | null>(null);
	let day = $state(untrack(() => today));
	let note = $state('');
	let form: HTMLFormElement | undefined;

	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.logUnknown);
	/** The amount was checked before it was sent, so that refusal is about the day. */
	const ABOUT: Record<string, string> = {
		[GOAL_TEXT.logAmount]: 'amount',
		[GOAL_TEXT.date]: 'day',
		[GOAL_TEXT.logDay]: 'day'
	};
	const wrong = $derived(ABOUT[sender.problem] ?? '');
	const problemOf = (field: string) => (wrong === field ? tLabel(sender.problem) : '');
	const hint = $derived(
		kind === 'debt'
			? t('Only what you pay above the smallest payment.')
			: kind === 'invest'
				? t(
						'The goal is worth its share of the portfolio. What you log sets the pace of the projection.'
					)
				: ''
	);

	const send = sender.submit({
		answered: () => {
			amount = null;
			note = '';
		},
		settled: (answer) => onsaved(answer),
		refused: () => {
			if (sender.problem === GOAL_TEXT.changed) onchanged();
			void tick().then(() => form?.querySelector<HTMLElement>('[aria-invalid]')?.focus());
		}
	});
	function changed({ target }: Event) {
		if (target instanceof HTMLElement && target.hasAttribute('aria-invalid')) sender.clear();
	}
	const dayLabel = (date: string) =>
		`${Number(date.slice(8, 10))} ${monthLabel(date.slice(0, 7), locale())}`;
</script>

<vigil.Section title={t('Log money')}>
	<form
		bind:this={form}
		method="POST"
		action="?/log"
		novalidate
		use:enhance={send}
		oninput={changed}
	>
		<input type="hidden" name="currency" value={currency} />
		<FormRow
			id="{id}-amount"
			label={t('Amount')}
			unit={currency}
			{hint}
			more={lastMonth ? `${id}-close` : ''}
			problem={problemOf('amount')}
		>
			{#snippet control(attributes)}
				<input
					{...attributes}
					type="number"
					name="amount"
					min="0"
					step="0.01"
					inputmode="decimal"
					bind:value={amount}
				/>
			{/snippet}
		</FormRow>
		{#if lastMonth}
			{@const month = monthNames([lastMonth])}
			<p class="small">
				<span id="{id}-close"
					>{t(
						'%@ is still open. Close it on your goals page first, so nothing counts twice.',
						month
					)}</span
				>
				<a href="/goals">{t('Close %@', month)}</a>
			</p>
		{/if}
		<FormRow id="{id}-day" label={t('Date')} problem={problemOf('day')}>
			{#snippet control(attributes)}
				<input {...attributes} type="date" name="occurredAt" bind:value={day} />
			{/snippet}
		</FormRow>
		<FormRow id="{id}-note" label={t('Note (optional)')}>
			{#snippet control(attributes)}
				<input {...attributes} name="note" autocomplete="off" bind:value={note} />
			{/snippet}
		</FormRow>
		{#if sender.problem && !wrong}
			<p class="problem" role="alert">{tLabel(goalProblem(sender.problem, loaded))}</p>
		{/if}
		<NorviqButton kind="secondary" submit class="min-h-12" aria-disabled={sender.busy}
			>{t('Log money')}</NorviqButton
		>
	</form>

	<div class="logged">
		<h3 id="{id}-list">{t('Last logged')}</h3>
		{#if !latest}
			<p>{t('The list could not be loaded.')}</p>
		{:else if latest.length === 0}
			<p>{t('Nothing logged yet.')}</p>
		{:else}
			<ul aria-labelledby="{id}-list">
				{#each latest as entry (entry.id)}
					<li>
						<span>{dayLabel(entry.occurredAt)}{entry.note ? `, ${entry.note}` : ''}</span>
						<strong>{exactAmount(entry.amount, currency)}</strong>
					</li>
				{/each}
			</ul>
		{/if}
		{#if logged && old}
			<p>{t('This list is from before. It may lack your last change.')}</p>
		{/if}
	</div>
</vigil.Section>

<style>
	form,
	.logged {
		max-width: 36rem;
		font-size: var(--text-subhead);
	}
	form {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-4);
	}
	form > :global(*) {
		min-width: 0;
	}
	.logged {
		margin-top: var(--space-6);
	}
	h3,
	p {
		margin: 0;
	}
	h3 {
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.logged p {
		margin-top: var(--space-2);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.small {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.small a {
		color: var(--color-tint);
		font-weight: 600;
	}
	form .problem {
		color: var(--color-loss);
	}
	ul {
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
		font-variant-numeric: tabular-nums;
	}
	li span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	li strong {
		font-weight: 600;
		white-space: nowrap;
	}
</style>
