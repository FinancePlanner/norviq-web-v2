<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	// Closing prices with each period tinted by the zone it closed in, and
	// dashed lines where each zone starts today. The tint bands are history;
	// the lines are today's levels, so the two need not line up. Inline SVG
	// from the model's pure geometry, which the PNG share card also uses.
	import {
		cadenceCopy,
		chartGeometry,
		chartSummary,
		formatMonth,
		levelText,
		zoneStyle,
		type CadenceTabModel
	} from './model.js';

	let { model, price }: { model: CadenceTabModel; price: (v: number) => string } = $props();

	const HEIGHT = 240;
	const AXIS = 22;
	/** The price axis sits beside the plot, so its labels never cover the newest close. */
	const GUTTER = 56;
	// Server-rendered at this width; the real one is measured on mount.
	let width = $state(640);
	let frame = $state<HTMLDivElement | null>(null);

	// Our own observer, not bind:clientWidth: that binding would add Svelte's
	// resize code to the runtime chunk every route loads.
	$effect(() => {
		if (!frame) return;
		const observer = new ResizeObserver(([entry]) => (width = entry.contentRect.width));
		observer.observe(frame);
		return () => observer.disconnect();
	});
	let hover = $state<number | null>(null);

	const plot = $derived({
		x: 0,
		y: 8,
		width: Math.max(120, width - GUTTER),
		height: HEIGHT - AXIS - 8
	});
	const g = $derived(chartGeometry(model.chartPoints, model.levels, plot, width < 420 ? 3 : 5));
	const shown = $derived(
		hover !== null && hover < model.chartPoints.length ? hover : model.chartPoints.length - 1
	);
	const point = $derived(model.chartPoints[shown]);
	const path = $derived(
		g ? g.line.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') : ''
	);
	const golden = $derived(model.headline?.isGolden ?? false);

	function track(event: PointerEvent) {
		if (!g) return;
		const box = (event.currentTarget as SVGElement).getBoundingClientRect();
		const x = event.clientX - box.left;
		let best = 0;
		for (let i = 1; i < g.line.length; i++) {
			if (Math.abs(g.line[i][0] - x) < Math.abs(g.line[best][0] - x)) best = i;
		}
		hover = best;
	}
</script>

{#if !g || !point}
	<p class="py-10 text-center text-sm text-muted-foreground">{tLabel(cadenceCopy.chartEmpty)}</p>
{:else}
	<!-- The period under the pointer, or the newest one. -->
	<p class="text-sm tabular-nums" aria-hidden="true">
		<span class="text-muted-foreground">{formatMonth(point.periodEnd)}</span>
		<span class="font-semibold">{price(point.close)}</span>
		<span class="text-muted-foreground">· {tLabel(zoneStyle(point.zone).title)}</span>
	</p>
	<div class="mt-2" bind:this={frame}>
		<svg
			class="cadence-chart"
			viewBox="0 0 {plot.width + GUTTER} {HEIGHT}"
			height={HEIGHT}
			role="img"
			aria-label={chartSummary(model, price)}
			onpointermove={track}
			onpointerleave={() => (hover = null)}
		>
			{#each g.bands as band, i (i)}
				<rect
					class={['band', zoneStyle(band.zone).isGolden && 'band-golden']}
					x={band.x}
					y={plot.y}
					width={band.width}
					height={plot.height}
					fill="var({zoneStyle(band.zone).cssVar})"
				/>
			{/each}
			{#each g.yTicks as tick (tick.value)}
				<line class="grid" x1={plot.x} x2={plot.x + plot.width} y1={tick.y} y2={tick.y} />
			{/each}
			{#each g.levels as l (l.level.kind)}
				<line
					class="level"
					x1={plot.x}
					x2={plot.x + plot.width}
					y1={l.y}
					y2={l.y}
					stroke="var({zoneStyle(l.level.kind).cssVar})"
				/>
			{/each}
			<path class="close" d={path} />
			{#each g.levels as l (l.level.kind)}
				{#if l.labelled}
					<!-- Halo in the card colour, so the label reads over the line. -->
					<text class="label label-halo" x={plot.x + 6} y={l.y - 5}>
						{levelText(l.level, price(l.level.price))}
					</text>
				{/if}
			{/each}
			{#each g.yTicks as tick (tick.value)}
				<text class="label" x={plot.x + plot.width + 6} y={tick.y + 4}>{price(tick.value)}</text>
			{/each}
			{#each g.xTicks as tick (tick.x)}
				<!-- Labels end at their tick, so the newest is never cut off. -->
				<text class="label" x={tick.x} y={HEIGHT - 6} text-anchor="end">{tLabel(tick.label)}</text>
			{/each}
			{#if hover !== null}
				<line
					class="cursor"
					x1={g.line[shown][0]}
					x2={g.line[shown][0]}
					y1={plot.y}
					y2={plot.y + plot.height}
				/>
			{/if}
			<circle
				class={['marker', golden && hover === null && 'marker-golden']}
				cx={g.line[shown][0]}
				cy={g.line[shown][1]}
				r="4"
			/>
		</svg>
	</div>
{/if}

<style>
	.cadence-chart {
		display: block;
		width: 100%;
		touch-action: pan-y;
		overflow: visible;
	}
	.band {
		fill-opacity: 0.12;
	}
	/* Gold on the dark card mixes with the navy into brown at 12%. */
	:global(html.dark) .band-golden {
		fill-opacity: 0.22;
	}
	.grid {
		stroke: var(--border);
		stroke-width: 1;
	}
	.level {
		stroke-width: 1;
		stroke-dasharray: 4 3;
	}
	.close {
		fill: none;
		stroke: var(--foreground);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.cursor {
		stroke: var(--muted-foreground);
		stroke-opacity: 0.5;
		stroke-width: 1;
	}
	.marker {
		fill: var(--foreground);
	}
	.marker-golden {
		fill: var(--color-tint);
	}
	.label {
		fill: var(--muted-foreground);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	.label-halo {
		paint-order: stroke;
		stroke: var(--color-card-bg);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
</style>
