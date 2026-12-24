<script lang="ts">
	// Rows by share of the portfolio, the largest first. On a phone the sector and
	// the value move under the name and the weight, and the bar under both.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { WeightRowVM } from './types.js';

	let {
		rows,
		nameLabel,
		overLabel
	}: { rows: WeightRowVM[]; nameLabel: string; overLabel: string } = $props();

	const largest = $derived(Math.max(...rows.map((row) => row.weight), 1));
	const anyOver = $derived(rows.some((row) => row.over));
	const anySector = $derived(rows.some((row) => row.sector !== ''));
</script>

<table class="weight-table">
	<thead>
		<tr>
			<th scope="col">{nameLabel}</th>
			{#if anySector}<th scope="col" class="is-wide">{t('Sector')}</th>{/if}
			<th scope="col" class="is-wide is-number">{t('Value')}</th>
			<th scope="col" class="is-number">{t('Weight')}</th>
			<td class="is-wide"></td>
		</tr>
	</thead>
	<tbody>
		{#each rows as row, i (i)}
			<tr>
				<th scope="row">
					{#if row.href}<a href={row.href}>{row.label}</a>{:else}{tLabel(row.label)}{/if}
					{#if row.over}
						<span class="under is-over">{overLabel}</span>
					{:else if row.sector !== ''}
						<span class="under">{tLabel(row.sector)}</span>
					{/if}
				</th>
				{#if anySector}
					<td class="is-wide text-muted-foreground">{tLabel(row.sector)}</td>
				{/if}
				<td class="is-wide is-number">{row.value}</td>
				<td class="is-number">
					<span class="font-semibold">{row.percent}</span>
					<span class="under">{row.value}</span>
				</td>
				<td class="bar-cell">
					<div class="flex items-center gap-3">
						{#if row.weight > 0}
							<div class="bar" aria-hidden="true">
								<div
									class={['bar-fill', row.over && 'is-over']}
									style:width="{(row.weight / largest) * 100}%"
								></div>
							</div>
							{#if anyOver}
								<span class="is-wide is-over w-24 shrink-0 text-[0.8125rem] font-semibold"
									>{row.over ? overLabel : ''}</span
								>
							{/if}
						{/if}
					</div>
				</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.weight-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
	}
	tr {
		position: relative;
		border-bottom: 1px solid var(--hairline);
	}
	th,
	td {
		padding: 0.75rem 0;
		text-align: left;
		vertical-align: top;
	}
	thead th {
		color: var(--muted-foreground);
		font-size: 0.8125rem;
		font-weight: 600;
	}
	tbody th {
		font-weight: 600;
	}
	tbody a:hover {
		text-decoration: underline;
	}
	.is-number {
		text-align: right;
		white-space: nowrap;
	}
	.under {
		display: block;
		color: var(--muted-foreground);
		font-size: 0.8125rem;
		font-weight: 400;
	}
	.is-over:not(.bar-fill) {
		color: var(--color-warning);
	}
	.under.is-over {
		font-weight: 600;
	}
	.bar {
		flex: 1;
		height: 0.5rem;
		border-radius: 2px;
		background: var(--color-elevated-card);
		overflow: hidden;
	}
	.bar-fill {
		height: 100%;
		background: var(--muted-foreground);
	}
	.bar-fill.is-over {
		background: var(--color-warning);
	}
	@media (max-width: 39.99rem) {
		.is-wide {
			display: none;
		}
		tbody th,
		tbody td {
			padding-bottom: 1.75rem;
		}
		tbody .bar-cell {
			position: absolute;
			inset: auto 0 0.75rem;
			padding: 0;
		}
	}
	@media (min-width: 40rem) {
		.weight-table {
			font-size: 0.9375rem;
		}
		.under {
			display: none;
		}
		th + td,
		td + td,
		th + th {
			padding-left: 1rem;
		}
		.bar-cell {
			width: 38%;
			padding-left: 2rem;
			vertical-align: middle;
		}
	}
</style>
