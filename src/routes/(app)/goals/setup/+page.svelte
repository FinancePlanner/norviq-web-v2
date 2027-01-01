<script lang="ts">
	// Setting up a money plan, one step at a time. The step is in the address, so the browser's Back
	// button works and a reload stays where it was.
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { tick, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { FormErrorBanner, NorviqButton, PrimaryButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import GoalForm from '#lib/features/dashboard/goals/components/GoalForm.svelte';
	import GoalResult from '#lib/features/dashboard/goals/components/setup/GoalResult.svelte';
	import NumbersStep from '#lib/features/dashboard/goals/components/setup/NumbersStep.svelte';
	import PlaceForm from '#lib/features/dashboard/goals/components/setup/PlaceForm.svelte';
	import RestStep from '#lib/features/dashboard/goals/components/setup/RestStep.svelte';
	import WantStep from '#lib/features/dashboard/goals/components/setup/WantStep.svelte';
	import { GOAL_TEXT } from '#lib/features/dashboard/goals/goal-form.js';
	import { hasRest, type TypedNumbers } from '#lib/features/dashboard/goals/numbers.js';
	import { earningInterest, emergencyPrice } from '#lib/features/dashboard/goals/plan-state.js';
	import { emergencyStart } from '#lib/features/dashboard/goals/plan-text.js';
	import type { MoneyPlan } from '#lib/features/dashboard/goals/plan-types.js';
	import type { Answer } from '#lib/features/dashboard/goals/sender.svelte.js';
	import type { NewGoal } from '#lib/features/dashboard/goals/setup.js';
	import type { GoalPlan } from '#lib/features/dashboard/goals/types.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const STEPS = 4;
	const id = $props.id();

	let last: typeof data.plan = null;
	/** The last plan that loaded: a form keeps its place and its warning when the next one does not. */
	const plan = $derived((last = data.plan ?? last));
	let lastGoals: typeof data.goals = null;
	const goals = $derived((lastGoals = data.goals ?? lastGoals));

	/** Of the first plan that loaded: the first save sets a plan up. */
	let setUpBefore = $state(untrack(() => data.plan?.isSetUp));
	const isInvested = ({ kind, status }: GoalPlan) =>
		(kind ?? 'invest') === 'invest' && (status === 'active' || status === 'paused');
	/** The invested goals of the first list that loaded: later ones were made here. */
	let investedBefore = $state.raw(untrack(() => data.goals?.filter(isInvested)));
	$effect.pre(() => {
		setUpBefore ??= data.plan?.isSetUp;
		investedBefore ??= data.goals?.filter(isInvested);
	});

	let typed = $state.raw<TypedNumbers>({});
	let names = $state.raw<NewGoal[]>([]);
	let named = 0;
	/** What was saved in the last step, by the key of its turn. */
	let saved = $state.raw<Record<string, { id: string; name: string; parked: boolean }>>({});
	/** The turns that were there. They stay in the page, so that Back finds what was typed. */
	let reached = $state.raw<string[]>([]);

	/** What the last step asks, one at a time: each new name, then each invested goal from before. */
	type Turn = { key: string; name: string } & (
		{ added: NewGoal; goal?: undefined } | { goal: GoalPlan; gone: boolean; added?: undefined }
	);
	const turns = $derived.by((): Turn[] => {
		// A plan that was set up has asked where the money of its goals lives.
		const old = setUpBefore === false ? (investedBefore ?? []) : [];
		return [
			...names.map((added) => ({
				key: added.key,
				name: saved[added.key]?.name ?? added.name,
				added
			})),
			...old.flatMap((before) => {
				const now = goals?.find((one) => one.id === before.id);
				const goal = now ?? before;
				// One that is no longer invested has nothing to answer, unless its question was there.
				return reached.includes(before.id) || (now && isInvested(now))
					? [{ key: before.id, name: goal.name, goal, gone: !now }]
					: [];
			})
		];
	});

	const shown = $derived([
		1,
		2,
		...(plan && hasRest(plan) ? [3] : []),
		...(turns.length > 0 ? [4] : [])
	]);
	const asked = $derived(Number(page.url.searchParams.get('step')));
	/** One that is skipped gives the one before it. */
	const step = $derived(
		[1, 2, 3, 4].includes(asked) ? (shown.findLast((one) => one <= asked) ?? 1) : 1
	);
	const turn = $derived.by(() => {
		if (step !== 4) return undefined;
		const key = page.url.searchParams.get('goal');
		return turns.find((one) => one.key === key) ?? turns[0];
	});
	const isLast = (one: Turn) => one.key === turns.at(-1)?.key;
	$effect.pre(() => {
		const key = turn?.key;
		if (key !== undefined && !untrack(() => reached).includes(key))
			reached = [...untrack(() => reached), key];
	});

	/** "2 of 3", among the new names or among the goals from before. */
	const count = $derived.by(() => {
		if (!turn) return '';
		const alike = turns.filter((one) => !one.goal === !turn.goal);
		return alike.length > 1
			? t('%@ of %@', alike.findIndex((one) => one.key === turn.key) + 1, alike.length)
			: '';
	});

	/** Someone who only came from the goals to correct the numbers. */
	const onlyNumbers = $derived(
		step === 2 && page.url.searchParams.get('from') === 'goals' && setUpBefore === true
	);

	const address = (to: number, one?: Turn) =>
		`/goals/setup?step=${to}${one ? `&goal=${one.key}` : ''}`;
	const open = (to: string) => goto(to, { state: { fromStep: true } });
	const openStep = (to: number) => void open(address(to));
	function back() {
		if (page.state.fromStep) return history.back();
		const at = turns.findIndex((one) => one.key === turn?.key);
		const to =
			turn && at > 0
				? address(4, turns[at - 1])
				: address(shown.findLast((one) => one < step) ?? 1);
		void goto(to, { replaceState: true });
	}
	function nextTurn(one: Turn) {
		const next = turns[turns.findIndex(({ key }) => key === one.key) + 1];
		void (next ? open(address(4, next)) : goto('/goals'));
	}
	/** The second click of a double click would act on the next goal. */
	const once = (act: () => void) => (event: MouseEvent) => {
		if (event.detail < 2) act();
	};

	function numbersSaved(answer: Answer) {
		if (onlyNumbers) void goto(`/goals?notice=${encodeURIComponent(String(answer.done))}`);
		else if (hasRest(answer.plan as MoneyPlan)) openStep(3);
		else if (turns.length > 0) openStep(4);
		else void goto('/goals');
	}

	function goalSaved(one: Turn, answer: Answer) {
		saved = {
			...saved,
			[one.key]: {
				id: one.goal?.id ?? String(answer.id),
				name: one.goal?.name ?? String(answer.name),
				parked: one.goal ? one.goal.status === 'paused' : answer.done !== GOAL_TEXT.saved
			}
		};
		if (turn?.key === one.key) void tick().then(focusHeading);
	}
	/** Someone can have parked it, or made it active, since it was saved. */
	const isParked = ({ id: goalId, parked }: { id: string; parked: boolean }) =>
		data.plan
			? data.plan.parked.some((one) => one.id.toLowerCase() === goalId.toLowerCase())
			: parked;
	const savedText = (done: { id: string; parked: boolean }) =>
		isParked(done) ? t('The goal is saved as parked.') : t('The goal is saved.');

	/** The names that the first step adds to the goals of the plan. */
	const notInPlan = $derived.by(() => {
		const known = [...(plan?.goals ?? []), ...(plan?.parked ?? []), ...(plan?.leftOut ?? [])];
		return names.flatMap((one) => {
			const done = saved[one.key];
			if (!done) return [one];
			const isKnown = known.some(
				({ id: goalId }) => goalId.toLowerCase() === done.id.toLowerCase()
			);
			return data.plan || isKnown ? [] : [{ ...one, name: done.name, says: savedText(done) }];
		});
	});

	const startOf = ({ kind, name }: NewGoal) => {
		if (kind === 'debt') return { kind: 'debt' as const };
		return kind === 'emergency' ? emergencyStart(emergencyPrice(plan)) : { name };
	};

	/** The answers that are shown beside their form. Each is added before it becomes `form`. */
	const beside = new WeakSet<object>();
	const onanswer = (answer: object) => void beside.add(answer);

	let main: HTMLElement | undefined;
	function focusHeading() {
		// SvelteKit only scrolls the window, and the pages of the app scroll in their <main>.
		main?.closest('main')?.scrollTo(0, 0);
		main?.querySelector<HTMLElement>('.step:not([hidden]) h2')?.focus();
	}
	afterNavigate(({ type }) => {
		if (type !== 'enter') focusHeading();
	});
</script>

<svelte:head>
	<title>{t('Set up goals - Norviq')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content goals-setup">
	<div class="setup" bind:this={main}>
		<header>
			<div class="top">
				{#if step > 1 && !onlyNumbers}
					<button type="button" aria-label={t('Back')} onclick={back}>
						<ChevronLeft class="size-5" aria-hidden="true" />
					</button>
				{/if}
				<h1 id="{id}-title">{turn?.name ?? t('Set up goals')}</h1>
				<a href="/goals">{t('Close')}</a>
			</div>
			{#if count}<p class="count" id="{id}-count">{count}</p>{/if}
			{#if !onlyNumbers}
				<div
					class="bar"
					role="progressbar"
					aria-label={t('Set up goals')}
					aria-valuemin={1}
					aria-valuemax={STEPS}
					aria-valuenow={step}
					aria-valuetext={t('Step %@ of %@', step, STEPS)}
				>
					{#each { length: STEPS }, i}<span class:reached={i < step}></span>{/each}
				</div>
			{/if}
		</header>

		{#if form && 'problem' in form && !beside.has(form)}
			<FormErrorBanner message={form.problem} />
		{/if}
		{#if !plan || (!goals && !setUpBefore)}
			<vigil.ErrorRetry message={t('Could not load your goals.')} />
		{:else}
			{#if !data.plan}
				<div class="before">
					<vigil.ErrorRetry
						title=""
						message={turn && saved[turn.key]
							? t('The new figures could not be loaded.')
							: t('The new figures could not be loaded, so these are from before.')}
					/>
				</div>
			{/if}
			{#if !turn}
				{#key step}
					<div class="step">
						<h2 tabindex="-1">
							{#if step === 1}
								{t('What do you want?')}
							{:else}
								{step === 2 ? t('What do you really have?') : t('Where does the rest go?')}
							{/if}
						</h2>
						{#if step === 1}
							<WantStep
								{plan}
								old={!data.plan}
								earning={earningInterest(goals)}
								limit={data.activeGoalLimit}
								offers={{
									fund:
										!!goals &&
										!goals.some((goal) => goal.goalType === 'emergency_fund') &&
										!names.some((one) => one.kind === 'emergency'),
									debt: !names.some((one) => one.kind === 'debt')
								}}
								names={notInPlan}
								onadd={(kind, name) => (names = [...names, { key: String(++named), kind, name }])}
								onremove={(key) => (names = names.filter((one) => one.key !== key))}
								{onanswer}
								onnext={() => openStep(2)}
							/>
						{:else if step === 2}
							<NumbersStep
								{plan}
								old={!data.plan}
								bind:typed
								currencies={data.currencies}
								{onanswer}
								onsaved={numbersSaved}
							/>
						{:else}
							<RestStep
								{plan}
								old={!data.plan}
								{onanswer}
								onnext={turns.length > 0 ? () => openStep(4) : undefined}
							/>
						{/if}
					</div>
				{/key}
			{/if}
			{#each turns as one (one.key)}
				{@const done = saved[one.key]}
				{#if one.key === turn?.key || reached.includes(one.key)}
					<div class="step" hidden={one.key !== turn?.key}>
						<h2 tabindex="-1" aria-describedby="{id}-title{count ? ` ${id}-count` : ''}">
							{#if done}
								{savedText(done)}
							{:else if one.goal}
								{t('Where does this money live?')}
							{:else}
								{one.added.kind === 'debt'
									? t('What do you owe?')
									: t('What will it cost, and when?')}
							{/if}
						</h2>
						{#if done}
							{#if data.plan}
								<GoalResult id={done.id} parked={isParked(done)} plan={data.plan} />
							{/if}
							{#if isLast(one)}
								<PrimaryButton href="/goals" class="min-h-12">{t('See my plan')}</PrimaryButton>
							{:else}
								<NorviqButton kind="primary" class="min-h-12" onclick={once(() => nextTurn(one))}
									>{t('Continue')}</NorviqButton
								>
							{/if}
						{:else if one.goal}
							<PlaceForm
								goal={one.goal}
								gone={one.gone}
								old={!data.goals}
								day={data.today}
								nextLabel={isLast(one) ? t('See my plan') : t('Continue')}
								onnext={() => nextTurn(one)}
								{onanswer}
								onsaved={() => goalSaved(one, {})}
							/>
						{:else}
							<p>
								{one.added.kind === 'debt'
									? t('Norviq adds the interest, so the date is realistic.')
									: t('A guess is fine. You can change it any time.')}
							</p>
							<GoalForm
								start={startOf(one.added)}
								currency={plan.currency}
								currencies={data.currencies}
								portfolios={data.portfolios}
								today={data.today}
								parkedLimit={data.parkedLimit}
								action="?/create"
								submitLabel={one.added.kind === 'debt' ? t('Add this debt') : t('Add this goal')}
								{onanswer}
								onsaved={(answer) => goalSaved(one, answer)}
							/>
							<button type="button" class="skip" onclick={once(() => nextTurn(one))}
								>{t('Skip this one')}</button
							>
						{/if}
					</div>
				{/if}
			{/each}
		{/if}
	</div>
</div>

<style>
	.setup {
		display: grid;
		gap: var(--space-6);
		max-width: 36rem;
		margin-inline: auto;
	}
	.setup > :global(*),
	.step > :global(*) {
		min-width: 0;
	}
	.top {
		display: grid;
		grid-template-columns: minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr);
		align-items: center;
		min-height: 2.75rem;
	}
	.top > * {
		grid-row: 1;
	}
	h1 {
		grid-column: 2;
		margin: 0;
		overflow-wrap: anywhere;
		text-align: center;
		text-wrap: balance;
		font-size: var(--text-body);
		font-weight: 600;
	}
	.top button,
	.top a {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		color: var(--color-tint);
	}
	.top button {
		grid-column: 1;
		margin-inline-start: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
	}
	.top a {
		grid-column: 3;
		justify-self: end;
		font-size: var(--text-body);
	}
	.top a:hover {
		text-decoration: underline;
	}
	.bar {
		display: flex;
		gap: 0.375rem;
		margin-top: var(--space-3);
	}
	.bar span {
		flex: 1;
		height: 0.25rem;
		border-radius: 0.125rem;
		background: color-mix(in srgb, var(--foreground) 12%, transparent);
	}
	.bar .reached {
		background: var(--foreground);
	}
	.before {
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
	}
	.step {
		display: grid;
		gap: var(--space-6);
	}
	.count {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		text-align: center;
	}
	.step > p {
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
	}
	.skip {
		justify-self: center;
		min-height: 2.75rem;
		padding-inline: var(--space-4);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.skip:hover {
		text-decoration: underline;
	}
	h2 {
		margin: 0;
		font-size: var(--text-title1);
		font-weight: 600;
		line-height: 1.2;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	/* What a step says first belongs to its heading. */
	h2 + :global(p) {
		margin-top: calc(-1 * var(--space-4));
	}
	h2:focus {
		outline: none;
	}
</style>
