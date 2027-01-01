<script lang="ts">
	// The headlines of a stock, and under them what retail investors say of it.
	import { tick } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		ChartPlaceholder,
		EmptyState,
		ProGateWrap,
		SecondaryButton
	} from '#lib/components/norviq/index.js';
	import { staggerOnMount } from '#lib/motion.js';
	import type { NewsArticleVM, NewsTabVM, SentimentTabVM } from '../detail.js';
	import Later from './Later.svelte';
	import SentimentTab from './SentimentTab.svelte';
	import StockPart from './StockPart.svelte';
	import TroubleNote from './TroubleNote.svelte';

	let {
		vm,
		symbol,
		sentiment
	}: {
		vm: NewsTabVM;
		symbol: string;
		/** Streamed; null for a free account, which gets the lock in its place. */
		sentiment: Promise<SentimentTabVM> | SentimentTabVM | null;
	} = $props();

	/** So few that a phone has the sentiment in reach. */
	const FIRST = 8;
	/** The stock whose articles are all shown. */
	let all = $state('');
	const articles = $derived(all === symbol ? vm.articles : vm.articles.slice(0, FIRST));
	let list = $state<HTMLElement>();
	async function showAll() {
		all = symbol;
		await tick();
		// The button is gone: the reader goes on with the first article it brought.
		(list?.children[FIRST] as HTMLElement | undefined)?.focus({ preventScroll: true });
	}

	/** stockNewsArticleViewURL: url.Values.Encode() sorts keys. */
	function viewURL(a: NewsArticleVM): string {
		const values: [string, string][] = [
			['headline', a.headline],
			...(a.symbol !== '' ? ([['symbol', a.symbol]] as [string, string][]) : []),
			['url', a.url]
		];
		return '/news/view?' + new URLSearchParams(values).toString();
	}
</script>

{#snippet inner(article: NewsArticleVM)}
	<div class="flex items-center gap-2 text-xs text-muted-foreground">
		<span>{article.source}</span>
		{#if article.date !== ''}
			<span aria-hidden="true">·</span>
			<time datetime={article.dateISO}>{tLabel(article.date)}</time>
		{/if}
	</div>
	<h3 class="news-card-headline mt-2 text-base leading-snug font-semibold">{article.headline}</h3>
{/snippet}

<StockPart id="headlines" title={t('Headlines')}>
	{#if vm.hasData}
		<div
			class="space-y-3"
			bind:this={list}
			{@attach staggerOnMount(':scope > a, :scope > article', 30)}
		>
			{#each articles as article, i (i)}
				{#if article.url !== ''}
					<a
						href={viewURL(article)}
						class="news-card glass-card block p-5 transition hover:brightness-[1.02]"
						target="_blank"
						rel="noopener noreferrer"
					>
						{@render inner(article)}
					</a>
				{:else}
					<article class="news-card glass-card p-5" tabindex="-1">
						{@render inner(article)}
					</article>
				{/if}
			{/each}
		</div>
		{#if articles.length < vm.articles.length}
			<SecondaryButton class="mt-3 w-auto px-5" onclick={showAll}>{t('Show more')}</SecondaryButton>
		{/if}
	{:else if vm.trouble}
		<TroubleNote trouble={vm.trouble} />
	{:else}
		<EmptyState
			title={t('No news yet')}
			description={t('Recent headlines for this symbol will appear here.')}
		/>
	{/if}
</StockPart>

<!-- The id is where the address of the old tab leads to (oldStockTab). -->
<StockPart id="sentiment" title={t('Sentiment')} later={sentiment !== null}>
	{#if sentiment}
		<Later from={sentiment} of={symbol}>
			{#snippet children(tab)}<SentimentTab vm={tab} />{/snippet}
		</Later>
	{:else}
		<div class="locked">
			<ProGateWrap isPro={false} featureName={t('Sentiment')}><ChartPlaceholder /></ProGateWrap>
		</div>
	{/if}
</StockPart>

<style>
	/* The lock takes the room it needs, instead of that of what is behind it. */
	.locked :global(> .pro-gate-wrap) {
		display: grid;
		margin-top: 0;
	}
	.locked :global(> .pro-gate-wrap > *) {
		grid-area: 1 / 1;
	}
	.locked :global(> .pro-gate-wrap > .pro-gate-overlay) {
		position: relative;
		margin-top: 0;
	}
</style>
