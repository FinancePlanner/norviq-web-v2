<script lang="ts">
	// stock.TerminalShell / TerminalCard (stock_terminal.go). Best effort: an
	// unavailable backend renders nothing. Reads /v1/terminal-positions?ticker=
	// through the /api/v1 proxy.
	import { createQuery } from '@tanstack/svelte-query';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { formatFloat } from '#lib/format.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { mapTerminalCard, terminalCardBase } from '../lazy-cards.js';
	import type { TerminalCardVM } from '../detail.js';

	let { symbol }: { symbol: string } = $props();

	const query = createQuery(() => ({
		queryKey: ['stock-terminal', symbol],
		queryFn: async (): Promise<TerminalCardVM> => {
			const base = terminalCardBase(symbol);
			if (base.unavailable) return base;
			try {
				const res = await fetch(
					`/api/v1/terminal-positions?ticker=${encodeURIComponent(base.symbol)}`,
					{ headers: { accept: 'application/json' } }
				);
				return mapTerminalCard(base, res.ok ? await res.json() : null);
			} catch {
				return mapTerminalCard(base, null);
			}
		},
		staleTime: Infinity,
		refetchOnWindowFocus: false,
		retry: false
	}));
	const disclaimer = $derived(
		t('Terminal prices are your assumptions, not forecasts. Not financial advice.')
	);
</script>

{#if !query.data?.unavailable}
	{@const vm = query.data}
	<vigil.Panel class="stock-card" titleID="stock-terminal-title">
		<vigil.PanelHeader id="stock-terminal-title" title={t('Terminal scenario')} />
		{#if !vm}
			<!-- Holds the card's place in its row until the answer is there. -->
			<p class="text-subhead text-muted-foreground">{t('Loading…')}</p>
		{:else}
			{#if vm.hasScenario}
				{#if vm.scenarioError !== ''}
					<p class="mt-3 text-footnote text-destructive">{tLabel(vm.scenarioError)}</p>
				{:else}
					<dl class="grid grid-cols-2 gap-3">
						<div>
							<dt class="command-metric-label">{t('Terminal price')}</dt>
							<dd class="text-title3 font-semibold tabular-nums">{vm.terminalSharePrice}</dd>
						</div>
						<div>
							<dt class="command-metric-label">{t('Shares needed')}</dt>
							<dd class="text-title3 font-semibold tabular-nums">{vm.sharesNeeded}</dd>
						</div>
					</dl>
					<div class="mt-3 flex items-center gap-2">
						<div class="h-1 flex-1 overflow-hidden rounded-full bg-muted">
							<div
								class="h-full rounded-full bg-primary"
								style={`width:${formatFloat(vm.progressPct, 1)}%`}
							></div>
						</div>
						<span class="text-footnote tabular-nums">{tLabel(vm.progressLabel)}</span>
					</div>
				{/if}
				<a href="/terminal" class="link-tint mt-3 inline-block text-subhead font-semibold"
					>{t('Open terminal sizing')}</a
				>
			{:else}
				<p class="text-subhead text-muted-foreground">
					{t('No terminal scenario for %@ yet.', vm.symbol)}
				</p>
				<a href={vm.addHref} class="link-tint mt-3 inline-block text-subhead font-semibold"
					>{t('Add terminal scenario')}</a
				>
			{/if}
			<p class="mt-3 text-footnote text-muted-foreground">{tLabel(disclaimer)}</p>
		{/if}
	</vigil.Panel>
{/if}
