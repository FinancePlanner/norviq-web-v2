<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { FormErrorBanner } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import Adjustments from '#lib/features/dashboard/goals/components/Adjustments.svelte';
	import GoalForm from '#lib/features/dashboard/goals/components/GoalForm.svelte';
	import LogMoney from '#lib/features/dashboard/goals/components/LogMoney.svelte';
	import PlanSays from '#lib/features/dashboard/goals/components/PlanSays.svelte';
	import Projection from '#lib/features/dashboard/goals/components/Projection.svelte';
	import WhatIf from '#lib/features/dashboard/goals/components/WhatIf.svelte';
	import { GOAL_TEXT, goalProblem } from '#lib/features/dashboard/goals/goal-form.js';
	import { monthStarted, openGoals, planMonth } from '#lib/features/dashboard/goals/plan-state.js';
	import { problemText } from '#lib/features/dashboard/goals/plan-text.js';
	import type { Answer } from '#lib/features/dashboard/goals/sender.svelte.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let before:
		| Pick<typeof data, 'id' | 'goal' | 'plan' | 'logged' | 'projects' | 'progress' | 'suggestions'>
		| undefined;
	/** What loaded last of this goal: a form keeps its place and its warning when the next one fails. */
	const last = $derived.by(() => {
		const same = before?.id === data.id ? before : undefined;
		const kindOf = (one: typeof data.goal | undefined) => one?.kind ?? 'invest';
		const sameKind = !data.goal || kindOf(data.goal) === kindOf(same?.goal) ? same : undefined;
		// Only the two together can say that there is no projection.
		const unsure = !data.goal || !data.plan ? sameKind : undefined;
		before = {
			id: data.id,
			goal: data.goal ?? same?.goal ?? null,
			plan: data.plan ?? same?.plan ?? null,
			logged: data.logged ?? same?.logged ?? null,
			projects: data.projects || (unsure?.projects ?? false),
			progress: data.progress ?? sameKind?.progress ?? null,
			suggestions: data.suggestions ?? unsure?.suggestions ?? null
		};
		return before;
	});
	const goal = $derived(last.goal);
	const kind = $derived(goal?.kind ?? 'invest');
	const active = $derived(goal?.status === 'active');
	const old = $derived(!data.goal || (!data.plan && last.plan !== null));
	/** What was paid in a month that began counts first. */
	const closeFirst = $derived(
		active && kind === 'debt' && last.plan?.isSetUp && monthStarted(last.plan)
			? last.plan.openMonth
			: null
	);

	/** What was put aside last month, logged by hand now, would be logged again by closing it. */
	const lastMonth = $derived(
		last.plan?.isSetUp &&
			last.plan.openMonth < planMonth(last.plan) &&
			openGoals(last.plan).some((one) => one.id.toLowerCase() === data.id)
			? last.plan.openMonth
			: null
	);

	/** The answers that are shown beside their form. Each is added before it becomes `form`. */
	const beside = new WeakSet<object>();
	/** Counts up to start the form again with the goal as it is stored now. */
	let starts = $state(0);
	const startAgain = () => {
		if (data.goal) starts += 1;
	};
	let edit = $state<GoalForm>();
	/** What was refused because of it: the edit form starts again once that goal is here. */
	let changed = $state.raw<{ id: string; what: 'form' | 'currency' } | null>(null);
	$effect(() => {
		if (!changed || (changed.id === data.id && !data.goal)) return;
		const { id, what } = changed;
		if (id === data.id && (what === 'form' || untrack(() => edit?.currencyMoved())))
			untrack(startAgain);
		changed = null;
	});
	/** What a form here did: '' once another one is sent, null before the first. */
	let said = $state<string | null>(null);
	let line: HTMLElement | undefined;

	const other = $derived(form && !beside.has(form) ? form : null);
	const done = $derived(said ?? (other && 'done' in other ? other.done : form ? '' : data.notice));
	const problem = $derived(
		other && 'problem' in other
			? problemText(goalProblem(other.problem ?? '', data.goal !== null), data.plan !== null)
			: ''
	);

	const onanswer = (answer: object) => void beside.add(answer);
	async function onsaved(answer: Answer) {
		said = String(answer.done ?? '');
		await tick();
		line?.focus();
	}
	afterNavigate(({ type }) => {
		if (type === 'enter') return;
		said = null;
		// An accepted adjustment comes back here with its sentence in the address.
		if (type === 'goto' && data.notice) void tick().then(() => line?.focus());
	});
</script>

<svelte:head>
	<!-- Not the name: analytics reads the title. -->
	<title>{t('Goal')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<vigil.DocumentPage
	pageClass="one-goal"
	backHref="/goals"
	backLabel={t('Goals')}
	title={goal?.name ?? t('Goal')}
>
	<div class="goal">
		<div role="status" tabindex="-1" bind:this={line}>
			{#if done}<p class="done">{tLabel(done)}</p>{/if}
		</div>
		{#if problem}
			{#key form}
				<div class="message" tabindex="-1" {@attach (node) => node.focus()}>
					<FormErrorBanner message={problem} />
				</div>
			{/key}
		{/if}

		{#if !goal}
			<vigil.ErrorRetry message={t('Could not load this goal.')} />
		{:else}
			{#if old}
				<div class="message before">
					<vigil.ErrorRetry
						title=""
						message={t('The new figures could not be loaded, so these are from before.')}
					/>
				</div>
			{/if}
			{#key data.id}
				<div class="parts" onsubmit={() => (said = '')}>
					<PlanSays {goal} plan={last.plan} old={!data.plan} {onanswer} {onsaved} />
					<vigil.Section title={t('Edit')}>
						<div class="edit">
							{#key starts}
								<GoalForm
									bind:this={edit}
									{goal}
									currency={null}
									currencies={data.currencies}
									portfolios={data.portfolios}
									today={data.today}
									{closeFirst}
									action="?/save"
									submitLabel={t('Save changes')}
									onanswer={(answer) => {
										// Said at the top: the form that would say it starts again.
										if (!('problem' in answer) || answer.problem !== GOAL_TEXT.changed)
											onanswer(answer);
									}}
									onchanged={() => (changed = { id: data.id, what: 'form' })}
									onsaved={(answer) => {
										startAgain();
										void onsaved(answer);
									}}
								/>
							{/key}
						</div>
					</vigil.Section>
					{#if active}
						<LogMoney
							{kind}
							currency={goal.baseCurrency}
							today={data.today}
							{lastMonth}
							logged={last.logged}
							old={!data.logged}
							loaded={data.goal !== null}
							{onanswer}
							{onsaved}
							onchanged={() => (changed ??= { id: data.id, what: 'currency' })}
						/>
						<!-- New figures are only a projection when the new plan says so. -->
						<Projection
							id={data.id}
							{kind}
							progress={data.progress}
							projects={data.progress ? data.projects : last.projects}
						/>
						{#if last.projects}
							{#if kind === 'invest' && last.progress}
								{#key `${goal.monthlyContribution} ${goal.expectedAnnualReturn}`}
									<WhatIf {goal} progress={data.progress} />
								{/key}
							{/if}
							<Adjustments suggestions={last.suggestions} old={!data.suggestions} {onanswer} />
						{/if}
					{/if}
				</div>
			{/key}
		{/if}
	</div>
</vigil.DocumentPage>

<style>
	:global(.one-goal .vigil-settings-back) {
		min-height: 2.75rem;
	}
	:global(.one-goal h1) {
		overflow-wrap: anywhere;
	}
	.goal {
		min-width: 0;
	}
	.parts {
		display: grid;
		gap: var(--space-8);
	}
	.parts > :global(*) {
		min-width: 0;
	}
	.edit {
		margin-top: var(--space-4);
	}
	[role='status']:focus,
	.message:focus {
		outline: none;
	}
	.done {
		margin: 0 0 var(--space-6);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--color-elevated-card);
		font-size: var(--text-subhead);
	}
	.message {
		margin-bottom: var(--space-6);
	}
	.before {
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
	}
</style>
