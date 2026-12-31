<script lang="ts">
	// One form for savings, invested money and debts, for a new goal and for one that is there.
	import { tick, untrack } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		GOAL_TEXT,
		MAX_NAME,
		offersParking,
		parkedNote,
		percentage,
		problemField,
		yearLater,
		type GoalField
	} from '../goal-form.js';
	import { allocationsOf } from '../plan-input.js';
	import { monthNames } from '../plan-text.js';
	import { createSender, type Answer } from '../sender.svelte.js';
	import type { GoalPlan, PortfolioListSummary } from '../types.js';
	import FormRow from './FormRow.svelte';

	interface Props {
		/** The goal to change. Without one the form is for a new goal. */
		goal?: GoalPlan;
		/** What a new goal starts with. */
		start?: {
			kind?: 'savings' | 'debt';
			name?: string;
			goalType?: string;
			price?: number | null;
			/** Where that price comes from. */
			priceHint?: string;
		};
		/** Of the plan, for a new goal. Null when it is not known. */
		currency: string | null;
		currencies: Option[];
		/** Null when they could not be loaded. */
		portfolios: PortfolioListSummary[] | null;
		/** The day of the server, as 'YYYY-MM-DD'. */
		today: string;
		/** The free limit, when it leaves no room for a new active goal. */
		parkedLimit?: number | null;
		/** 'YYYY-MM': a month to close before the balance of a debt is corrected. */
		closeFirst?: string | null;
		action: string;
		submitLabel: string;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
		/** It is saved, and the page shows it. The place to move the focus. */
		onsaved?: (answer: Answer) => void;
		/** The goal is another one than the form started with. The page says so. */
		onchanged?: () => void;
	}
	let {
		goal,
		start = {},
		currency,
		currencies,
		portfolios,
		today,
		parkedLimit = null,
		closeFirst = null,
		action,
		submitLabel,
		onanswer,
		onsaved,
		onchanged
	}: Props = $props();

	const id = $props.id();
	const cents = (value: number) => Math.round(value * 100) / 100;

	// What the form starts with. After that it belongs to the reader: a page that loads again
	// changes nothing in it but a balance that was not touched.
	const first = untrack(() => {
		const kind = goal ? (goal.kind ?? 'invest') : (start.kind ?? 'savings');
		const allocations = goal ? allocationsOf(goal) : [];
		const [only] = allocations;
		const portfolioId = only?.portfolioListId.toLowerCase();
		return {
			kind,
			allocations,
			/** Without another choice the goal keeps the portfolios it has. */
			keeps:
				allocations.length > 1 ||
				(allocations.length === 1 && !portfolios?.some((list) => list.id === portfolioId)),
			portfolioId,
			share: only?.allocationPercentage
		};
	});
	const isDebt = first.kind === 'debt';

	const amounts = $state(
		untrack(() => {
			const rate = isDebt ? goal?.debtAnnualRate : goal?.expectedAnnualReturn;
			const price = isDebt ? goal?.debtBalance : goal?.targetAmount;
			return {
				targetAmount: price == null ? (start.price ?? null) : cents(price),
				startingCapital: goal?.startingCapital ?? 0,
				savedToday: null as number | null,
				// Only a debt has to have a rate, and an invested goal has a return, not a rate.
				interest: first.kind === 'invest' || rate == null ? (isDebt ? null : 0) : percentage(rate),
				debtMinimumPayment: goal?.debtMinimumPayment ?? null,
				allocationPercentage: first.keeps ? 100 : (first.share ?? 100),
				monthlyContribution: goal?.monthlyContribution ?? null
			};
		})
	);
	let kind = $state(first.kind);
	let name = $state(untrack(() => goal?.name ?? start.name ?? ''));
	let inCurrency = $state(untrack(() => goal?.baseCurrency ?? currency ?? ''));
	let date = $state(untrack(() => goal?.targetDate.slice(0, 10) ?? yearLater(today)));
	let portfolioId = $state(first.keeps ? '' : (first.portfolioId ?? ''));
	let risk = $state(untrack(() => goal?.riskProfile ?? 'moderate'));
	/** An estimate that was not touched must not go back: it would count as a correction. */
	let shownBalance = $state(amounts.targetAmount);
	let sentBalance: number | null = null;
	$effect.pre(() => {
		if (!isDebt || goal?.debtBalance == null) return;
		const loaded = cents(goal.debtBalance);
		untrack(() => {
			if (amounts.targetAmount === shownBalance) amounts.targetAmount = loaded;
			shownBalance = loaded;
		});
	});

	const startCurrency = untrack(() => inCurrency);
	/** The reader chose the currency of a new goal. */
	let chosen = false;
	const asksInvested = $derived(kind === 'invest' && (!!portfolios?.length || first.keeps));
	/** An amount of the other kind is kept, but not shown. */
	const isAsked = (key: string) =>
		key === 'monthlyContribution'
			? asksInvested
			: key !== 'startingCapital' || asksInvested || kind === 'savings';
	/** The currency of each amount that was typed. */
	let typedIn = $state.raw<Record<string, string>>({});
	/** The plan moved to another currency. The amounts are not in it until the reader says so. */
	const unsure = $derived(
		!goal && Object.entries(typedIn).some(([key, code]) => isAsked(key) && code !== inCurrency)
	);
	const firstCurrencies = untrack(() => currencies);
	/** The list has the currency of a goal or a plan only when that one loaded. */
	const offered = $derived.by(() => {
		const own = new Set([goal ? startCurrency : '', inCurrency]);
		const missing = [...own].filter(
			(code) => code !== '' && !currencies.some(({ value }) => value === code)
		);
		return [
			...missing.map(
				(code) =>
					firstCurrencies.find(({ value }) => value === code) ?? { value: code, label: code }
			),
			...currencies
		];
	});
	/** What the plan gave a new goal to start with. */
	let given = untrack(() => start.price ?? null);
	$effect.pre(() => {
		const price = start.price ?? null;
		const now = currency;
		if (goal || now === null || startCurrency === '') return;
		untrack(() => {
			const untouched = amounts.targetAmount === given;
			const moves = !chosen && inCurrency !== now;
			if (moves) inCurrency = now;
			if (inCurrency !== now || (price === null && !moves)) return;
			if (untouched) amounts.targetAmount = price;
			given = price;
		});
	});
	/** Says it of the amounts that are shown. */
	const allIn = (code: string) =>
		(typedIn = Object.fromEntries(
			Object.entries(typedIn).map(([key, was]) => [key, isAsked(key) ? code : was])
		));
	function choose(code: string) {
		inCurrency = code;
		chosen = true;
		allIn(code);
	}
	function typedAmount(key: string, text: string) {
		const { [key]: _, ...others } = typedIn;
		typedIn = text === '' ? others : { ...others, [key]: inCurrency };
	}
	/** The goal has another currency than the form started with, and none was chosen here. */
	export const currencyMoved = () =>
		inCurrency === startCurrency && !!goal && goal.baseCurrency !== startCurrency;

	const passed = $derived(!!goal && date !== '' && date <= today);
	const noCurrency = untrack(() => inCurrency === '');

	const sender = createSender(
		(answer) => onanswer(answer),
		untrack(() => (goal ? GOAL_TEXT.unsure : GOAL_TEXT.unknown))
	);
	let form: HTMLFormElement;
	let alert: HTMLElement | undefined = $state();

	const asksShare = $derived(!!portfolios?.length && (portfolioId !== '' || !first.keeps));
	/** The field of the problem, null when it is not on the page. */
	const wrong = $derived.by((): GoalField | null => {
		const about = problemField(sender.problem);
		if (about === 'portfolioId' && !portfolios?.length) return null;
		return about === 'allocationPercentage' && !asksShare ? null : about;
	});
	/** The ids of the numbers that the browser cannot read. It would send them as nothing. */
	let unread = $state<string[]>([]);
	const problemOf = (field: GoalField) => (wrong === field ? tLabel(sender.problem) : '');
	const forget = (field: string) => (unread = unread.filter((other) => other !== field));

	/** That the goal may be saved stays true until the next answer. */
	function clearProblem() {
		if (sender.problem !== GOAL_TEXT.unknown && sender.problem !== GOAL_TEXT.unsure) sender.clear();
	}
	/** What was wrong with a field is not true of its new value. */
	function changed({ target }: Event) {
		if (!(target instanceof HTMLElement) || !target.hasAttribute('aria-invalid')) return;
		if (unread.includes(target.id)) forget(target.id);
		else clearProblem();
	}

	const toField = () => form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
	const send = sender.submit({
		answered: () => (shownBalance = sentBalance),
		settled: (answer) => onsaved?.(answer),
		refused: () => {
			if (sender.problem === GOAL_TEXT.changed) {
				sender.clear();
				return onchanged?.();
			}
			void tick().then(() => {
				if (wrong) toField();
				// The button that was pressed can be gone.
				else if (document.activeElement === document.body) alert?.focus();
			});
		}
	});
	const submit: SubmitFunction = (input) => {
		if (unsure && !sender.busy) {
			input.cancel();
			allIn(inCurrency);
			return;
		}
		if (!sender.busy)
			unread = [...form.querySelectorAll('input')]
				.filter((field) => field.type === 'number' && field.validity.badInput)
				.map((field) => field.id);
		if (unread.length === 0) {
			if (!sender.busy) sentBalance = amounts.targetAmount;
			return send(input);
		}
		input.cancel();
		if (!offersParking(sender.problem)) clearProblem();
		void tick().then(toField);
	};
</script>

{#snippet number(
	key: keyof typeof amounts,
	label: string,
	more: {
		unit?: string;
		hint?: string;
		field?: GoalField;
		posted?: string;
		about?: string;
	} = {}
)}
	{@const field = more.field ?? (key as GoalField)}
	<FormRow
		id="{id}-{key}"
		{label}
		unit={more.unit ?? inCurrency}
		hint={more.hint}
		more={more.about}
		problem={unread.includes(`${id}-${key}`) ? tLabel(GOAL_TEXT.unread) : problemOf(field)}
	>
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="number"
				name={(more.posted ?? field) || undefined}
				min="0"
				step="0.01"
				inputmode="decimal"
				bind:value={amounts[key]}
				oninput={({ currentTarget }) => {
					if (key !== 'interest' && key !== 'allocationPercentage')
						typedAmount(key, currentTarget.value);
				}}
				{@attach (input) => () => forget(input.id)}
			/>
		{/snippet}
	</FormRow>
{/snippet}

<form bind:this={form} method="POST" {action} novalidate use:enhance={submit} oninput={changed}>
	{#if parkedLimit !== null && !goal}<p>{tLabel(parkedNote(parkedLimit))}</p>{/if}
	{#if goal}
		<input type="hidden" name="startedAs" value={first.kind} />
		<input type="hidden" name="startedIn" value={startCurrency} />
	{:else}
		<input type="hidden" name="goalType" value={start.goalType ?? 'custom'} />
	{/if}

	<FormRow id="{id}-name" label={t('Name')} problem={problemOf('name')}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				name="name"
				maxlength={MAX_NAME}
				autocomplete="off"
				bind:value={name}
			/>
		{/snippet}
	</FormRow>

	{#if !isDebt}
		{@render number('targetAmount', t('Price'), {
			// It is about that price in that currency only.
			hint: amounts.targetAmount === start.price && inCurrency === currency ? start.priceHint : ''
		})}
	{:else if !goal}
		{@render number('targetAmount', t('Balance'))}
	{:else}
		{@render number('targetAmount', t('Balance'), {
			hint: t('An estimate since the last balance you gave.'),
			posted: amounts.targetAmount === shownBalance ? '' : 'debtBalance',
			about: closeFirst ? `${id}-close` : ''
		})}
		{#if closeFirst}
			{@const month = monthNames([closeFirst])}
			<p class="small">
				<span id="{id}-close"
					>{t('Already paid this month? Close %@ first, then correct the balance.', month)}</span
				>
				<a href="/goals">{t('Close %@', month)}</a>
			</p>
		{/if}
	{/if}

	{#if isDebt}
		{@render number('interest', t('Interest, a year'), { unit: '%' })}
		{@render number('debtMinimumPayment', t('Smallest payment allowed'), {
			hint: t('Already in your monthly spending, so it is not counted twice.')
		})}
	{:else if kind === 'savings' && first.kind === 'invest'}
		{@render number('savedToday', t('How much is saved today?'), { field: 'startingCapital' })}
	{:else if kind === 'savings'}
		{@render number(
			'startingCapital',
			goal ? t('Saved at the start') : t('Saved so far'),
			goal ? { hint: t('Money you logged comes on top of this.') } : {}
		)}
	{/if}

	<FormRow id="{id}-currency" label={t('Currency')} problem={problemOf('baseCurrency')}>
		{#snippet control(attributes)}
			<select {...attributes} name="baseCurrency" bind:value={() => inCurrency, choose}>
				{#if noCurrency}<option value="">{t('Choose a currency')}</option>{/if}
				{#each offered as { value, label } (value)}<option {value}>{label}</option>{/each}
			</select>
		{/snippet}
	</FormRow>

	<FormRow
		id="{id}-date"
		label={isDebt ? t('Clear it by') : t('By')}
		hint={passed
			? t("This goal's date has passed. Choose a new date first.")
			: goal || isDebt
				? ''
				: t('Not sure? A year from now is a good start.')}
		problem={problemOf('targetDate')}
	>
		{#snippet control(attributes)}
			<input {...attributes} type="date" name="targetDate" bind:value={date} />
		{/snippet}
	</FormRow>

	{#if isDebt}
		<input type="hidden" name="kind" value="debt" />
	{:else}
		<!-- What was sent decides which fields the answer can be about. -->
		<fieldset disabled={sender.busy} aria-describedby="{id}-place">
			<legend>{t('Where will the money live?')}</legend>
			<div class="segmented-control">
				{#each [{ value: 'savings' as const, label: t('Savings') }, { value: 'invest' as const, label: t('Invested') }] as { value, label } (value)}
					<label class={['segmented-link', kind === value && 'segmented-link-active']}>
						<input
							class="sr-only"
							type="radio"
							name="kind"
							{value}
							bind:group={kind}
							onchange={clearProblem}
						/>
						{label}
					</label>
				{/each}
			</div>
			<p class="small" id="{id}-place">
				{t(
					'Savings fits a date less than five years away. To invest for a goal, link a portfolio.'
				)}
			</p>
		</fieldset>
	{/if}

	{#if kind === 'savings'}
		{@render number('interest', t('Interest, a year'), {
			unit: '%',
			hint: t('Leave it at 0 when the account pays none.')
		})}
	{:else if kind === 'invest'}
		{#if first.keeps}
			<ul>
				{#each first.allocations as part (part.id)}
					<li>
						{portfolios
							? (portfolios.find((list) => list.id === part.portfolioListId.toLowerCase())?.name ??
								t('A portfolio not in your list'))
							: t('Portfolio')}, {part.allocationPercentage}%
					</li>
				{/each}
			</ul>
		{/if}
		{#if portfolios?.length}
			<FormRow id="{id}-portfolio" label={t('Portfolio')} problem={problemOf('portfolioId')}>
				{#snippet control(attributes)}
					<select {...attributes} name="portfolioId" bind:value={portfolioId}>
						<option value=""
							>{first.keeps ? t('Keep these portfolios') : t('Choose a portfolio')}</option
						>
						{#each portfolios as list (list.id)}<option value={list.id}>{list.name}</option>{/each}
					</select>
				{/snippet}
			</FormRow>
			{#if asksShare}
				{@render number('allocationPercentage', t('Portfolio share (%)'), { unit: '' })}
			{/if}
		{:else}
			<input type="hidden" name="portfolioId" value="" />
			<p class="small">
				{#if portfolios}
					{t('To invest for a goal you need a portfolio, and you have none yet.')}
					<a href="/portfolios">{t('Create a portfolio')}</a>
				{:else}
					{t('Your portfolios could not be loaded. Load the page again to choose one.')}
				{/if}
			</p>
		{/if}
		{#if asksInvested}
			<FormRow id="{id}-risk" label={t('Risk profile')} problem={problemOf('riskProfile')}>
				{#snippet control(attributes)}
					<select {...attributes} name="riskProfile" bind:value={risk}>
						<option value="conservative">{t('Conservative (4%)')}</option>
						<option value="moderate">{t('Moderate (6%)')}</option>
						<option value="aggressive">{t('Aggressive (8%)')}</option>
					</select>
				{/snippet}
			</FormRow>
			{@render number('monthlyContribution', t('Monthly contribution'))}
			{@render number('startingCapital', t('Starting capital'), {
				hint: t(
					'The goal is worth its share of the portfolio. While the portfolio is empty, this amount counts instead. The planned line starts here.'
				)
			})}
		{/if}
	{/if}

	{#if sender.problem && !wrong}
		<div class="problem" role="alert" tabindex="-1" bind:this={alert}>
			{tLabel(sender.problem)}
			{#if sender.problem === GOAL_TEXT.unknown}
				<a href="/goals" target="_blank" rel="noopener">{t('See your goals in a new tab')}</a>
			{/if}
		</div>
	{/if}
	{#if unsure}
		<p role="status">{t('What you typed is not converted. Is it in %@?', inCurrency)}</p>
	{/if}
	<NorviqButton
		kind="primary"
		submit
		class="min-h-12"
		name={goal ? undefined : 'status'}
		value={parkedLimit === null ? 'active' : 'paused'}
		aria-disabled={sender.busy}
		>{unsure ? t('Yes, it is in %@', inCurrency) : submitLabel}</NorviqButton
	>
	{#if offersParking(sender.problem) && !unsure}
		<!-- Not before the main button: Enter in a field presses the first one. -->
		<NorviqButton kind="secondary" submit class="min-h-12" name="status" value="paused"
			>{t('Save it as parked')}</NorviqButton
		>
	{/if}
</form>

<style>
	form {
		display: grid;
		gap: var(--space-4);
		max-width: 36rem;
		font-size: var(--text-subhead);
	}
	form > :global(*) {
		min-width: 0;
	}
	p {
		margin: 0;
	}
	.small {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		margin-bottom: var(--space-2);
		padding: 0;
		font-weight: 600;
	}
	.segmented-control {
		display: flex;
	}
	.segmented-link {
		position: relative;
		min-height: 2.75rem;
		cursor: pointer;
	}
	.segmented-link:has(:focus-visible) {
		outline: 2px solid var(--color-tint);
		outline-offset: 1px;
	}
	fieldset p {
		margin-top: var(--space-2);
	}
	ul {
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		padding-block: var(--space-2);
		border-bottom: 1px solid var(--hairline);
		overflow-wrap: anywhere;
	}
	a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		color: var(--foreground);
		font-weight: 600;
		text-decoration: underline;
	}
	.problem {
		display: grid;
		justify-items: start;
		gap: var(--space-2);
		color: var(--color-loss);
	}
	.problem:focus {
		outline: none;
	}
</style>
