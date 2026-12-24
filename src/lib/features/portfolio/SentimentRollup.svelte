<script lang="ts">
	// pages/portfolio/sentiment_rollup.templ
	import { t } from '#lib/i18n/context.svelte.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import SentimentBadge from '#lib/components/norviq/SentimentBadge.svelte';
	import type { SentimentRollupVM } from './sentiment.js';

	let { vm }: { vm: SentimentRollupVM } = $props();
</script>

{#if vm.show}
	<div class="portfolio-sentiment-rollup mt-4 rounded-lg border border-border p-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<span class="text-footnote text-muted-foreground">{t('Retail sentiment')}</span>
				<SentimentBadge vm={vm.badge} />
			</div>
			<a href="/markets/sentiment" class="text-xs text-muted-foreground underline hover:opacity-100"
				>{t("See what's trending")}</a
			>
		</div>
		<p
			class={[
				'mt-1 text-xs',
				!vm.coverageThin && 'text-muted-foreground',
				vm.coverageThin && 'text-[var(--color-warning)]'
			]}
		>
			{#if vm.coverageThin}
				{t('Based on %@ — too thin to speak for the whole portfolio.', vm.coverageLabel)}
			{:else}
				{t('Based on %@.', vm.coverageLabel)}
			{/if}
		</p>
		{#if vm.mostBullish || vm.mostBearish}
			<MetaLine
				class="mt-1 text-xs text-muted-foreground"
				items={[vm.mostBullish, vm.mostBearish]}
			/>
		{/if}
	</div>
{/if}
