<script lang="ts">
	// stock.StatementsTab
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { EmptyState, SectionCard } from '#lib/components/norviq/index.js';
	import StatementTable from './StatementTable.svelte';
	import type { StatementsTabVM } from '../detail.js';
	import TroubleNote from './TroubleNote.svelte';

	let { vm }: { vm: StatementsTabVM } = $props();
</script>

{#if vm.trouble}
	<TroubleNote trouble={vm.trouble} />
{:else}
	<div class="mt-6 grid gap-4 lg:grid-cols-2">
		<SectionCard title={t('Balance sheet')}>
			{#if vm.balanceSheet.length > 0}
				{#if vm.balancePeriod !== ''}<p class="stock-statement-period">
						{tLabel(vm.balancePeriod)}
					</p>{/if}
				<StatementTable rows={vm.balanceSheet} />
			{:else if vm.troubles.balanceSheet}
				<TroubleNote trouble={vm.troubles.balanceSheet} inCard />
			{:else}
				<EmptyState
					title={t('No balance sheet data')}
					description={t('Annual balance sheet figures will appear here.')}
				/>
			{/if}
		</SectionCard>
		<SectionCard title={t('Cash flow')}>
			{#if vm.cashFlow.length > 0}
				{#if vm.cashFlowPeriod !== ''}<p class="stock-statement-period">
						{tLabel(vm.cashFlowPeriod)}
					</p>{/if}
				<StatementTable rows={vm.cashFlow} />
			{:else if vm.troubles.cashFlow}
				<TroubleNote trouble={vm.troubles.cashFlow} inCard />
			{:else}
				<EmptyState
					title={t('No cash flow data')}
					description={t('Annual cash flow figures will appear here.')}
				/>
			{/if}
		</SectionCard>
		<div class="lg:col-span-2">
			<SectionCard title={t('Key ratios')}>
				{#if vm.ratioRows.length > 0}
					{#if vm.ratiosPeriod !== ''}<p class="stock-statement-period">
							{tLabel(vm.ratiosPeriod)}
						</p>{/if}
					<StatementTable rows={vm.ratioRows} />
				{:else if vm.troubles.ratios}
					<TroubleNote trouble={vm.troubles.ratios} inCard />
				{:else}
					<EmptyState
						title={t('No ratio data')}
						description={t('Profitability and valuation ratios will appear here.')}
					/>
				{/if}
			</SectionCard>
		</div>
	</div>
{/if}
