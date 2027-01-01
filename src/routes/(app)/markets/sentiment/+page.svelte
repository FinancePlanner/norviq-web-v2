<script lang="ts">
	// markets.SentimentPage + markets.SentimentBoard
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import SkeletonBlock from '#lib/components/norviq/SkeletonBlock.svelte';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import * as card from '#lib/components/norviq/tui/card/index.js';
	import { SentimentBadge } from '#lib/components/norviq/index.js';
	import type { SentimentRowVM } from '#lib/features/insights/markets/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('News sentiment')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet sentimentCard(title: string, subtitle: string, rows: SentimentRowVM[])}
	<card.Card>
		<card.Header class="p-(--card-pad) pb-0">
			<card.Title level={2} class="nq-panel-title">{title}</card.Title>
			<card.Description>{tLabel(subtitle)}</card.Description>
		</card.Header>
		<card.Content class="p-(--card-pad)">
			{#if rows.length === 0}
				<p class="text-sm text-muted-foreground">{t('Nothing to show yet.')}</p>
			{:else}
				<ul class="divide-y divide-border">
					{#each rows as row, i (i)}
						<li class="flex items-center justify-between gap-3 py-2">
							<div class="min-w-0">
								<a href={row.detailURL} class="font-semibold hover:underline">{row.symbol}</a>
								<MetaLine items={[row.volumeLabel, row.postCount]} />
							</div>
							<div class="flex items-center gap-2">
								{#if row.hasDelta}
									<span
										class={[
											'text-xs tabular-nums',
											row.deltaUp && 'text-[var(--color-gain)]',
											!row.deltaUp && 'text-[var(--color-loss)]'
										]}
									>
										{tLabel(row.deltaLabel)}
									</span>
								{/if}
								<SentimentBadge vm={row.badge} />
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</card.Content>
	</card.Card>
{/snippet}

<div class="app-page-content vigil-deck-page markets-page">
	<vigil.ModernPageHeader title={t('News sentiment')} />
	<div id="markets-sentiment">
		{#await data.board}
			<div class="grid gap-(--card-pad) md:grid-cols-2">
				{#each [0, 1, 2, 3] as i (i)}
					<SkeletonBlock heightClass="h-56 rounded-lg" />
				{/each}
			</div>
		{:then vm}
			{#if !vm.hasData}
				<div class="rounded-lg border border-dashed border-border p-8 text-center">
					<p class="text-sm text-muted-foreground">{tLabel(vm.emptyReason)}</p>
				</div>
			{:else}
				<div class="grid gap-(--card-pad) md:grid-cols-2">
					{@render sentimentCard(
						t('Most in the news'),
						t('Most headlines relative to their own normal volume.'),
						vm.mostDiscussed
					)}
					{@render sentimentCard(
						t('Biggest swings'),
						t('Largest day-over-day change in tone.'),
						vm.biggestSwings
					)}
					{@render sentimentCard(
						t('Most bullish'),
						t('Where the headlines lean positive.'),
						vm.bullish
					)}
					{@render sentimentCard(
						t('Most bearish'),
						t('Where the headlines lean negative.'),
						vm.bearish
					)}
				</div>
				<p class="mt-6 text-xs text-muted-foreground">
					{t(
						'Sentiment reflects the tone of news headlines, not whether they are right. It is not investment advice. Measured %@.',
						vm.asOf
					)}
				</p>
			{/if}
		{/await}
	</div>
</div>
