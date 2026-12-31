<script lang="ts">
	// Set-up: a guess, what came in and what was spent. What is left is the server's answer.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT } from '../../goal-form.js';
	import { askedMonths, storedNumbers, typedSettings, type TypedNumbers } from '../../numbers.js';
	import { shownFigures } from '../../plan-state.js';
	import { amount, monthNames } from '../../plan-text.js';
	import type { MoneyPlan } from '../../plan-types.js';
	import { createPreview, sendPreview } from '../../preview.svelte.js';
	import { createSender, type Answer } from '../../sender.svelte.js';
	import FormRow from '../FormRow.svelte';

	interface Props {
		/** As saved. */
		plan: MoneyPlan;
		/** The page keeps it, for when the reader comes back. */
		typed: TypedNumbers;
		currencies: Option[];
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is saved, and the page shows it. */
		onsaved: (answer: Answer) => void;
	}
	let { plan, typed = $bindable(), currencies, onanswer, onsaved }: Props = $props();

	type Key = 'guess' | 'income' | 'spending';
	const KEYS: Key[] = ['guess', 'income', 'spending'];
	const MAX_AMOUNT = 1_000_000_000_000;

	const id = $props.id();
	const preview = createPreview(sendPreview);
	const sender = createSender((answer) => onanswer(answer), GOAL_TEXT.numbersUnsure);
	let form: HTMLFormElement;

	const currency = $derived(typed.currency ?? plan.currency);
	/** The plan in that currency, for the fields that were not touched. */
	const source = $derived.by(() => {
		if (currency === plan.currency) return plan;
		return preview.plan?.currency === currency ? preview.plan : null;
	});
	const months = $derived(typed.months ?? askedMonths(source ?? plan));
	const stored = $derived(source && storedNumbers(source, months));
	const value = (key: Key) => {
		const own = typed[key];
		return own === undefined ? (stored?.[key] ?? null) : own;
	};

	/** The numbers that the browser cannot read. It gives them as nothing. */
	let unread = $state<Key[]>([]);
	const problemOf = (key: Key) => {
		if (unread.includes(key)) return GOAL_TEXT.unread;
		const number = value(key);
		return number !== null && (number < 0 || number > MAX_AMOUNT)
			? 'The amount is out of range'
			: '';
	};
	const wrong = $derived(KEYS.filter((key) => problemOf(key) !== ''));
	/** What is wrong is said once it was sent, not while it is typed. */
	let told = $state<Key[]>([]);

	const touched = $derived(
		typed.currency !== undefined || KEYS.some((key) => typed[key] !== undefined)
	);
	/** The preview keeps what is stored for an empty field, and a save clears it. */
	const clears = $derived(
		(typed.income === null && plan.realNumber.incomeSource === 'entered') ||
			(typed.spending === null && plan.realNumber.spendingSource === 'entered')
	);
	const figures = $derived(touched ? (preview.plan ?? plan) : plan);
	const shown = $derived(shownFigures(figures));
	/** The figures are about what is in the fields now. */
	const sure = $derived(
		!touched ||
			(preview.plan !== null &&
				!preview.busy &&
				preview.problem === '' &&
				!clears &&
				wrong.length === 0)
	);
	const cash = (whole: number) => amount(whole, figures.currency, figures.approximate);
	const compared = $derived.by(() => {
		if (shown.guessOff === null || typed.guess === null) return '';
		if (shown.guessOff === 0) return t('Just what you guessed');
		return shown.guessOff < 0
			? t('%@ less than you guessed', cash(-shown.guessOff))
			: t('%@ more than you guessed', cash(shown.guessOff));
	});
	const missing = $derived.by(() => {
		const income = figures.needs.includes('income');
		if (income && figures.needs.includes('spending'))
			return t('Enter what came in and what you spent to see what you really have.');
		return income
			? t('Enter what came in to see what you really have.')
			: t('Enter what you spent to see what you really have.');
	});

	const intro = $derived.by(() => {
		const used = (source ?? plan).realNumber.monthsUsed;
		if (months === 12)
			return t('First a guess, then the last 12 months. Most people guess too high.');
		return months === 1
			? t('First a guess, then a normal month. Most people guess too high.')
			: t(
					'First a guess, then the months in your spending log: %@. Most people guess too high.',
					monthNames(used)
				);
	});
	const incomeHint = $derived.by(() => {
		if (source?.realNumber.incomeSource !== 'budget') return '';
		if (typed.income === null) return t('Left empty, the salary in your budget counts.');
		return typed.income === undefined
			? t(
					'Taken from the salary in your budget. That is what you planned, so change it if less came in.'
				)
			: '';
	});
	const spendingHint = $derived.by(() => {
		if (source?.realNumber.spendingSource !== 'recorded') return '';
		if (typed.spending === null) return t('Left empty, your spending log counts.');
		return typed.spending === undefined
			? t(
					'From your spending log, %@ of 12 months. Your share only, without money you set aside for the future.',
					source.realNumber.monthsUsed.length
				)
			: '';
	});

	/** Another currency was chosen than the plan takes. */
	let moved = $state(false);
	const problem = $derived(moved ? GOAL_TEXT.ownCurrency : sender.problem);
	const aboutCurrency = $derived(problem === GOAL_TEXT.ownCurrency && !plan.isSetUp);
	const ownCurrency = () => (typed = { ...typed, currency: undefined });

	function set(key: Key, number: number | null) {
		// Back at what is stored, it is not a change.
		const same = source === plan && number === storedNumbers(plan, months)[key];
		const next = { ...typed, [key]: same ? undefined : number };
		const totals = next.income !== undefined || next.spending !== undefined;
		typed = { ...next, months: totals ? months : undefined };
	}

	function ask() {
		if (!touched) return preview.stop();
		if (wrong.length > 0 || clears) return;
		preview.ask({ settings: { currency, ...typedSettings(typed, months) } });
	}

	function changed() {
		unread = KEYS.filter(
			(key) => form.querySelector<HTMLInputElement>(`[id="${id}-${key}"]`)?.validity.badInput
		);
		told = told.filter((key) => wrong.includes(key));
		sender.clear();
		moved = false;
		ask();
	}

	// The figures of before are not about another plan.
	$effect(() => {
		void plan;
		untrack(ask);
	});
	$effect(() => () => preview.stop());
	$effect(() => {
		if (preview.problem !== 'changed') return;
		untrack(() => {
			preview.stop();
			ownCurrency();
			moved = true;
		});
		void invalidateAll();
	});

	const send = sender.submit({
		settled: (answer) => onsaved(answer),
		refused: () => {
			if (sender.problem === GOAL_TEXT.ownCurrency) ownCurrency();
		}
	});
	const submit: SubmitFunction = (input) => {
		if (sender.busy) return send(input);
		moved = false;
		told = wrong;
		if (wrong.length > 0) {
			input.cancel();
			void tick().then(() => form.querySelector<HTMLElement>('[aria-invalid]')?.focus());
			return;
		}
		// Not in hidden fields: a form that is sent before the page is ready must not save them.
		const income = source?.realNumber.monthlyIncome;
		const fields = {
			// The one that is shown is confirmed as it is stored.
			...(income != null && { monthlyIncome: income }),
			...typedSettings(typed, months)
		};
		input.formData.set('currency', currency);
		for (const [name, number] of Object.entries(fields))
			input.formData.set(name, String(number ?? ''));
		return send(input);
	};
</script>

{#snippet number(key: Key, label: string, hint = '')}
	<FormRow
		id="{id}-{key}"
		{label}
		unit={currency}
		{hint}
		problem={told.includes(key) ? tLabel(problemOf(key)) : ''}
	>
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="number"
				min="0"
				step="0.01"
				inputmode="decimal"
				autocomplete="off"
				bind:value={() => value(key), (typedValue) => set(key, typedValue ?? null)}
			/>
		{/snippet}
	</FormRow>
{/snippet}

<p class="intro">{intro}</p>
<form
	bind:this={form}
	method="POST"
	action="?/numbers"
	novalidate
	use:enhance={submit}
	oninput={changed}
>
	{@render number('guess', t('Your guess, each month'))}
	{@render number(
		'income',
		months === 1 ? t('Money in, after tax, a month') : t('Money in, after tax, %@ months', months),
		incomeHint
	)}
	{@render number(
		'spending',
		months === 1 ? t('What you spend, a month') : t('What you spent, %@ months', months),
		spendingHint
	)}
	{#if !plan.isSetUp}
		<FormRow
			id="{id}-currency"
			label={t('Currency')}
			problem={aboutCurrency ? tLabel(problem) : ''}
		>
			{#snippet control(attributes)}
				<select
					{...attributes}
					bind:value={
						() => currency,
						(next) => (typed = { ...typed, currency: next === plan.currency ? undefined : next })
					}
					onchange={changed}
				>
					{#each currencies as option (option.value)}
						<option value={option.value}>{option.label}</option>
					{/each}
				</select>
			{/snippet}
		</FormRow>
	{/if}

	<div class="result" class:busy={preview.busy} aria-live="polite" aria-atomic="true">
		{#if wrong.length > 0}
			<!-- Nothing is known about a number that cannot be read. -->
		{:else if clears}
			<p>{t('An empty field clears what you entered before. Save to see what you have then.')}</p>
		{:else if preview.problem === 'session'}
			<p>
				{t('Your session expired. Sign in and try again.')}
				<a href="/login?next=%2Fgoals%2Fsetup%3Fstep%3D2">{t('Sign in')}</a>
			</p>
		{:else if preview.problem}
			<p>{t('Could not work that out. You can still save your numbers.')}</p>
		{:else if shown.real === null}
			<p>{missing}</p>
		{:else}
			{#if shown.real > 0}
				<p class="muted">{t('You really have')}</p>
				<p class="figure"><strong>{cash(shown.real)}</strong> {t('a month')}</p>
			{:else}
				<p class="figure words">
					{shown.real === 0
						? t('Nothing left for goals each month')
						: t('%@ a month short of zero', cash(-shown.real))}
				</p>
			{/if}
			{#if compared}
				<p class="compared" class:less={(shown.guessOff ?? 0) < 0}>{compared}</p>
			{/if}
			{#if Math.round(figures.realNumber.yearlyCostsNotInSpending ?? 0) > 0}
				<p class="muted">
					{t(
						'This counts %@ a month of yearly costs that are not in your spending.',
						cash(figures.realNumber.yearlyCostsNotInSpending ?? 0)
					)}
				</p>
			{/if}
			{#if shown.extra > 0}
				<p class="muted">
					{t(
						'You add %@ a month on top. That makes %@ a month for your goals.',
						amount(shown.extra, figures.currency),
						cash(shown.total ?? 0)
					)}
				</p>
			{/if}
		{/if}
	</div>

	{#if problem && !aboutCurrency}
		<p class="problem" role="alert">{tLabel(problem)}</p>
	{/if}
	<NorviqButton kind="primary" submit class="min-h-12" aria-disabled={sender.busy}>
		{sure && shown.real !== null && shown.real > 0 ? t('Use %@', cash(shown.real)) : t('Save')}
	</NorviqButton>
</form>

<style>
	p {
		margin: 0;
	}
	.intro,
	.muted {
		color: var(--muted-foreground);
	}
	form {
		display: grid;
		gap: var(--space-4);
		font-size: var(--text-subhead);
	}
	form > :global(*) {
		min-width: 0;
	}
	/* Keeps its room, so that the button stays put while the figures change. */
	.result {
		display: grid;
		align-content: start;
		gap: var(--space-1);
		min-height: 7.5rem;
		padding-top: var(--space-6);
		border-top: 1px solid var(--hairline);
		transition: opacity var(--motion-fast) var(--ease-standard);
	}
	.busy {
		opacity: 0.6;
	}
	.figure {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
		font-size: var(--text-body);
		font-variant-numeric: tabular-nums;
	}
	.figure strong,
	.words {
		font-size: var(--text-display);
		font-weight: 600;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}
	.words,
	.less {
		color: var(--color-warning);
	}
	.compared {
		font-weight: 600;
	}
	.problem {
		color: var(--color-loss);
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-weight: 600;
		text-decoration: underline;
	}
</style>
