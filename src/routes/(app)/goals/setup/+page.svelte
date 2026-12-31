<script lang="ts">
	// Setting up a money plan, one step at a time. The step is in the address, so the browser's Back
	// button works and a reload stays where it was.
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import { untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { FormErrorBanner } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import NumbersStep from '#lib/features/dashboard/goals/components/setup/NumbersStep.svelte';
	import RestStep from '#lib/features/dashboard/goals/components/setup/RestStep.svelte';
	import { hasRest, type TypedNumbers } from '#lib/features/dashboard/goals/numbers.js';
	import type { MoneyPlan } from '#lib/features/dashboard/goals/plan-types.js';
	import type { Answer } from '#lib/features/dashboard/goals/sender.svelte.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** In their order, by their number in the address. */
	const STEPS = [2, 3];

	let last: typeof data.plan = null;
	/** The last plan that loaded: a form keeps its place and its warning when the next one does not. */
	const plan = $derived((last = data.plan ?? last));

	const asked = $derived(Number(page.url.searchParams.get('step')));
	const skipsRest = $derived(plan !== null && !hasRest(plan));
	const step = $derived(STEPS.includes(asked) && !(asked === 3 && skipsRest) ? asked : STEPS[0]);
	const at = $derived(STEPS.indexOf(step));

	/** Of the first plan that loaded: the first save sets a plan up. */
	let setUpBefore = $state(untrack(() => data.plan?.isSetUp));
	$effect.pre(() => {
		setUpBefore ??= data.plan?.isSetUp;
	});
	/** Someone who only came from the goals to correct the numbers. */
	const onlyNumbers = $derived(
		step === 2 && page.url.searchParams.get('from') === 'goals' && setUpBefore === true
	);

	let typed = $state.raw<TypedNumbers>({});

	const address = (to: number) => `/goals/setup?step=${to}`;
	const open = (to: number) => goto(address(to), { state: { fromStep: true } });
	function back() {
		if (page.state.fromStep) history.back();
		else void goto(address(STEPS[at - 1]), { replaceState: true });
	}

	function numbersSaved(answer: Answer) {
		if (onlyNumbers) void goto(`/goals?notice=${encodeURIComponent(String(answer.done))}`);
		else if (hasRest(answer.plan as MoneyPlan)) void open(3);
		else void goto('/goals');
	}

	/** The answers that are shown beside their form. Each is added before it becomes `form`. */
	const beside = new WeakSet<object>();
	const onanswer = (answer: object) => void beside.add(answer);

	let heading: HTMLElement | undefined = $state();
	afterNavigate(({ type }) => {
		if (type !== 'enter') heading?.focus();
	});
</script>

<svelte:head>
	<title>{t('Set up goals - Norviq')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content goals-setup">
	<div class="setup">
		<header>
			<div class="top">
				{#if at > 0}
					<button type="button" aria-label={t('Back')} onclick={back}>
						<ChevronLeft class="size-5" aria-hidden="true" />
					</button>
				{/if}
				<h1>{t('Set up goals')}</h1>
				<a href="/goals">{t('Close')}</a>
			</div>
			{#if !onlyNumbers}
				<div
					class="bar"
					role="progressbar"
					aria-label={t('Set up goals')}
					aria-valuemin={1}
					aria-valuemax={STEPS.length}
					aria-valuenow={at + 1}
					aria-valuetext={t('Step %@ of %@', at + 1, STEPS.length)}
				>
					{#each STEPS as one, i (one)}<span class:reached={i <= at}></span>{/each}
				</div>
			{/if}
		</header>

		{#if form && 'problem' in form && !beside.has(form)}
			<FormErrorBanner message={form.problem} />
		{/if}
		{#if !plan}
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
			{#key step}
				<div class="step">
					<h2 tabindex="-1" bind:this={heading}>
						{step === 2 ? t('What do you really have?') : t('Where does the rest go?')}
					</h2>
					{#if step === 2}
						<NumbersStep
							{plan}
							old={!data.plan}
							bind:typed
							currencies={data.currencies}
							{onanswer}
							onsaved={numbersSaved}
						/>
					{:else}
						<RestStep {plan} old={!data.plan} {onanswer} />
					{/if}
				</div>
			{/key}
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
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		min-height: 2.75rem;
	}
	.top > * {
		grid-row: 1;
	}
	h1 {
		grid-column: 2;
		margin: 0;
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
