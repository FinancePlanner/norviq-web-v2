<script lang="ts">
	// The answer at the top of the goals page: enough, or how much is missing.
	import { PrimaryButton, SecondaryButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { countedMonths, gap, isEntered, shownFigures, type PlanState } from '../plan-state.js';
	import { amount, answerHeading, goalPrice, whereFrom } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';

	let {
		plan,
		view,
		busy = false
	}: {
		plan: MoneyPlan;
		view: PlanState;
		/** New figures are on their way. */
		busy?: boolean;
	} = $props();

	const id = $props.id();
	const shown = $derived(shownFigures(plan));
	const cash = (value: number) => amount(value, plan.currency, plan.approximate);

	/** Before the plan is set up: every goal by name, and what is known of it. */
	const known = $derived([
		...[...plan.goals, ...plan.parked].map((goal) => ({
			id: goal.id,
			name: goal.name,
			price: goalPrice(goal, plan.currency)
		})),
		...plan.leftOut.map((goal) => ({ id: goal.id, name: goal.name, price: '' }))
	]);
	const unfinished = $derived(plan.goals.filter((goal) => !goal.complete).length);
	const count = $derived(unfinished || plan.goals.length);
	const covered = $derived(Math.min(100, plan.coveragePercent ?? 100));
	const months = $derived(countedMonths(plan));
	const nothingLeft = $derived(view === 'belowZero' && shown.available === 0);
	/** What went out above what came in, 0 when it did not. */
	const overspent = $derived(nothingLeft ? 0 : Math.max(0, -(shown.left ?? 0)));

	const heading = $derived(answerHeading(plan, view));
	/** Only what is there without an extra is what someone really has. */
	const from = $derived(whereFrom(plan));
	const has = $derived.by(() => {
		const [need, available] = [cash(shown.need ?? 0), cash(shown.available ?? 0)];
		if (count === 1)
			return from
				? t('Your goal needs %@ a month. You have %@ for it.', need, available)
				: t('Your goal needs %@ a month. You really have %@.', need, available);
		return from
			? t('Your %@ goals need %@ a month. You have %@ for them.', count, need, available)
			: t('Your %@ goals need %@ a month. You really have %@.', count, need, available);
	});
</script>

<section class="answer" aria-labelledby={id} aria-busy={busy}>
	<!-- Read out when a change gives another answer. -->
	<h2 {id} aria-live="polite" class:warn={view === 'short' || view === 'belowZero'}>{heading}</h2>

	{#if view === 'setup'}
		{#if known.length > 0}
			<p>
				{t(
					'Tell us what comes in and what goes out. Then you see what your goals cost each month and when you get there.'
				)}
			</p>
			<ul>
				{#each known as goal (goal.id)}
					<li>
						<a href="/goals/{goal.id}">{goal.name}</a>
						{#if goal.price}<span class="muted">{goal.price}</span>{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p>
				{t('Name it, and Norviq works out what it costs each month and when you get there.')}
			</p>
		{/if}
		<PrimaryButton href="/goals/setup" data-guide="goal-create"
			>{t('Set up my goals')}</PrimaryButton
		>
	{:else if view === 'numbers'}
		<p>
			{months === 12
				? t(
						'What came in over the last 12 months, and what went out. Your bank statement has both.'
					)
				: t('What came in, and what went out. Your bank statement has both.')}
		</p>
		<SecondaryButton href="/goals/setup?step=2&from=goals">{t('Enter them now')}</SecondaryButton>
	{:else if view === 'belowZero'}
		<p>
			{t('No goal can be funded yet.')}
			{#if overspent > 0 && !isEntered(plan)}
				{months === 1
					? t('In 1 month, %@ more went out than came in.', cash(overspent))
					: t('Over %@ months, %@ more went out than came in.', months, cash(overspent))}
			{/if}
		</p>
		{#if !nothingLeft}
			<p class="muted">{t('Freeing up %@ a month gets you to zero.', cash(gap(plan)))}</p>
		{/if}
		{#if shown.extra > 0}
			<p class="muted">{t('The %@ a month you add is counted in already.', cash(shown.extra))}</p>
		{/if}
		<SecondaryButton href="/expenses">{t('See where it goes')}</SecondaryButton>
	{:else if view === 'noGoals'}
		<p>{from} {t('Add a goal to see what it costs each month and when you get there.')}</p>
		<PrimaryButton href="/goals/new" data-guide="goal-create">{t('New goal')}</PrimaryButton>
	{:else}
		<p>
			{has}
			{from}
		</p>
		<div class="coverage">
			<div class="coverage-track" aria-hidden="true">
				<div style:width="{covered}%"></div>
			</div>
			<strong>{t('%@% covered', covered)}</strong>
		</div>
	{/if}
</section>

<style>
	.answer {
		display: grid;
		justify-items: start;
		gap: var(--space-3);
		transition: opacity var(--motion-fast) var(--ease-standard);
	}
	.answer[aria-busy='true'] {
		opacity: 0.8;
	}
	h2 {
		margin: 0;
		font-size: var(--text-display);
		font-weight: 600;
		line-height: 1.05;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
		text-wrap: balance;
	}
	.warn {
		color: var(--color-warning);
	}
	p {
		margin: 0;
		max-width: 65ch;
		font-size: var(--text-body);
		line-height: 1.45;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	ul {
		width: 100%;
		max-width: 36rem;
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-1) var(--space-4);
		padding-block: var(--space-3);
		border-bottom: 1px solid var(--hairline);
	}
	li a {
		min-width: 0;
		overflow-wrap: anywhere;
		font-weight: 600;
	}
	li a:hover {
		text-decoration: underline;
	}
	.coverage {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: min(100%, 35rem);
		font-variant-numeric: tabular-nums;
	}
	.coverage-track {
		flex: 1;
		height: 0.75rem;
		overflow: hidden;
		border-radius: 999px;
		background: color-mix(in srgb, var(--foreground) 10%, transparent);
	}
	.coverage-track > div {
		height: 100%;
		background: var(--foreground);
	}
	.coverage strong {
		font-size: var(--text-subhead);
		font-weight: 600;
		white-space: nowrap;
	}
</style>
