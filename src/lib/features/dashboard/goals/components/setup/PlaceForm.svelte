<script lang="ts">
	// Set-up: whether the money of an old goal is invested, as it was counted until now, or savings.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT, goalProblem, problemField } from '../../goal-form.js';
	import { isDateRefusal } from '../../plan-state.js';
	import { exactAmount } from '../../plan-text.js';
	import { createSender } from '../../sender.svelte.js';
	import type { GoalPlan } from '../../types.js';
	import FormRow from '../FormRow.svelte';

	interface Props {
		goal: GoalPlan;
		/** It is not in the list any more. */
		gone: boolean;
		/** The goal is from before: it could not be loaded again. */
		old: boolean;
		/** The day of the server, as 'YYYY-MM-DD'. */
		day: string;
		/** For the button that changes nothing. */
		nextLabel: string;
		onnext: () => void;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is savings now, and the page shows it. */
		onsaved: () => void;
	}
	let { goal, gone, old, day, nextLabel, onnext, onanswer, onsaved }: Props = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.unsure);
	let form: HTMLFormElement;
	let note: HTMLElement | undefined = $state();
	let alert: HTMLElement | undefined = $state();

	const isGone = $derived(gone || sender.problem === GOAL_TEXT.removed);
	/** By now: saved here without an answer, or elsewhere. */
	const isSavings = $derived(goal.kind === 'savings');
	let place = $state<'invest' | 'savings'>('invest');
	/** What an invested goal has as savings today. */
	let today = $state<number | null>(null);
	/** Another amount for one that is savings already, undefined while it is not touched. */
	let atStart = $state<number | null>();
	const amount = $derived(
		isSavings ? (atStart === undefined ? goal.startingCapital : atStart) : today
	);
	const goesOn = $derived(
		isGone || (isSavings ? amount === goal.startingCapital : place === 'invest')
	);

	/** The currency of the goal when the amount was typed. */
	let typedIn = $state('');
	const unsure = $derived(
		!goesOn && typeof (isSavings ? atStart : today) === 'number' && typedIn !== goal.baseCurrency
	);

	const storedDate = $derived(goal.targetDate.slice(0, 10));
	let date = $state(untrack(() => storedDate));
	/** The date the server found to have passed, after the page was loaded. */
	let refusedDate = $state('');
	const asksDate = $derived(!goesOn && (storedDate <= day || storedDate === refusedDate));

	let unread = $state(false);
	/** The goal as it was loaded when the form was sent. */
	let sentFrom: GoalPlan | undefined;
	// Only a goal that loads after a lost answer can answer it.
	$effect.pre(() => {
		if (sender.problem === GOAL_TEXT.unsure && goal !== sentFrom && isSavings && !old && goesOn)
			sender.clear();
	});
	const wrong = $derived(problemField(sender.problem));
	const about = (field: string) => (wrong === field ? tLabel(sender.problem) : '');

	const toField = () => form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
	/** What nobody knows better stays until the next answer. */
	function clearProblem() {
		if (sender.problem !== GOAL_TEXT.unsure && sender.problem !== GOAL_TEXT.changed) sender.clear();
	}
	const send = sender.submit({
		settled: () => onsaved(),
		refused: () => {
			if (isDateRefusal(sender.problem)) refusedDate = storedDate;
			if (sender.problem === GOAL_TEXT.changed) [today, atStart] = [null, undefined];
			void tick().then(() => {
				if (wrong) toField();
				else if (!alert) note?.focus();
				// The choice that was sent with Enter was disabled.
				else if (document.activeElement === document.body) alert.focus();
			});
		}
	});
	const submit: SubmitFunction = (input) => {
		if (sender.busy) return send(input);
		if (goesOn) {
			input.cancel();
			return onnext();
		}
		if (unsure) {
			input.cancel();
			typedIn = goal.baseCurrency;
			return;
		}
		unread =
			form.querySelector<HTMLInputElement>('[name=startingCapital]')?.validity.badInput ?? false;
		if (!unread) {
			sentFrom = goal;
			return send(input);
		}
		input.cancel();
		clearProblem();
		void tick().then(toField);
	};
	function changed() {
		unread = false;
		clearProblem();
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
	<input type="hidden" name="startedAs" value={goal.kind ?? 'invest'} />
	<input type="hidden" name="startedIn" value={goal.baseCurrency} />
	{#if isGone}
		<p tabindex="-1" bind:this={note}>{t('This goal was removed.')}</p>
	{:else if isSavings}
		<p tabindex="-1" bind:this={note}>
			{t(
				'This goal is savings now, with %@ saved at the start.',
				exactAmount(goal.startingCapital, goal.baseCurrency)
			)}
		</p>
	{:else}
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
				{t(
					'Savings fits a date less than five years away. To invest for a goal, link a portfolio.'
				)}
			</p>
		</fieldset>
	{/if}

	{#if !isGone && (isSavings || place === 'savings')}
		<FormRow
			id="{id}-saved"
			label={isSavings ? t('Saved at the start') : t('How much is saved today?')}
			unit={goal.baseCurrency}
			hint={isSavings ? t('Money you log from now on comes on top of this.') : ''}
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
					bind:value={
						() => amount,
						(typed) => {
							if (isSavings) atStart = typed ?? null;
							else today = typed ?? null;
							typedIn = goal.baseCurrency;
						}
					}
				/>
			{/snippet}
		</FormRow>
		{#if asksDate}
			<FormRow
				id="{id}-date"
				label={t('By')}
				hint={date <= day ? t("This goal's date has passed. Choose a new date first.") : ''}
				problem={about('targetDate')}
			>
				{#snippet control(attributes)}
					<input {...attributes} type="date" name="targetDate" bind:value={date} />
				{/snippet}
			</FormRow>
		{/if}
	{/if}
	{#if sender.problem && !wrong && !isGone}
		<p class="problem" role="alert" tabindex="-1" bind:this={alert}>
			{tLabel(goalProblem(sender.problem, !old))}
		</p>
	{/if}
	{#if unsure}
		<p role="status">{t('What you typed is not converted. Is it in %@?', goal.baseCurrency)}</p>
	{/if}
	<!-- The second click of a double click would answer for the next goal. -->
	<NorviqButton
		kind="primary"
		submit
		class="min-h-12"
		aria-disabled={sender.busy}
		onclick={(event: MouseEvent) => event.detail > 1 && event.preventDefault()}
		>{goesOn
			? nextLabel
			: unsure
				? t('Yes, it is in %@', goal.baseCurrency)
				: t('Save')}</NorviqButton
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
	p:focus {
		outline: none;
	}
	.problem {
		color: var(--color-loss);
	}
</style>
