<script lang="ts">
	// The market's mood on a straight scale. One ink throughout: gain and loss
	// colours mean direction and gold means focus, and this is neither. The band
	// is always written out.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import MarketShareButton from '../MarketShareButton.svelte';
	import { BAND_EDGES, bandIndex, moodCopy, type MarketMoodModel } from './view.js';

	let { mood }: { mood: MarketMoodModel } = $props();

	const segments = BAND_EDGES.slice(1).map((end, i) => ({ start: BAND_EDGES[i], end }));
	const current = $derived(bandIndex(mood.score));
</script>

<vigil.Panel class="p-5 md:p-6" titleID="market-mood-title" data-market-mood>
	<div class="flex items-start justify-between gap-3">
		<div>
			<h2 id="market-mood-title" class="text-lg font-semibold">{tLabel(moodCopy.title)}</h2>
			{#if mood.asOf}
				<p class="text-footnote text-muted-foreground">{t('Close of %@', tLabel(mood.asOf))}</p>
			{/if}
		</div>
		<MarketShareButton card="mood" title={tLabel(moodCopy.title)} />
	</div>
	<p class="mt-2 flex items-baseline gap-3">
		<span class="command-metric-value">{mood.score}</span>
		<span class="text-lg font-semibold">{tLabel(mood.band)}</span>
	</p>

	<div class="mt-4 max-w-xl" aria-hidden="true">
		<div class="relative h-3">
			{#each segments as s, i (s.start)}
				<span
					class={[
						'absolute top-1 h-1 rounded-full',
						i === current ? 'bg-foreground/45' : 'bg-foreground/15'
					]}
					style:left="calc({s.start}% + 1px)"
					style:width="calc({s.end - s.start}% - 2px)"
				></span>
			{/each}
			<span
				class="absolute top-0 size-3 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card"
				style:left="{mood.score}%"
				data-mood-marker
			></span>
		</div>
		<div class="relative mt-1 h-4 text-xs text-muted-foreground tabular-nums">
			{#each BAND_EDGES as edge (edge)}
				<span
					class={[
						'absolute',
						edge === 100 && '-translate-x-full',
						edge > 0 && edge < 100 && '-translate-x-1/2'
					]}
					style:left="{edge}%">{edge}</span
				>
			{/each}
		</div>
	</div>

	{#if mood.comparisons.length > 0}
		<dl class="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
			{#each mood.comparisons as c (c.label)}
				<div>
					<dt class="text-footnote text-muted-foreground">{tLabel(c.label)}</dt>
					<dd class="mt-0.5">
						<span class="font-semibold tabular-nums">{c.score}</span>
						<span class="text-sm">{tLabel(c.band)}</span>
					</dd>
				</div>
			{/each}
		</dl>
	{/if}

	{#if mood.inputs.length > 0}
		<details class="mt-5">
			<summary class="cursor-pointer text-sm font-medium">{t('What goes into it')}</summary>
			<dl class="mt-3 max-w-xl divide-y divide-border">
				{#each mood.inputs as input (input.label)}
					<div class="flex items-baseline justify-between gap-4 py-2 text-sm">
						<dt>{tLabel(input.label)}</dt>
						<dd class="font-semibold tabular-nums">{input.score}</dd>
					</div>
				{/each}
			</dl>
			<p class="mt-2 text-xs text-muted-foreground">{tLabel(moodCopy.inputs)}</p>
		</details>
	{/if}
	<p class="mt-5 text-xs text-muted-foreground">{tLabel(moodCopy.footer)}</p>
</vigil.Panel>
