<script lang="ts">
	// Set-up: whether the money of an old goal is invested, as it was counted until now, or savings.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT, goalProblem, problemField } from '../../goal-form.js';
	import { isDateRefusal } from '../../plan-state.js';
	import { createSender } from '../../sender.svelte.js';
	import type { GoalPlan } from '../../types.js';
	import FormRow from '../FormRow.svelte';

	interface Props {
		goal: GoalPlan;
		/** The goal is from before: it could not be loaded again. */
		old: boolean;
		/** The day of the server, as 'YYYY-MM-DD'. */
		today: string;
		/** For the button that changes nothing. */
		nextLabel: string;
		onnext: () => void;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is savings now, and the page shows it. */
		onsaved: () => void;
	}
	let { goal, old, today, nextLabel, onnext, onanswer, onsaved }: Props = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.unsure);
	let form: HTMLFormElement;
	let place = $state<'invest' | 'savings'>('invest');
	let saved = $state<number | null>(null);
	let date = $state(untrack(() => goal.targetDate.slice(0, 10)));
	let unread = $state(false);
	/** The server found it, after the page was loaded. */
	let passedSince = $state(false);
	const passed = $derived(goal.targetDate.slice(0, 10) <= today);

	const wrong = $derived(problemField(sender.problem));
	const about = (field: string) => (wrong === field ? tLabel(sender.problem) : '');

	const toField = () =>
		void tick().then(() => form.querySelector<HTMLElement>('[aria-invalid]')?.focus());
	const send = sender.submit({
		settled: () => onsaved(),
		refused: () => {
			if (isDateRefusal(sender.problem)) passedSince = true;
			// It was typed in the currency the goal had.
			if (sender.problem === GOAL_TEXT.changed) saved = null;
			toField();
		}
	});
	const submit: SubmitFunction = (input) => {
		if (place === 'invest') {
			input.cancel();
			return onnext();
		}
		if (!sender.busy)
			unread =
				form.querySelector<HTMLInputElement>('[name=startingCapital]')?.validity.badInput ?? false;
		if (!unread) return send(input);
		input.cancel();
		sender.clear();
		toField();
	};
	function changed() {
		unread = false;
		sender.clear();
	}
</script>

<form
	bind:this={form}
	method="POST"
	action="?/toSavings"
	novalidate
	use:enhance={submit}
	oninput={changed}
>
	<input type="hidden" name="goalId" value={goal.id} />
	<input type="hidden" name="startedIn" value={goal.baseCurrency} />
	<fieldset disabled={sender.busy} aria-describedby="{id}-place">
		<legend class="sr-only">{t('Where does this money live?')}</legend>
		<div class="segmented-control">
			{#each [{ value: 'invest' as const, label: t('Invested, as it is') }, { value: 'savings' as const, label: t('Savings') }] as { value, label } (value)}
				<label class={['segmented-link', place === value && 'segmented-link-active']}>
					<input class="sr-only" type="radio" name="place" {value} bind:group={place} />
					{label}
				</label>
			{/each}
		</div>
		<p id="{id}-place">
			{t('Savings fits a date less than five years away. To invest for a goal, link a portfolio.')}
		</p>
	</fieldset>

	{#if place === 'savings'}
		<FormRow
			id="{id}-saved"
			label={t('How much is saved today?')}
			unit={goal.baseCurrency}
			problem={unread ? tLabel(GOAL_TEXT.unread) : about('startingCapital')}
		>
			{#snippet control(attributes)}
				<input
					{...attributes}
					type="number"
					name="startingCapital"
					min="0"
					step="0.01"
					inputmode="decimal"
					autocomplete="off"
					bind:value={saved}
				/>
			{/snippet}
		</FormRow>
		{#if passed || passedSince}
			<FormRow
				id="{id}-date"
				label={t('By')}
				hint={date <= today ? t("This goal's date has passed. Choose a new date first.") : ''}
				problem={about('targetDate')}
			>
				{#snippet control(attributes)}
					<input {...attributes} type="date" name="targetDate" bind:value={date} />
				{/snippet}
			</FormRow>
		{/if}
	{/if}
	{#if sender.problem && !wrong}
		<p class="problem" role="alert">{tLabel(goalProblem(sender.problem, !old))}</p>
	{/if}
	<!-- The second click of a double click would answer for the next goal. -->
	<NorviqButton
		kind="primary"
		submit
		class="min-h-12"
		aria-disabled={sender.busy}
		onclick={(event: MouseEvent) => event.detail > 1 && event.preventDefault()}
		>{place === 'savings' ? t('Save') : nextLabel}</NorviqButton
	>
</form>

<style>
	form {
		display: grid;
		gap: var(--space-4);
		font-size: var(--text-subhead);
	}
	form > :global(*) {
		min-width: 0;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	.segmented-control {
		display: flex;
	}
	.segmented-link {
		position: relative;
		min-height: 2.75rem;
		text-align: center;
		cursor: pointer;
	}
	.segmented-link:has(:focus-visible) {
		outline: 2px solid var(--color-tint);
		outline-offset: 1px;
	}
	p {
		margin: 0;
	}
	fieldset p {
		margin-top: var(--space-2);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.problem {
		color: var(--color-loss);
	}
</style>
