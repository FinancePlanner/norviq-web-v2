<script lang="ts">
	// Three dials that show a changed plan before it is saved. Every figure that follows from a
	// change is the server's: a dial only knows its own value.
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { GOAL_TEXT } from '../goal-form.js';
	import { submitPlan } from '../plan-form.js';
	import {
		addMonths,
		dialGoal,
		dialMarks,
		dialRanges,
		lastDay,
		markAt,
		monthLabel,
		monthsBetween,
		needsNewDate,
		planMonth,
		planState
	} from '../plan-state.js';
	import { amount, answerHeading } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';
	import type { Preview } from '../preview.svelte.js';
	import Dial from './Dial.svelte';

	interface Props {
		/** As saved. */
		plan: MoneyPlan;
		preview: Preview;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
	}
	let { plan, preview, onanswer }: Props = $props();

	/** The dials that were moved. The months count from the month of the plan. */
	interface Touched {
		extra?: number;
		price?: number;
		months?: number;
	}
	let touched = $state.raw<Touched>({});
	let picked = $state('');
	let saving = $state(false);
	/** The goal of a try that may be saved: no answer came, and the plan is on its way. */
	let unsure: string | null = null;
	/** What is said when no answer came: that nobody knows, or that the new plan has it all. */
	let problem = $state('');
	let isSaved = $state(false);
	/** A try was sent, and no plan came since that tells whether it is saved. */
	let unknown = $state(false);
	let dials: HTMLElement | undefined = $state();
	let bar: HTMLElement | undefined = $state();

	const id = $props.id();
	const unfinished = $derived(plan.goals.filter((goal) => !goal.complete));
	const goal = $derived(unfinished.find((g) => g.id === picked) ?? dialGoal(plan));
	const ranges = $derived(goal && dialRanges(plan, goal));
	const marks = $derived(goal && dialMarks(preview.plan ?? plan, goal.id));
	const markedMonths = $derived(marks?.month ? monthsBetween(planMonth(plan), marks.month) : null);
	const trying = $derived(Object.keys(touched).length > 0);
	/** Without a try, the dials may be at a plan from before the last one. Loading it from here would
	    leave the page when there is still no connection. */
	const said = $derived(
		problem ||
			(unknown && !trying && !saving
				? 'Something went wrong. Load the page again to see what was saved.'
				: '')
	);
	/** The last figures are not about where the dials are now. */
	const stale = $derived(preview.busy || preview.problem !== '');
	const needsDate = $derived(!!goal && needsNewDate(plan, goal) && touched.months === undefined);
	const marked = $derived(
		!!ranges &&
			(markAt(ranges.money, marks?.extra ?? null) !== null ||
				(ranges.price !== null && markAt(ranges.price, marks?.price ?? null) !== null) ||
				markAt(ranges.date, markedMonths) !== null)
	);
	const result = $derived(
		preview.plan && !stale ? `${answerHeading(preview.plan, planState(preview.plan))}. ` : ''
	);

	const monthAt = (months: number) => addMonths(planMonth(plan), months);
	const cash = (value: number) => amount(value, plan.currency, plan.approximate);

	function set(next: Touched) {
		problem = '';
		isSaved = false;
		if (!goal || !ranges) return;
		const { extra, price, months } = next;
		touched = {
			...(extra !== undefined && extra !== ranges.money.value && { extra }),
			...(price !== undefined && price !== ranges.price?.value && { price }),
			...(months !== undefined && months !== ranges.date.value && { months })
		};
		if (!trying) return preview.stop();
		preview.ask({
			settings: touched.extra === undefined ? undefined : { extraPerMonth: touched.extra },
			goals:
				touched.price === undefined && touched.months === undefined
					? undefined
					: [
							{
								id: goal.id,
								targetAmount: touched.price,
								targetDate:
									touched.months === undefined ? undefined : lastDay(monthAt(touched.months))
							}
						]
		});
	}

	/** A try is about one goal: another one starts at its saved price and date. */
	function pick(next: string) {
		const { extra, price, months } = touched;
		picked = next;
		if (price !== undefined || months !== undefined) set({ extra });
	}

	function end() {
		const hadFocus = bar?.contains(document.activeElement);
		touched = {};
		saving = false;
		problem = '';
		isSaved = false;
		preview.stop();
		// The buttons go away.
		if (hadFocus) focusDial();
	}

	/** Once it can move again. */
	const focusDial = () => void tick().then(() => dials?.querySelector('input')?.focus());

	/** Save itself keeps the focus, so it is only marked as disabled. */
	const save: SubmitFunction = async (input) => {
		if (saving) return input.cancel();
		saving = true;
		problem = '';
		const sent = touched;
		const before = plan;
		const after = await submitPlan(input);
		return async (options) => {
			const { result: got } = options;
			const hadFocus = bar?.contains(document.activeElement);
			const noAnswer = got.type === 'error';
			let lost = noAnswer ? GOAL_TEXT.changeUnsure : '';
			if (goal && got.type === 'failure' && got.status === 502 && got.data) {
				lost = String(got.data.problem);
				onanswer(got.data);
				picked = unsure = goal.id;
			}
			try {
				// SvelteKit would show its error page, and the try would be gone.
				await after?.(noAnswer ? { ...options, update: async () => {} } : options);
			} finally {
				saving = false;
				unsure = null;
			}
			if (lost) {
				unknown = plan === before;
				isSaved = !trying && goal?.id === picked;
				if (!isSaved) problem = lost;
				if (hadFocus && !trying) focusDial();
				return;
			}
			if (got.type !== 'success') return;
			// A new plan has ended the try already, unless it did not load.
			if (touched === sent) end();
			// SvelteKit takes the focus away after a success.
			if (hadFocus) focusDial();
		};
	};

	/** Tries what the new plan does not have yet. A price and a date are not for another goal. */
	function goOn() {
		if (!goal || !ranges) return end();
		set(goal.id === unsure ? touched : { extra: touched.extra });
	}

	// A try belongs to the plan it started from: it ends when another one was saved, before the
	// page changes, and when the dials go away. Only one that may be saved goes on.
	let seen = untrack(() => plan);
	$effect.pre(() => {
		if (plan === seen) return;
		seen = plan;
		unknown = false;
		untrack(() => (unsure === null ? end() : goOn()));
	});
	$effect(() => end);

	/** What a dial alone can do. */
	const hint = (mark: string | null | undefined) => {
		if (!marks) return t('Everything is covered.');
		return mark ?? t("This alone isn't enough.");
	};
</script>

{#if goal && ranges}
	<vigil.Section title={t('Try a change')}>
		<p class="intro">
			{t('Nothing is saved until you press Save.')}
			<!-- Always keeps its room, so that the dials stay put during a try. -->
			<span class:unseen={!marked}>{t('The gold line is where everything is covered.')}</span>
		</p>
		{#if unfinished.length > 1}
			<div class="menu">
				<label class="field-label" for={id}>{t('Goal')}</label>
				<select
					{id}
					class="form-select"
					value={goal.id}
					disabled={saving}
					onchange={(event) => pick(event.currentTarget.value)}
				>
					{#each unfinished as option (option.id)}
						<option value={option.id}>{option.name}</option>
					{/each}
				</select>
			</div>
		{/if}
		<div class="dials" bind:this={dials}>
			<Dial
				label={t('Money for goals each month')}
				range={ranges.money}
				value={touched.extra ?? ranges.money.value}
				text={cash((plan.realNumber.amount ?? 0) + (touched.extra ?? ranges.money.value))}
				mark={marks?.extra ?? null}
				hint={hint(
					marks?.extra == null
						? null
						: t(
								'%@ more a month covers everything.',
								cash((preview.plan ?? plan).extraToCover ?? 0)
							)
				)}
				{stale}
				disabled={saving}
				onchange={(extra) => set({ ...touched, extra })}
			/>
			{#if ranges.price}
				{@const price = touched.price ?? ranges.price.value}
				<Dial
					label="{goal.name}: {t('Price')}"
					range={ranges.price}
					value={price}
					text={amount(price, goal.currency)}
					mark={marks?.price ?? null}
					hint={needsDate
						? t("This goal's date has passed. Choose a new date first.")
						: hint(
								marks?.price == null
									? null
									: t('At %@, everything is covered.', amount(marks.price, goal.currency))
							)}
					stale={stale && !needsDate}
					blocked={needsDate}
					disabled={saving}
					onchange={(value) => set({ ...touched, price: value })}
				/>
			{/if}
			<Dial
				label="{goal.name}: {t('Date')}"
				range={ranges.date}
				value={touched.months ?? ranges.date.value}
				text={monthLabel(monthAt(touched.months ?? ranges.date.value), locale())}
				mark={markedMonths}
				hint={hint(
					marks?.month == null
						? null
						: t('By %@, everything is covered.', monthLabel(marks.month, locale()))
				)}
				{stale}
				disabled={saving}
				onchange={(months) => set({ ...touched, months })}
			/>
		</div>
		{#if trying}
			<div class="bar" bind:this={bar}>
				<p data-testid="try-result">
					{result}{problem || unknown ? '' : t('Nothing is saved yet.')}
				</p>
				<form method="POST" action="?/saveTry" use:enhance={save}>
					<input type="hidden" name="currency" value={plan.currency} />
					{#if touched.extra !== undefined}
						<input type="hidden" name="extraPerMonth" value={touched.extra} />
					{/if}
					{#if touched.price !== undefined || touched.months !== undefined}
						<input type="hidden" name="goalId" value={goal.id} />
						<input type="hidden" name="startedIn" value={goal.currency} />
					{/if}
					{#if touched.price !== undefined}
						<input type="hidden" name="targetAmount" value={touched.price} />
					{/if}
					{#if touched.months !== undefined}
						<input type="hidden" name="targetDate" value={lastDay(monthAt(touched.months))} />
					{/if}
					<NorviqButton kind="secondary" submit class="min-h-11" aria-disabled={saving}
						>{t('Save changes')}</NorviqButton
					>
				</form>
				<button type="button" disabled={saving} onclick={end}>{t('Undo changes')}</button>
				{#if preview.problem}
					<p class="problem" role="alert">
						{#if preview.problem === 'session'}
							{t('Your session expired. Sign in and try again.')}
							<a href="/login?next=%2Fgoals">{t('Sign in')}</a>
						{:else}
							{t('Could not work that out. Try again.')}
						{/if}
					</p>
				{/if}
			</div>
		{/if}
		{#if said}<p class="problem" role="alert">{tLabel(said)}</p>{/if}
		<div aria-live="polite">
			{#if isSaved}<p class="saved">{tLabel('Your changes are saved.')}</p>{/if}
		</div>
	</vigil.Section>
{/if}

<style>
	.intro {
		margin: var(--space-1) 0 var(--space-6);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.unseen {
		visibility: hidden;
	}
	.menu {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-6);
	}
	select {
		width: auto;
		min-width: 0;
		max-width: 100%;
		min-height: 2.75rem;
		/* Room for the arrow. */
		padding-inline-end: 2.5rem;
		text-overflow: ellipsis;
	}
	.dials {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: var(--space-6) 2.5rem;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-top: var(--space-4);
		font-size: var(--text-subhead);
	}
	.bar p {
		flex-basis: 100%;
		margin: 0;
	}
	.bar button[type='button'] {
		min-height: 2.75rem;
		color: var(--color-tint);
		font-weight: 600;
	}
	.bar button[type='button']:hover {
		text-decoration: underline;
	}
	.bar button:disabled {
		opacity: 0.65;
		cursor: not-allowed;
	}
	.problem,
	.saved {
		margin: var(--space-2) 0 0;
		font-size: var(--text-subhead);
	}
	.problem {
		color: var(--color-loss);
	}
	.problem a {
		text-decoration: underline;
		font-weight: 600;
	}
</style>
