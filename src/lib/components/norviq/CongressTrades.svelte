<script lang="ts">
	// components.CongressTrades(vm) — the per-symbol list; no-op when !vm.present.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { CongressVM } from './market-signals.js';

	let { vm }: { vm: CongressVM } = $props();
</script>

{#if vm.present}
	<table class="w-full text-left text-sm" data-market-signal="congress">
		<thead class="text-muted-foreground">
			<tr>
				<th scope="col" class="py-2 font-medium">{t('Filer')}</th>
				<th scope="col" class="py-2 font-medium">{t('Chamber')}</th>
				<th scope="col" class="py-2 font-medium">{t('Type')}</th>
				<th scope="col" class="py-2 font-medium">{t('Amount')}</th>
				<th scope="col" class="py-2 font-medium">{t('Traded')}</th>
			</tr>
		</thead>
		<tbody>
			{#each vm.trades as trade, i (i)}
				<tr class="border-t border-border">
					<td class="py-2">{trade.politician}</td>
					<td class="py-2">{tLabel(trade.chamber)}</td>
					<td class="py-2">{tLabel(trade.type)}</td>
					<td class="py-2 tabular-nums">{trade.amountRange}</td>
					<td class="py-2 whitespace-nowrap">{tLabel(trade.transactionDate)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}
