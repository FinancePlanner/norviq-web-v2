<script lang="ts">
	// Another amount a month and another return for an invested goal. It saves nothing, so the page
	// does not load again.
	import { untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton, withSpinner } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { percentage } from '../goal-form.js';
	import { amount, lateness } from '../plan-text.js';
	import type { PlanningGoalProgress, PlanningGoalWhatIfResponse } from '../types.js';
	import FormRow from './FormRow.svelte';

	interface Props {
		/** What the goal has now. A scenario belongs to the figures it was worked out from. */
		progress: PlanningGoalProgress;
		/** As a fraction. */
		annualReturn: number;
	}
	let { progress, annualReturn }: Props = $props();

	const id = $props.id();
	const own = $derived(percentage(annualReturn));
	let monthly = $state<number | null>(
		untrack(() => Math.round(progress.plannedMonthlyContribution * 100) / 100)
	);
	let yearly = $state<number | null>(untrack(() => own));
	let busy = $state(false);
	let problem = $state('');
	let result = $state.raw<{ of: PlanningGoalProgress; what: PlanningGoalWhatIfResponse } | null>(
		null
	);
	const shown = $derived(result?.of === progress ? result.what : null);

	const spinning = withSpinner(() => async ({ result: answer }) => {
		busy = false;
		if (answer.type === 'success' && answer.data?.whatIf)
			result = { of: progress, what: answer.data.whatIf as PlanningGoalWhatIfResponse };
		else
			problem = String(
				(answer.type === 'failure' && answer.data?.problem) || 'Could not calculate the scenario.'
			);
	});
	const send: SubmitFunction = (input) => {
		if (busy) return input.cancel();
		busy = true;
		problem = '';
		result = null;
		return spinning(input);
	};

	function pace({ driftState, driftMonths }: PlanningGoalProgress): string {
		if (driftState === 'complete') return t('Complete');
		if (driftMonths != null) return lateness(driftMonths);
		if (driftState === 'ahead') return t('Ahead');
		if (driftState === 'behind') return t('Behind');
		return driftState === 'on_track' ? t('On track') : t('Building baseline');
	}
	const by = (of: PlanningGoalProgress) => amount(of.projectedValueAtTarget, of.currency);
</script>

<vigil.Section title={t('What-if simulator')}>
	<p>{t('See how a different contribution or return changes the plan.')}</p>
	<form method="POST" action="?/whatIf" novalidate use:enhance={send}>
		<FormRow id="{id}-monthly" label={t('Monthly contribution')} unit={progress.currency}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					type="number"
					name="monthlyContribution"
					min="0"
					step="0.01"
					inputmode="decimal"
					bind:value={monthly}
				/>
			{/snippet}
		</FormRow>
		<FormRow
			id="{id}-return"
			label={t('Expected annual return')}
			unit="%"
			hint={t('At most one point above or below the %@% of this goal.', own)}
		>
			{#snippet control(attributes)}
				<input
					{...attributes}
					type="number"
					name="expectedAnnualReturn"
					step="0.1"
					inputmode="decimal"
					bind:value={yearly}
				/>
			{/snippet}
		</FormRow>
		{#if problem}<p class="problem" role="alert">{tLabel(problem)}</p>{/if}
		<NorviqButton kind="secondary" submit class="min-h-12" aria-disabled={busy}
			>{t('Run scenario')}</NorviqButton
		>
	</form>
	<div class="result" aria-live="polite">
		{#if shown}
			<strong>{t('%@ projected at target, %@', by(shown.scenario), pace(shown.scenario))}</strong>
			<p>{t('Baseline: %@', by(shown.baseline))}</p>
		{/if}
	</div>
</vigil.Section>

<style>
	p {
		max-width: 65ch;
		margin: var(--space-1) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	form {
		display: grid;
		gap: var(--space-4);
		max-width: 36rem;
		margin-top: var(--space-4);
		font-size: var(--text-subhead);
	}
	form > :global(*) {
		min-width: 0;
	}
	.problem {
		margin: 0;
		color: var(--color-loss);
	}
	.result {
		font-size: var(--text-subhead);
		font-variant-numeric: tabular-nums;
	}
	.result strong {
		display: block;
		margin-top: var(--space-4);
		font-weight: 600;
	}
</style>
