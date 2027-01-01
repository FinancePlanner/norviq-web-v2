<script lang="ts">
	// simulator.Result(vm) — internal/pages/simulator/page.templ. Swapped on its
	// own after a preview.
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { money } from '#lib/money.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import {
		cents,
		deltaBasisPoints,
		diffSentiment,
		isBuy,
		percent,
		quantity,
		type PageViewModel
	} from './vm.js';

	let { vm }: { vm: PageViewModel } = $props();
</script>

<vigil.Panel titleID="simulator-result-title">
	<vigil.PanelHeader id="simulator-result-title" title={t('What it would cost')} />
	{#if !vm.result}
		<p class="text-footnote text-muted-foreground">
			{t('Add a position and run the simulation to see the trades and the cash it would take.')}
		</p>
	{:else}
		{@const result = vm.result}
		<vigil.MetricStrip>
			<vigil.Metric
				label={t('Cash needed')}
				value={money(cents(result.totalCashNeeded), result.currency, locale())}
			/>
			<vigil.Metric
				label={t('Left over')}
				value={money(cents(result.leftoverCash), result.currency, locale())}
			/>
			<vigil.Metric label={t('Cash weight')} value={percent(result.cashBasisPoints)} />
			<vigil.Metric label={t('Positions')} value={String(result.trades.length)} />
		</vigil.MetricStrip>
		{#if result.wholeShares && result.leftoverCash > 0}
			<p class="mt-3 text-footnote text-muted-foreground">
				{t(
					'Whole-share rounding leaves %@ unspent. Allow fractional shares to deploy it.',
					money(cents(result.leftoverCash), result.currency, locale())
				)}
			</p>
		{/if}
		{#each result.warnings as warning, i (i)}
			<p class="mt-3 text-footnote text-destructive">{tLabel(warning)}</p>
		{/each}
		{#if result.trades.length > 0}
			<h3 class="mt-6 mb-2 text-footnote font-semibold">{t('Trades')}</h3>
			<vigil.DataTable>
				<thead>
					<tr>
						<th scope="col">{t('Ticker')}</th>
						<th scope="col">{t('Side')}</th>
						<th scope="col">{t('Quantity')}</th>
						<th scope="col">{t('Price')}</th>
						<th scope="col">{t('Amount')}</th>
					</tr>
				</thead>
				<tbody>
					{#each result.trades as trade, i (i)}
						<tr>
							<td>{trade.symbol}</td>
							<td
								>{#if isBuy(trade)}{t('Buy')}{:else}{t('Sell')}{/if}</td
							>
							<td>{quantity(trade.quantity)}</td>
							<td>{money(cents(trade.price), result.currency, locale())}</td>
							<td>{money(cents(trade.notional), result.currency, locale())}</td>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		{/if}
		{#if result.diff.length > 0}
			<h3 class="mt-6 mb-2 text-footnote font-semibold">{t('Against your current portfolio')}</h3>
			<vigil.DataTable>
				<thead>
					<tr>
						<th scope="col">{t('Ticker')}</th>
						<th scope="col">{t('Now')}</th>
						<th scope="col">{t('Target')}</th>
						<th scope="col">{t('Change')}</th>
					</tr>
				</thead>
				<tbody>
					{#each result.diff as row, i (i)}
						<tr>
							<td>{row.symbol}</td>
							<td>{percent(row.currentBasisPoints)}</td>
							<td>{percent(row.targetBasisPoints)}</td>
							<td
								class={[
									diffSentiment(row) === 'positive' && 'text-success',
									diffSentiment(row) === 'negative' && 'text-destructive'
								]}>{percent(deltaBasisPoints(row))}</td
							>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		{/if}
	{/if}
</vigil.Panel>
