<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { FormErrorBanner, PrimaryButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import Answer from '#lib/features/dashboard/goals/components/Answer.svelte';
	import Dials from '#lib/features/dashboard/goals/components/Dials.svelte';
	import GetWorkbook from '#lib/features/dashboard/goals/components/GetWorkbook.svelte';
	import MoneyDate from '#lib/features/dashboard/goals/components/MoneyDate.svelte';
	import OrderSwitch from '#lib/features/dashboard/goals/components/OrderSwitch.svelte';
	import ParkedGoals from '#lib/features/dashboard/goals/components/ParkedGoals.svelte';
	import PlanNotes from '#lib/features/dashboard/goals/components/PlanNotes.svelte';
	import RealNumber from '#lib/features/dashboard/goals/components/RealNumber.svelte';
	import Timeline from '#lib/features/dashboard/goals/components/Timeline.svelte';
	import TypicalMonth from '#lib/features/dashboard/goals/components/TypicalMonth.svelte';
	import YearlyCosts from '#lib/features/dashboard/goals/components/YearlyCosts.svelte';
	import { goalProblem } from '#lib/features/dashboard/goals/goal-form.js';
	import {
		costsNotFound,
		planMonth,
		planState,
		shownFigures
	} from '#lib/features/dashboard/goals/plan-state.js';
	import { amount, problemText } from '#lib/features/dashboard/goals/plan-text.js';
	import { createPreview, sendPreview } from '#lib/features/dashboard/goals/preview.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let last: typeof data.plan = null;
	/** The last plan that loaded: a form keeps its place and its warning when the next one does not. */
	const plan = $derived((last = data.plan ?? last));
	const view = $derived(plan && planState(plan));
	const preview = createPreview(sendPreview);
	const trying = $derived(preview.busy || preview.plan !== null || preview.problem !== '');
	/** The plan with the changes of a try. */
	const tried = $derived(preview.plan ?? plan);
	/** The answers that are shown beside their form. Each is added before it becomes `form`. */
	const beside = new WeakSet<object>();
	const onanswer = (answer: object) => void beside.add(answer);
	/** For a form that only shows a refusal itself. */
	const onrefusal = (answer: object) => void ('problem' in answer && beside.add(answer));
	/** The answer that was there when another form was sent: null for the first one. */
	let before = $state.raw<{ form: typeof form } | null>(null);
	const isOver = $derived(before !== null && before.form === form);
	const said = $derived(isOver || (form && beside.has(form)) ? null : form);
	// What the address says is over once a form is sent: `form` is null again before each answer.
	const arrived = $derived(!form && !before);
	const done = $derived(arrived ? data.notice : said && 'done' in said ? said.done : '');
	const problem = $derived(arrived ? data.problem : said && 'problem' in said ? said.problem : '');
	const shown = $derived(plan && shownFigures(plan));
	const answered = $derived(view === 'short' || view === 'exact' || view === 'spare');
	const unfinished = $derived(plan?.goals.filter((goal) => !goal.complete).length ?? 0);
	const nearGoals = $derived(
		answered &&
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

{#snippet headerActions()}
	{#if plan && plan.goals.length > 0}
		<GetWorkbook onstart={() => (before = { form })} onanswer={onrefusal} />
	{/if}
	<PrimaryButton href="/goals/new" data-guide="goal-create">{t('New goal')}</PrimaryButton>
{/snippet}

<vigil.DeckPage
	title={t('Goals')}
	actions={view && view !== 'setup' && view !== 'noGoals' ? headerActions : undefined}
>
	<div role="status">
		{#if done}<p class="done">{tLabel(done)}</p>{/if}
	</div>
	{#if problem}
		{#key form}
			<div class="problem" {@attach reveal}>
				<FormErrorBanner
					message={problemText(goalProblem(problem, data.plan !== null), data.plan !== null)}
				/>
			</div>
		{/key}
	{/if}

	{#if !plan || !view || !shown || !tried}
		<vigil.ErrorRetry message={t('Could not load your goals.')} />
	{:else}
		{#if !data.plan}
			<div class="before">
				<vigil.ErrorRetry
					title=""
					message={t('The new figures could not be loaded, so these are from before.')}
				/>
			</div>
		{/if}
		<div class="plan" onsubmit={() => (before = { form })}>
			<div class="top">
				<Answer plan={tried} view={planState(tried)} busy={preview.busy} />
				{#if view !== 'setup'}<PlanNotes {plan} />{/if}
			</div>
			{#if view !== 'setup'}
				{#snippet parked()}
					<ParkedGoals goals={plan.parked} old={!data.plan} onanswer={onrefusal} />
				{/snippet}
				{#if plan.goals.length > 0}
					{#snippet order()}<OrderSwitch
							{plan}
							old={!data.plan}
							{trying}
							onanswer={onrefusal}
						/>{/snippet}
					<vigil.Section
						title={t('When you get there')}
						action={unfinished > 1 ? order : undefined}
					>
						<Timeline
							plan={tried}
							label={t('When you get there')}
							earning={data.earning}
							busy={preview.busy}
						/>
						{#if plan.parked.length > 0}{@render parked()}{/if}
					</vigil.Section>
				{:else if plan.parked.length > 0}
					{@render parked()}
				{/if}
				{#if answered && unfinished > 0}<Dials {plan} {preview} {onanswer} />{/if}
				{#if shown.real !== null}
					<vigil.Section
						title={shown.real > 0
							? t('Where your %@ comes from', amount(shown.real, plan.currency, plan.approximate))
							: t('Where your money goes')}
					>
						<div class="sources">
							<RealNumber {plan} old={!data.plan} onanswer={onrefusal} />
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
				<div class="pair">
					<MoneyDate {plan} old={!data.plan} {onanswer} />
					<YearlyCosts
						costs={plan.yearlyCosts}
						currency={plan.currency}
						month={planMonth(plan)}
						notFound={costsNotFound(plan)}
						old={!data.plan}
						{onanswer}
					/>
				</div>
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
	/* The order switch goes under the title when there is no room beside it. */
	.plan :global(.vigil-section-header) {
		flex-wrap: wrap;
	}
	.top {
		display: grid;
		gap: var(--space-4);
	}
	.done {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--color-elevated-card);
		font-size: var(--text-subhead);
	}
	.problem {
		scroll-margin-block: 6rem;
	}
	.before {
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
	}
	.sources,
	.pair {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		gap: var(--space-8) 3rem;
	}
	.sources {
		margin-top: var(--space-4);
	}
	.advice {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
</style>
