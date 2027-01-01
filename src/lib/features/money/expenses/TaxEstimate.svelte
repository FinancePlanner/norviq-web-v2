<script lang="ts">
	// The tax estimate, streamed after the page.
	import { MetaLine } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import HeadAction from './HeadAction.svelte';
	import type { TaxTeaserVM } from './vm.js';

	let { teaser }: { teaser: Promise<TaxTeaserVM> } = $props();
</script>

{#snippet head(action: string)}
	<vigil.PanelHeader title={t('Tax estimate')}>
		{#snippet trailing()}
			{#if action}<HeadAction href="/tax">{t(action)}</HeadAction>{/if}
		{/snippet}
	</vigil.PanelHeader>
{/snippet}

<section id="expenses-tax-teaser" class="text-subhead">
	{#await teaser}
		{@render head('')}
		<p class="text-muted-foreground">{t('Loading estimates…')}</p>
	{:then tax}
		{#if tax.loadError}
			{@render head('Open tax strategy')}
			<p class="text-muted-foreground">{t('Tax estimates unavailable.')}</p>
		{:else if !tax.hasData}
			{@render head('Set up tax profile')}
			<p class="text-muted-foreground">
				{t('Complete your tax profile to see estimates for your country.')}
			</p>
		{:else}
			{@render head('Full tax dashboard')}
			<MetaLine
				class="text-footnote text-muted-foreground"
				items={[tax.jurisdiction, tax.taxYear]}
			/>
			<dl class="mt-2 space-y-1">
				{#if tax.estimatedDrag}
					<div class="flex justify-between gap-3">
						<dt class="text-muted-foreground">{t('Est. tax drag')}</dt>
						<dd class="font-semibold tabular-nums">{tax.estimatedDrag}</dd>
					</div>
				{/if}
				{#if tax.netBenefit}
					<div class="flex justify-between gap-3">
						<dt class="text-muted-foreground">{t('Potential net benefit')}</dt>
						<dd class="font-semibold tabular-nums">{tax.netBenefit}</dd>
					</div>
				{/if}
			</dl>
			{#if tax.optimization}
				<p class="mt-2 text-footnote text-muted-foreground">{tLabel(tax.optimization)}</p>
			{/if}
		{/if}
	{/await}
</section>
