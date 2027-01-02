<script lang="ts">
	// One group of the ranking. The table scrolls sideways in its own box; the
	// stock stays in view, so a figure is never without its name.
	import CadenceZoneBadge from '#lib/features/stock/cadence/CadenceZoneBadge.svelte';
	import { t } from '#lib/i18n/context.svelte.js';
	import { trendPath } from './model.js';
	import type { DipRow } from './types.js';

	let { title, distanceTitle, rows }: { title: string; distanceTitle: string; rows: DipRow[] } =
		$props();
	const id = $props.id();

	// The line's own box; the drawing leaves room around it for the stroke and the dot.
	const WIDTH = 82;
	const HEIGHT = 26;
	const ROOM = 4;
	// The server sends every third close of six months: 42 when the history is that long.
	const SIX_MONTHS = 42;
	// A shorter history takes its own share of the box and still ends at the right.
	const line = (values: number[]) => {
		const width = WIDTH * Math.min(1, (values.length - 1) / (SIX_MONTHS - 1));
		const path = trendPath(values, width, HEIGHT);
		return { path, width, lastY: path.slice(path.lastIndexOf(' ') + 1) };
	};
</script>

<section class="glass-card">
	<header class="flex items-baseline justify-between gap-3">
		<h2 {id} class="text-body font-semibold">{title}</h2>
		<span class="text-subhead text-muted-foreground tabular-nums" aria-hidden="true">
			{rows.length}
		</span>
	</header>
	<!-- On a narrow or zoomed screen the table scrolls: the keyboard needs to reach the box. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="scroller" role="region" aria-labelledby={id} tabindex="0">
		<table aria-labelledby={id}>
			<thead>
				<tr>
					<th scope="col" class="stock">{t('Stock')}</th>
					<th scope="col" class="price figure">{t('Closing price')}</th>
					<th scope="col">{distanceTitle}</th>
					<th scope="col" class="trend">{t('Last 6 months')}</th>
					<th scope="col" class="zone">{t('Cadence')}</th>
					<th scope="col" class="news">{t('What happened')}</th>
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.symbol)}
					{@const { path, width, lastY } = line(row.trend)}
					<tr class={row.below ? 'below' : 'above'}>
						<th scope="row">
							<a class="block hover:text-[var(--color-tint)]" href={row.href}>
								<strong class="font-semibold">{row.symbol}</strong>
								{#if row.name}
									<span class="block truncate text-footnote text-muted-foreground">{row.name}</span>
								{/if}
							</a>
						</th>
						<td class="figure">
							{row.price}
							{#if row.asOf}
								<span class="block text-footnote text-muted-foreground">{row.asOf}</span>
							{/if}
						</td>
						<td>
							<div class="flex items-center gap-3">
								<span class="distance" aria-hidden="true">{row.distance}</span>
								<span class="sr-only">{row.spoken}</span>
								<span class="track" aria-hidden="true">
									<span data-bar style:width={`${Math.max(2, row.barShare * 100)}%`}></span>
								</span>
							</div>
						</td>
						<td>
							{#if path}
								<svg
									width={WIDTH + 2 * ROOM}
									height={HEIGHT + 2 * ROOM}
									class="block"
									aria-hidden="true"
								>
									<g transform={`translate(${ROOM + WIDTH - width} ${ROOM})`}>
										<path d={path} />
										<circle cx={width} cy={lastY} r="2.5" />
									</g>
								</svg>
							{/if}
						</td>
						<td>
							{#if row.zone}<CadenceZoneBadge kind={row.zone} />{/if}
						</td>
						<td>
							<a class="font-semibold text-[var(--color-tint)] underline" href={row.newsHref}
								>{t('News')} <span class="sr-only">{row.symbol}</span></a
							>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<style>
	.scroller {
		/* Holds the screen-reader texts, which are positioned, inside the box. */
		position: relative;
		/* The box clips, so the outer cells keep room for a link's focus ring; the
		   margins take it back, and the texts stay in line with the title. */
		--edge: 0.25rem;
		margin: 0.5rem calc(-1 * var(--edge)) calc(-1 * var(--edge));
		overflow-x: auto;
		container-type: inline-size;
		/* A shadow at the right edge while there is more to scroll to: the first layer
		   moves with the table and covers the second at its end. */
		background:
			linear-gradient(to left, var(--color-card-bg) 40%, transparent) right / 2.5rem 100% no-repeat
				local,
			linear-gradient(to left, color-mix(in srgb, var(--foreground) 10%, transparent), transparent)
				right / 0.75rem 100% no-repeat scroll;
	}
	table {
		width: 100%;
		min-width: 47.5rem;
		table-layout: fixed;
		border-collapse: separate;
		border-spacing: 0;
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
		font-variant-numeric: tabular-nums;
	}
	th,
	td {
		padding: 0.75rem 0.5rem;
		border-bottom: 1px solid var(--border);
		text-align: left;
		vertical-align: middle;
		font-weight: 400;
	}
	thead th {
		padding-block: 0.5rem;
		vertical-align: bottom;
		color: var(--muted-foreground);
		font-size: var(--text-caption);
		line-height: var(--text-caption--line-height);
		font-weight: 600;
	}
	/* Fixed widths line both tables up; the distance takes the rest. On a phone the
	   stock is narrow, so the distance shows before any scrolling. */
	.stock,
	.price,
	.trend {
		width: 7rem;
	}
	.zone {
		width: 10rem;
	}
	.news {
		width: 6.75rem;
	}
	@container (min-width: 47.5rem) {
		.stock {
			width: 22%;
		}
	}
	tr > :first-child {
		position: sticky;
		left: 0;
		z-index: 1;
		padding-left: var(--edge);
		background: var(--color-card-bg);
	}
	tr > :last-child {
		padding-right: var(--edge);
	}
	tbody tr:last-child > * {
		padding-bottom: var(--edge);
		border-bottom: 0;
	}
	.figure {
		text-align: right;
	}
	.below {
		--direction: var(--color-loss);
	}
	.above {
		--direction: var(--color-gain);
	}
	.distance {
		flex: none;
		min-width: 4.25rem;
		color: var(--direction);
		font-weight: 600;
		text-align: right;
		white-space: nowrap;
	}
	.track {
		flex: 1;
		height: 0.375rem;
		border-radius: 999px;
		background: var(--color-elevated-card);
	}
	.track > span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--direction);
	}
	path {
		fill: none;
		stroke: var(--foreground);
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	circle {
		fill: var(--direction);
	}
</style>
