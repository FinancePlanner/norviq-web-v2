<script lang="ts">
	// Volume and insider trades (/v1/market/pressure through the /api/v1 proxy).
	// Nothing is drawn until there is an answer, and nothing without one. The
	// day's change is in the page's header.
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { createQuery } from '@tanstack/svelte-query';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { formatFloat } from '#lib/format.js';
	import type { components } from '#lib/api/schema.js';
	import { dayText } from '../price-chart.js';
	import {
		compactVolume,
		mapPressure,
		pressureBarClass,
		pressureChipClass,
		timesText
	} from '../lazy-cards.js';
	import type { PressureVM } from '../detail.js';

	let { symbol }: { symbol: string } = $props();

	/** "Dec 1, 2026", or the text as it came when it is no date. */
	const day = (date: string) => (Date.parse(date) > 0 ? dayText(date, true) : date);

	const query = createQuery(() => ({
		queryKey: ['stock-pressure', symbol],
		queryFn: async (): Promise<PressureVM | null> => {
			const sym = symbol.trim().toUpperCase();
			if (sym === '') return null;
			try {
				const res = await fetch(`/api/v1/market/pressure/${encodeURIComponent(sym)}`, {
					headers: { accept: 'application/json' }
				});
				if (!res.ok) return null;
				return mapPressure((await res.json()) as components['schemas']['MarketPressureResponse']);
			} catch {
				return null;
			}
		},
		staleTime: Infinity,
		refetchOnWindowFocus: false,
		retry: false
	}));
</script>

{#if query.data}
	{@const vm = query.data}
	<vigil.Panel class="stock-card" titleID="pressure-title">
		<vigil.PanelHeader id="pressure-title" title={t('Trading pressure')}>
			{#snippet trailing()}
				<span class={['pressure-chip', pressureChipClass(vm.temperature)]}>{tLabel(vm.label)}</span>
			{/snippet}
		</vigil.PanelHeader>

		<div class="flex items-center gap-4">
			<p class="pressure-reading tabular-nums">
				{formatFloat(vm.temperature, 0)}<span class="pressure-reading-scale">/100</span>
			</p>
			<div class="min-w-0 flex-1">
				<div
					class="pressure-track"
					role="img"
					aria-label={t(
						'Pressure temperature %@ of 100, %@',
						formatFloat(vm.temperature, 0),
						tLabel(vm.label)
					)}
				>
					<span class="pressure-track-midtick" aria-hidden="true"></span>
					<span
						class="pressure-marker"
						style={`left:${formatFloat(vm.temperature, 1)}%`}
						aria-hidden="true"
					></span>
				</div>
				<div class="mt-1 flex justify-between text-footnote font-semibold text-muted-foreground">
					<span>{t('Selling')}</span><span>{t('Buying')}</span>
				</div>
			</div>
		</div>

		<div class="mt-5 grid grid-cols-2 gap-3 text-sm">
			<div class="rounded-lg bg-current/5 px-3 py-3">
				<p class="text-xs text-muted-foreground">{t('Rel. volume')}</p>
				<p class="mt-1 font-semibold tabular-nums">{timesText(vm.relative, locale())}×</p>
			</div>
			<div class="rounded-lg bg-current/5 px-3 py-3">
				<p class="text-xs text-muted-foreground">{t('Today / 30d avg')}</p>
				<p class="mt-1 font-semibold tabular-nums">
					{compactVolume(vm.todayVolume, locale())} / {compactVolume(vm.avgVolume, locale())}
				</p>
			</div>
		</div>

		{#if vm.history.length > 0}
			<div class="mt-5">
				<p class="text-footnote font-semibold text-muted-foreground">
					{t('Volume vs 30-session average')}
				</p>
				<div
					class="pressure-bars mt-2"
					role="img"
					aria-label={t('Relative volume, last 30 sessions')}
				>
					{#each vm.history as bar, i (i)}
						<span
							class={['pressure-bar', pressureBarClass(bar.relative)]}
							style={`height:${bar.heightPct}%`}
							title={t('%@: %@× average', day(bar.date), timesText(bar.relative, locale()))}
						></span>
					{/each}
				</div>
				<div class="pressure-baseline" aria-hidden="true"></div>
			</div>
		{/if}

		{#if vm.insider}
			{@const insider = vm.insider}
			{@const netShares = compactVolume(insider.netShares, locale())}
			<div class="mt-5 border-t border-current/10 pt-4">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<p class="text-footnote font-semibold text-muted-foreground">
						{t('Insider activity, last %@ days', insider.windowDays)}
					</p>
					<span
						class={[
							'pressure-chip',
							insider.netSelling && 'pressure-chip-cold',
							!insider.netSelling && 'pressure-chip-hot'
						]}
					>
						{#if insider.netSelling}{t('net selling %@', netShares)}{:else}{t(
								'net buying %@',
								netShares
							)}{/if}
					</span>
				</div>
				<p class="mt-1 text-sm text-muted-foreground">
					{insider.buys === 1 ? t('1 buy') : t('%@ buys', insider.buys)}, {insider.sells === 1
						? t('1 sell')
						: t('%@ sells', insider.sells)}
				</p>
				{#if insider.notable.length > 0}
					<ul class="mt-3 space-y-2" role="list">
						{#each insider.notable as trade, i (i)}
							<li class="flex items-center gap-3 text-sm">
								<span
									class={[
										'pressure-side-dot',
										trade.side === 'buy' && 'pressure-side-buy',
										trade.side !== 'buy' && 'pressure-side-sell'
									]}
									aria-hidden="true"
								></span>
								<span class="min-w-0 flex-1 truncate">
									{trade.name}
									{#if trade.role !== ''}<span class="ml-1 opacity-55">{trade.role}</span>{/if}
								</span>
								<span class="tabular-nums opacity-75"
									>{t('%@ sh', compactVolume(trade.shares, locale()))}</span
								>
								<span class="text-xs text-muted-foreground">{tLabel(day(trade.date))}</span>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
		{#if Date.parse(vm.asOf) > 0}
			<p class="mt-4 text-footnote text-muted-foreground">
				{t('as of %@', dayText(vm.asOf, true))}
			</p>
		{/if}
	</vigil.Panel>
{/if}
