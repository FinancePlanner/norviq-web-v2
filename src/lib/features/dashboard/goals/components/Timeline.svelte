<script lang="ts">
	// The active goals on one scale of years. The text of a row says it all: the drawing is hidden
	// from screen readers.
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { monthLabel, monthsBetween, shownFigures, timeline } from '../plan-state.js';
	import { amount, goalPrice } from '../plan-text.js';
	import type { MoneyPlan, MoneyPlanGoal } from '../plan-types.js';

	interface Props {
		plan: MoneyPlan;
		/** Names the list. */
		label: string;
		/** New figures are on their way. */
		busy?: boolean;
	}
	let { plan, label, busy = false }: Props = $props();

	const scale = $derived(timeline(plan));
	const shown = $derived(shownFigures(plan));
	const percent = (at: number) => `${at * 100}%`;

	function need(goal: MoneyPlanGoal): string {
		const cash = (value: number) => amount(value, plan.currency, goal.currency !== plan.currency);
		// The only goal needs what the answer above says.
		const own = goal.monthlyNeed === plan.need ? (shown.need ?? 0) : goal.monthlyNeed;
		return goal.debt
			? t('%@ a month on top of the %@ you pay', cash(own), cash(goal.debt.minimumPayment))
			: t('%@ a month on its own', cash(own));
	}

	/** Next to the date the reader set. Empty while the money is unknown. */
	function verdict(goal: MoneyPlanGoal): string {
		if (goal.complete) return t('Done');
		if (goal.datePassed) return t('The date has passed');
		if (!goal.finishMonth) return goal.late ? t('Not at this pace') : '';
		const late = monthsBetween(goal.targetMonth, goal.finishMonth);
		if (late === 0) return t('On time');
		if (late > 0) return late === 1 ? t('1 month late') : t('%@ months late', late);
		return late === -1 ? t('1 month early') : t('%@ months early', -late);
	}

	const rows = $derived(
		plan.goals.map((goal, i) => {
			const estimate = goal.isEstimate && !goal.complete ? `, ${t('estimate')}` : '';
			const said = verdict(goal);
			return {
				goal,
				bar: scale.rows[i],
				need: goal.complete ? '' : need(goal) + (said ? '' : estimate),
				finish: goal.finishMonth && !goal.complete ? monthLabel(goal.finishMonth, locale()) : '',
				verdict: said && said + estimate,
				warn: !goal.complete && (goal.late === true || goal.datePassed)
			};
		})
	);
</script>

<div class="timeline" aria-busy={busy}>
	<p class="legend">
		{#if plan.goals.length > 1 && (plan.available ?? 0) > 0}
			{plan.fundingOrder === 'side_by_side'
				? t('Every goal gets a share each month. The nearest one takes longer.')
				: t('All your money goes to the goal with the nearest date first.')}
		{/if}
		{t('The gold line is the date you set.')}
	</p>
	<div class="row" aria-hidden="true">
		<div class="scale">
			{#each scale.ticks as tick (tick.month)}
				<span class="tick" class:end={tick.at > 0.9} style:left={percent(tick.at)}
					>{tick.month.slice(0, 4)}
				</span>
			{/each}
		</div>
	</div>
	<ul aria-label={label}>
		{#each rows as { goal, bar, need, finish, verdict, warn } (goal.id)}
			<li class="row">
				<div class="goal">
					<a href="/goals/{goal.id}">{goal.name}</a>
					<span class="muted">{goalPrice(goal, plan.currency)}</span>
					{#if need}<span class="muted">{need}</span>{/if}
				</div>
				<div class="finish">
					{#if finish}<strong>{finish}</strong>{/if}
					{#if verdict}<span class="muted" class:warn>{verdict}</span>{/if}
				</div>
				<div class="track" aria-hidden="true">
					{#if bar.to > bar.from}
						{@const end = bar.lateFrom ?? bar.to}
						{#if end > bar.from}
							<div
								class="bar"
								style:left={percent(bar.from)}
								style:width={percent(end - bar.from)}
							></div>
						{/if}
						{#if bar.to > end}
							<div
								class="bar late"
								style:left={percent(end)}
								style:width={percent(bar.to - end)}
							></div>
						{/if}
					{/if}
					<div class="date" style:left={percent(bar.date)}></div>
				</div>
			</li>
		{/each}
	</ul>
</div>

<style>
	.timeline {
		container-type: inline-size;
		font-variant-numeric: tabular-nums;
		transition: opacity var(--motion-fast) var(--ease-standard);
	}
	.timeline[aria-busy='true'] {
		opacity: 0.8;
	}
	.legend {
		margin: var(--space-1) 0 var(--space-4);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	ul {
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: var(--space-3) var(--space-4);
	}
	li {
		padding-block: var(--space-4);
		border-bottom: 1px solid var(--hairline);
	}
	.scale,
	.track {
		grid-column: 1 / -1;
		position: relative;
	}
	.scale {
		height: 1.25rem;
	}
	.tick {
		position: absolute;
		padding-inline-start: 0.375rem;
		border-inline-start: 1px solid var(--border);
		color: var(--muted-foreground);
		font-size: var(--text-caption);
		line-height: 1.25rem;
	}
	/* Near the end the year stands before its line, inside the scale. */
	.tick.end {
		translate: -100%;
		padding-inline: 0 0.375rem;
		border-inline: 0 solid var(--border);
		border-inline-end-width: 1px;
	}
	.track {
		height: 0.875rem;
		border-radius: 0.25rem;
		background: color-mix(in srgb, var(--foreground) 6%, transparent);
	}
	.bar {
		position: absolute;
		inset-block: 0;
		min-width: 0.25rem;
		border-radius: 0.25rem;
		background: var(--foreground);
	}
	.bar.late {
		border-radius: 0 0.25rem 0.25rem 0;
		background: repeating-linear-gradient(
			135deg,
			var(--color-warning) 0 0.25rem,
			color-mix(in srgb, var(--color-warning) 15%, transparent) 0.25rem 0.5rem
		);
	}
	.bar:has(+ .late) {
		border-radius: 0.25rem 0 0 0.25rem;
	}
	.date {
		position: absolute;
		inset-block: -0.375rem;
		width: 2px;
		translate: -50%;
		background: var(--color-tint);
	}
	.goal,
	.finish {
		display: grid;
		align-content: center;
		gap: 0.125rem;
		min-width: 0;
	}
	.finish {
		text-align: end;
	}
	.goal a,
	.finish strong {
		font-size: var(--text-body);
		font-weight: 600;
		line-height: 1.3;
	}
	.goal a {
		justify-self: start;
		overflow-wrap: anywhere;
	}
	.goal a:hover {
		text-decoration: underline;
	}
	.muted {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
		line-height: 1.125rem;
	}
	.muted.warn {
		color: var(--color-warning);
	}

	@container (min-width: 40rem) {
		.row {
			grid-template-columns: minmax(0, 13rem) minmax(0, 1fr) 8.5rem;
			align-items: center;
		}
		.scale,
		.track {
			grid-area: 1 / 2;
		}
		.finish {
			grid-area: 1 / 3;
		}
	}
</style>
