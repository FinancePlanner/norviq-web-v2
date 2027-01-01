<script lang="ts">
	// Charts of the company's figures, and its statements.
	import { t } from '#lib/i18n/context.svelte.js';
	import ChartBuilderTab from '../builder/ChartBuilderTab.svelte';
	import type { DetailViewModel } from '../detail.js';
	import StatementsTab from './StatementsTab.svelte';
	import StockPart from './StockPart.svelte';

	let { vm }: { vm: DetailViewModel } = $props();
</script>

<!-- The ids are where the addresses of the old tabs lead to (oldStockTab). -->
<StockPart id="charts" title={t('Charts')}>
	<ChartBuilderTab vm={vm.chartBuilder} symbol={vm.symbol} />
</StockPart>
<StockPart id="statements" title={t('Financial statements')}
	><StatementsTab vm={vm.statements} /></StockPart
>
