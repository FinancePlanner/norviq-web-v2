<script lang="ts">
	// What the holding is worth, against what it cost; or that it did not load.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { DetailViewModel, QuoteVM } from '../detail.js';
	import Change from './Change.svelte';
	import FigureRows from './FigureRows.svelte';

	let { vm, quote }: { vm: DetailViewModel; quote: QuoteVM } = $props();
</script>

<vigil.Panel class="stock-card" titleID="stock-position-title">
	<vigil.PanelHeader id="stock-position-title" title={t('Your position')} />
	{#if vm.holdingUnknown}
		<p class="text-subhead text-muted-foreground">{t('Could not load holding.')}</p>
	{:else}
		<p class="text-title2 font-semibold tabular-nums">{quote.positionValue}</p>
		<p class="mb-3 text-subhead">
			<Change change={quote.positionGain} basis={t('since you bought')} />
		</p>
		<div class="border-t border-border">
			<FigureRows
				rows={[
					{
						label: t('Today'),
						value: quote.positionToday?.text ?? '—',
						tone: quote.positionToday?.direction
					},
					{ label: t('Shares'), value: vm.shares },
					{ label: t('Buy price'), value: vm.buyPrice },
					{ label: t('Cost basis'), value: quote.costBasis },
					{ label: t('Bought'), value: tLabel(vm.buyDate) || '—' }
				]}
			/>
		</div>
	{/if}
</vigil.Panel>
