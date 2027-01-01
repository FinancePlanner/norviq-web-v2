<script lang="ts">
	// stock.OwnershipTab — the public ticker page's cards, asked for more rows.
	import { t } from '#lib/i18n/context.svelte.js';
	import {
		CongressTrades,
		EmptyState,
		InsiderActivity,
		InstitutionalOwnership,
		SectionCard
	} from '#lib/components/norviq/index.js';
	import type { OwnershipTabVM } from '../detail.js';
	import TroubleNote from './TroubleNote.svelte';

	let { vm }: { vm: OwnershipTabVM } = $props();
</script>

<div class="stock-ownership-tab mt-6 space-y-4">
	{#if vm.trouble}
		<TroubleNote
			trouble={vm.trouble}
			text={t('Ownership opens once your plan is known. It could not be checked just now.')}
		/>
	{:else}
		{#if vm.insider.present}
			<SectionCard title={t('Insider activity')}><InsiderActivity vm={vm.insider} /></SectionCard>
		{/if}
		{#if vm.institutional.present}
			<SectionCard title={t('Institutional ownership')}
				><InstitutionalOwnership vm={vm.institutional} /></SectionCard
			>
		{/if}
		{#if vm.congress.present}
			<SectionCard title={t('Congressional trades')}
				><CongressTrades vm={vm.congress} /></SectionCard
			>
		{/if}
		{#if !vm.hasData}
			<EmptyState
				title={t('No ownership filings')}
				description={t(
					'Insider filings, 13F holders and congressional disclosures will appear here once they are published for this symbol.'
				)}
			/>
		{/if}
	{/if}
</div>
