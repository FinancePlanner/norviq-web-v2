<script lang="ts">
	// The questions of a new user, one a screen. Every screen is a link or a form post, so it works
	// without JavaScript too.
	import { enhance, type SubmitFunction } from '$app/forms';
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import VigFull from '#lib/components/norviq/VigFull.svelte';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import ChoiceList from '#lib/features/auth-onboarding/onboarding/ChoiceList.svelte';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import {
		FRICTIONS,
		GOALS,
		type Friction,
		type Goal
	} from '#lib/features/auth-onboarding/onboarding/flow.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const goalText: Record<Goal, { label: string; hint: string }> = {
		save_for_something: {
			label: t('Save for something'),
			hint: t('A trip, a home, a safety net, a debt to clear')
		},
		control_spending: {
			label: t('See where my money goes'),
			hint: t('Set a budget and follow your spending')
		},
		track_portfolio: {
			label: t('Track my investments'),
			hint: t('Add what you own and see it in one place')
		},
		build_wealth: {
			label: t('Build long-term wealth'),
			hint: t('Start with what you own, then plan ahead')
		},
		replace_spreadsheets: {
			label: t('Replace my spreadsheets'),
			hint: t('Bring your holdings in from a file')
		}
	};
	const frictionText: Record<Friction, string> = {
		scattered_accounts: t('My accounts are scattered'),
		unclear_progress: t("I can't tell if I'm on track"),
		manual_tracking: t('Tracking by hand takes too long'),
		budget_blindspots: t("I don't know where my money goes")
	};

	const send = withSpinner();
	// The spinner stops the pointer, not the keyboard.
	const sendOnce: SubmitFunction = (input) =>
		input.formElement.classList.contains('htmx-request') ? input.cancel() : send(input);

	const title = $derived(
		{
			welcome: t('Welcome to Norviq'),
			goal: t('What do you want to do first?'),
			about: t('What gets in the way today?')
		}[data.screen]
	);
</script>

<svelte:head>
	<title>{data.screen === 'welcome' ? t('Welcome') : title} - Norviq</title>
</svelte:head>

{#snippet skip()}
	<form class="skip" method="POST" action="/onboarding/skip">
		<input type="hidden" name="step" value="questions" />
		<button>{t('Skip for now')}</button>
	</form>
{/snippet}

{#if data.screen === 'welcome'}
	<StepFrame
		{title}
		lead={t(
			'Two questions, then your first numbers. It takes about three minutes, and you can change everything later.'
		)}
	>
		{#snippet picture()}<VigFull class="mx-auto h-75 w-auto" />{/snippet}
		<div class="actions">
			<PrimaryButton href="?step=goal" class="min-h-12">{t('Get started')}</PrimaryButton>
			{@render skip()}
		</div>
	</StepFrame>
{:else if data.screen === 'goal'}
	<StepFrame
		{title}
		lead={t('This decides where we start. The rest stays available.')}
		part={1}
		back="?step=welcome"
	>
		{#snippet children(heading)}
			<div class="actions">
				<form class="answers" method="POST" action="?step=goal" use:enhance={sendOnce}>
					<ChoiceList
						name="goal"
						labelledby={heading}
						options={GOALS.map((value) => ({ value, ...goalText[value] }))}
						chosen={data.goal}
						problem={tLabel(form?.problem)}
					/>
					<SubmitButton class="min-h-12">{t('Continue')}</SubmitButton>
				</form>
				{@render skip()}
			</div>
		{/snippet}
	</StepFrame>
{:else}
	<StepFrame
		{title}
		lead={t('Pick any that fit, or none. It helps us decide what to improve.')}
		part={2}
		back="?step=goal"
	>
		{#snippet children(heading)}
			<form class="answers" method="POST" action="?step=about" use:enhance={sendOnce}>
				<ChoiceList
					multiple
					name="pain_points"
					labelledby={heading}
					options={FRICTIONS.map((value) => ({ value, label: frictionText[value] }))}
				/>
				<input type="hidden" name="stored_currency" value={data.storedCurrency} />
				<label>
					{t('Show my money in')}
					<select name="currency">
						{#each data.currencies as { value, label } (value)}<option
								{value}
								selected={value === data.currency}>{label}</option
							>{/each}
					</select>
				</label>
				<SubmitButton class="min-h-12">{t('Continue')}</SubmitButton>
			</form>
		{/snippet}
	</StepFrame>
{/if}

<style>
	.actions {
		display: grid;
		gap: var(--space-1);
	}
	.skip {
		display: grid;
		justify-items: center;
	}
	.skip button {
		min-height: 2.75rem;
		padding-inline: var(--space-4);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.skip button:hover {
		text-decoration: underline;
	}
	.answers {
		display: grid;
		gap: 1.25rem;
	}
	.answers > :global(*) {
		min-width: 0;
	}
	label {
		display: grid;
		gap: var(--space-2);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	select {
		width: 100%;
		height: 3rem;
		padding-inline: var(--space-3) 2.5rem;
		border: 1.5px solid var(--color-border-control);
		border-radius: var(--radius-control);
		background-color: var(--color-card-bg);
		color: var(--foreground);
		font-size: var(--text-body);
		font-weight: 400;
		text-overflow: ellipsis;
	}
	select:focus-visible {
		border-color: var(--color-tint);
		outline: 2px solid var(--color-tint);
		outline-offset: 2px;
		box-shadow: none;
	}
</style>
