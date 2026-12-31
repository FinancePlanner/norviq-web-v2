<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT } from '../goal-form.js';
	import { problemText } from '../plan-text.js';
	import type { MoneyPlanParkedGoal } from '../plan-types.js';
	import { createSender } from '../sender.svelte.js';

	interface Props {
		goals: MoneyPlanParkedGoal[];
		/** The goals are from before: they could not be loaded again. */
		old?: boolean;
		/** An answer that may be shown here. */
		onanswer?: (answer: object) => void;
		/** Sends the forms, and shows what comes back, instead of this list. */
		submit?: SubmitFunction;
	}
	let { goals, old = false, onanswer, submit }: Props = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer?.(answer), GOAL_TEXT.statusUnsure);
	let asked = $state('');
	const activate =
		(goal: string): SubmitFunction =>
		(input) => {
			if (!sender.busy) asked = goal;
			// It is in the list of the other goals now.
			const settled = () =>
				document.querySelector<HTMLElement>(`a[href="/goals/${CSS.escape(goal)}"]`)?.focus();
			return sender.submit({ settled })(input);
		};
</script>

<div class="parked">
	<h3 {id}>{t('Parked')}</h3>
	<p>{t('Parked goals cost nothing until you make them active.')}</p>
	<ul aria-labelledby={id}>
		{#each goals as goal (goal.id)}
			<li>
				<a href="/goals/{goal.id}">{goal.name}</a>
				<form method="POST" action="?/status" use:enhance={submit ?? activate(goal.id)}>
					<input type="hidden" name="goalId" value={goal.id} />
					<input type="hidden" name="status" value="active" />
					<NorviqButton
						kind="secondary"
						submit
						class="min-h-11"
						aria-disabled={sender.busy}
						aria-label="{t('Make active')}: {goal.name}">{t('Make active')}</NorviqButton
					>
				</form>
				{#if sender.problem && asked === goal.id}
					<p class="problem" role="alert">{problemText(sender.problem, !old)}</p>
				{/if}
			</li>
		{/each}
	</ul>
</div>

<style>
	.parked {
		padding-top: var(--space-4);
	}
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	p {
		margin: 0.125rem 0 var(--space-2);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		column-gap: var(--space-8);
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-content: flex-start;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-1);
		border-bottom: 1px solid var(--hairline);
	}
	a {
		display: inline-flex;
		flex: 1;
		align-items: center;
		min-width: 0;
		min-height: 2.75rem;
		overflow-wrap: anywhere;
		font-size: var(--text-subhead);
	}
	a:hover {
		text-decoration: underline;
	}
	.problem {
		flex-basis: 100%;
		color: var(--color-loss);
	}
	form {
		flex-shrink: 0;
	}
</style>
