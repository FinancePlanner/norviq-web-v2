<script lang="ts">
	// Where one goal is going: a chart, and the same figures in a table.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { monthLabel } from '../plan-state.js';
	import { amount } from '../plan-text.js';
	import type { GoalKind } from '../plan-types.js';
	import type { PlanningGoalProgress } from '../types.js';
	import { linePoints, percent, sampled } from '../view.js';

	interface Props {
		id: string;
		kind: GoalKind;
		/** Null when it could not be loaded. */
		progress: PlanningGoalProgress | null;
		/** Without it only what is there today is shown. */
		projects: boolean;
	}
	let { id, kind, progress, projects }: Props = $props();

	/** Savings and debts have no monthly amount of their own: the plan gives them one. */
	const planned = $derived(kind === 'invest');
	const course = $derived(progress?.trajectory ?? []);
	const lines = $derived.by(() => {
		const projected = course.map((point) => point.projectedValue);
		const plan = planned ? course.map((point) => point.plannedValue) : [];
		// One scale for both, or a goal that falls short would look the same as one that does not.
		const maximum = Math.max(1, ...projected, ...plan);
		return {
			projected: linePoints(projected, maximum),
			planned: planned ? linePoints(plan, maximum) : ''
		};
	});
	const cash = (value: number) => amount(value, progress?.currency ?? '');
	const month = (date: string) => monthLabel(date.slice(0, 7), locale());
</script>

{#snippet report()}
	<a class="report" href="/goals/{id}/report.pdf" data-sveltekit-reload>{t('Export goal PDF')}</a>
{/snippet}

{#snippet metric(label: string, value: string)}
	<div>
		<dt>{label}</dt>
		<dd>{value}</dd>
	</div>
{/snippet}

<vigil.Section
	title={projects ? t('Projection') : t('Progress')}
	action={projects ? report : undefined}
>
	{#if !progress}
		<p>
			{projects
				? t('The projection could not be loaded.')
				: kind === 'debt'
					? t('What is paid off could not be loaded.')
					: t('What is saved could not be loaded.')}
		</p>
	{:else}
		<dl>
			{@render metric(t('Progress'), percent(progress.percentComplete))}
			{@render metric(
				{ debt: t('Paid off so far'), savings: t('Saved so far'), invest: t('Current value') }[
					kind
				],
				t('%@ of %@', cash(progress.currentValue), cash(progress.targetAmount))
			)}
			{#if projects}
				{@render metric(
					kind === 'debt' ? t('Paid off by the date') : t('Projected by the date'),
					cash(progress.projectedValueAtTarget)
				)}
			{/if}
			{#if projects && planned}
				{@render metric(t('Planned / month'), cash(progress.plannedMonthlyContribution))}
				{@render metric(t('Observed / month'), cash(progress.observedMonthlyContribution))}
			{/if}
		</dl>
		{#if projects && planned}
			<p>
				{progress.observedMonthlyContribution > 0
					? t(
							'It counts on what you put in on average over the last three months, not on what the plan has for it.'
						)
					: t(
							'It counts on the monthly contribution of this goal, not on what the plan has for it.'
						)}
			</p>
		{/if}
		{#if projects && course.length > 0}
			<svg
				viewBox="0 0 1000 280"
				preserveAspectRatio="none"
				role="img"
				aria-label={planned
					? t('Planned and projected goal trajectory')
					: t('Projected goal trajectory')}
			>
				{#if planned}<polyline class="planned" points={lines.planned} />{/if}
				<polyline points={lines.projected} />
			</svg>
			<div class="ends">
				<span>{month(course[0].date)}</span>
				<span>{month(course[course.length - 1].date)}</span>
			</div>
			{#if planned}
				<div class="legend" aria-hidden="true">
					<span>{t('— — Planned')}</span><span>{t('—— Projected')}</span>
				</div>
			{/if}
			<details>
				<summary>{t('Projection table')}</summary>
				<p>{t('Selected months. The report has every month.')}</p>
				<table>
					<thead>
						<tr>
							<th scope="col">{t('Month')}</th>
							{#if planned}<th scope="col">{t('Planned')}</th>{/if}
							<th scope="col">{t('Actual')}</th>
							<th scope="col">{t('Projected')}</th>
						</tr>
					</thead>
					<tbody>
						{#each sampled(course) as point (point.date)}
							<tr>
								<td>{month(point.date)}</td>
								{#if planned}<td>{cash(point.plannedValue)}</td>{/if}
								<td>{point.actualValue == null ? '–' : cash(point.actualValue)}</td>
								<td>{cash(point.projectedValue)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</details>
		{/if}
	{/if}
</vigil.Section>

<style>
	p {
		max-width: 65ch;
		margin: var(--space-2) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.report,
	summary {
		min-height: 2.75rem;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	.report {
		display: inline-flex;
		align-items: center;
		text-decoration: underline;
	}
	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr));
		gap: var(--space-4);
		margin: var(--space-2) 0 0;
	}
	dt {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	dd {
		margin: 0.125rem 0 0;
		font-size: var(--text-body);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	svg {
		display: block;
		width: 100%;
		height: 14rem;
		margin-top: var(--space-6);
		border-bottom: 1px solid var(--border);
	}
	polyline {
		fill: none;
		stroke: var(--foreground);
		stroke-width: 2.5;
		/* The chart is stretched, its lines are not. */
		vector-effect: non-scaling-stroke;
	}
	.planned {
		stroke: var(--muted-foreground);
		stroke-width: 2;
		stroke-dasharray: 6 5;
	}
	.ends,
	.legend {
		display: flex;
		justify-content: space-between;
		margin-top: var(--space-1);
		color: var(--muted-foreground);
		font-size: var(--text-caption);
	}
	.legend {
		justify-content: start;
		gap: var(--space-6);
	}
	details {
		margin-top: var(--space-3);
	}
	summary {
		width: fit-content;
		padding-block: 0.75rem;
		cursor: pointer;
	}
	table {
		width: 100%;
		margin-top: var(--space-2);
		border-collapse: collapse;
		font-size: var(--text-footnote);
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: var(--space-2) 0 var(--space-2) var(--space-2);
		border-bottom: 1px solid var(--hairline);
		text-align: end;
	}
	th {
		color: var(--muted-foreground);
		font-weight: 400;
	}
	:is(th, td):first-child {
		padding-inline-start: 0;
		text-align: start;
	}
</style>
