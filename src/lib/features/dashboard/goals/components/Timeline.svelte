<script lang="ts">
	// The active goals on one scale of years. The text of a row says it all: the drawing is hidden
	// from screen readers.
	import { t } from '#lib/i18n/context.svelte.js';
	import { timeline } from '../plan-state.js';
	import { goalNeed, goalPrice, sharingText, verdict } from '../plan-text.js';
	import type { MoneyPlan } from '../plan-types.js';

	interface Props {
		plan: MoneyPlan;
		/** Names the list. */
		label: string;
		/** The savings goals with interest, null when they could not be loaded. */
		earning: string[] | null;
		/** New figures are on their way. */
		busy?: boolean;
	}
	let { plan, label, earning, busy = false }: Props = $props();

	const scale = $derived(timeline(plan));
	const percent = (at: number) => `${at * 100}%`;

	const rows = $derived(
		plan.goals.map((goal, i) => {
			const estimate = goal.isEstimate && !goal.complete ? `, ${t('estimate')}` : '';
			const said = verdict(goal);
			return {
				goal,
				bar: scale.rows[i],
				need: goal.complete ? '' : goalNeed(goal, plan) + (said.text ? '' : estimate),
				finish: said.finish,
				verdict: said.text && said.text + estimate,
				warn: said.warn
			};
		})
	);
</script>

<div class="timeline" aria-busy={busy}>
	<p class="legend">
		{#if (plan.available ?? 0) > 0}{sharingText(plan, earning)}{/if}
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
		/* Leaves room for the line under the order switch. */
		max-width: 44rem;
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
