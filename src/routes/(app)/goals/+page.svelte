<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { FormErrorBanner, PrimaryButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import Answer from '#lib/features/dashboard/goals/components/Answer.svelte';
	import ParkedGoals from '#lib/features/dashboard/goals/components/ParkedGoals.svelte';
	import PlanNotes from '#lib/features/dashboard/goals/components/PlanNotes.svelte';
	import RealNumber from '#lib/features/dashboard/goals/components/RealNumber.svelte';
	import Timeline from '#lib/features/dashboard/goals/components/Timeline.svelte';
	import TypicalMonth from '#lib/features/dashboard/goals/components/TypicalMonth.svelte';
	import { planState, shownFigures } from '#lib/features/dashboard/goals/plan-state.js';
	import { amount } from '#lib/features/dashboard/goals/plan-text.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const plan = $derived(data.plan);
	const view = $derived(plan && planState(plan));
	// What an action just said replaces what the address says.
	const done = $derived(form ? ('done' in form ? form.done : '') : data.notice);
	const problem = $derived(form ? ('problem' in form ? form.problem : '') : data.error);
	const shown = $derived(plan && shownFigures(plan));
	const nearGoals = $derived(
		(view === 'short' || view === 'exact' || view === 'spare') &&
			!!plan?.goals.length &&
			plan.goals.every((goal) => goal.suggestedPlace === 'savings')
	);

	/** The button may be far below: brings the error into view. */
	const reveal = (node: HTMLElement) => node.scrollIntoView({ block: 'nearest' });
</script>

<svelte:head>
	<title>{t('Goals')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet newGoal()}
	<PrimaryButton href="/goals/new" data-guide="goal-create">{t('New goal')}</PrimaryButton>
{/snippet}

<vigil.DeckPage
	title={t('Goals')}
	actions={view && view !== 'setup' && view !== 'noGoals' ? newGoal : undefined}
>
	<div role="status">
		{#if done}<p class="done">{tLabel(done)}</p>{/if}
	</div>
	{#if problem}
		{#key form}
			<div class="problem" {@attach reveal}><FormErrorBanner message={problem} /></div>
		{/key}
	{/if}

	{#if !plan || !view || !shown}
		<vigil.ErrorRetry message={t('Could not load your goals.')} />
	{:else}
		<div class="plan">
			<div class="top">
				<Answer {plan} {view} />
				{#if view !== 'setup'}<PlanNotes {plan} />{/if}
			</div>
			{#if view !== 'setup'}
				{#if plan.goals.length > 0}
					<vigil.Section title={t('When you get there')}>
						<Timeline {plan} label={t('When you get there')} />
						{#if plan.parked.length > 0}<ParkedGoals goals={plan.parked} />{/if}
					</vigil.Section>
				{:else if plan.parked.length > 0}
					<ParkedGoals goals={plan.parked} />
				{/if}
				{#if shown.real !== null}
					<vigil.Section
						title={shown.real > 0
							? t('Where your %@ comes from', amount(shown.real, plan.currency, plan.approximate))
							: t('Where your money goes')}
					>
						<div class="sources">
							<RealNumber {plan} />
							{#if shown.month}
								<TypicalMonth
									month={shown.month}
									currency={plan.currency}
									approximate={plan.approximate}
								/>
							{/if}
						</div>
					</vigil.Section>
				{/if}
			{/if}
			<p class="advice">
				{t('General information, not financial advice.')}
				{#if nearGoals}
					{t('This money belongs in savings, because you need it within five years.')}
				{/if}
			</p>
		</div>
	{/if}
</vigil.DeckPage>

<style>
	.plan {
		display: grid;
		gap: var(--space-8);
		min-width: 0;
	}
	.plan > :global(*) {
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--space-4);
	}
	.done {
		margin: 0 0 var(--space-6);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--color-elevated-card);
		font-size: var(--text-subhead);
	}
	.problem {
		margin-bottom: var(--space-6);
		scroll-margin-block: 6rem;
	}
	.sources {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-8) 3rem;
		margin-top: var(--space-4);
	}
	.advice {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
</style>
