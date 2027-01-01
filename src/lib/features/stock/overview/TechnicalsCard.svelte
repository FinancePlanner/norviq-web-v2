<script lang="ts">
	// The technical signals as rows. Their 52-week range is not here: the header has one.
	import type { TechnicalsVM } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import FigureRows from './FigureRows.svelte';

	let { vm }: { vm: TechnicalsVM } = $props();

	const tones: Record<string, 'up' | 'down'> = { positive: 'up', negative: 'down' };
	const rows = $derived([
		...(vm.trendLabel ? [{ label: t('Trend'), value: tLabel(vm.trendLabel) }] : []),
		...(vm.crossLabel
			? [
					{
						label: t('Moving averages'),
						value: tLabel(vm.crossLabel),
						tone: tones[vm.crossTone ?? '']
					}
				]
			: []),
		...(vm.hasRSI
			? [
					{
						label: 'RSI',
						value: [vm.rsi, vm.rsiHint && tLabel(vm.rsiHint)].filter(Boolean).join(', '),
						tone: tones[vm.rsiTone ?? '']
					}
				]
			: []),
		...(vm.hasMACD
			? [{ label: 'MACD', value: tLabel(vm.macdLabel), tone: tones[vm.macdTone ?? ''] }]
			: [])
	]);
</script>

{#if vm.present && rows.length > 0}
	<vigil.Panel class="stock-card" titleID="stock-technicals-title">
		<vigil.PanelHeader id="stock-technicals-title" title={t('Technicals')} />
		<FigureRows {rows} />
		{#if vm.asOf}
			<p class="mt-3 text-footnote text-muted-foreground">{t('as of %@', vm.asOf)}</p>
		{/if}
	</vigil.Panel>
{/if}
