<script lang="ts">
	// stock.EarningsTab + EarningsEventRow
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { EmptyState, NativeButton, SectionCard } from '#lib/components/norviq/index.js';
	import { VisualizerCard } from '#lib/features/portfolio/earningsviz/index.js';
	import { staggerOnMount } from '#lib/motion.js';
	import { openTranscript } from '../panels.svelte.js';
	import type { DetailViewModel } from '../detail.js';
	import TroubleNote from './TroubleNote.svelte';

	let { vm }: { vm: DetailViewModel } = $props();
	const earnings = $derived(vm.earnings);
</script>

<div class="mt-6">
	{#if earnings.trouble === 'refused'}
		<!-- The API locks the visualizer and the history alike. -->
		<TroubleNote trouble="refused" />
	{:else}
		{#if vm.earningsVisualizer}<VisualizerCard
				vm={vm.earningsVisualizer}
				portfolio={vm.portfolio}
			/>{/if}
		<SectionCard title={t('Earnings history')}>
			{#if earnings.streakHeadline !== ''}
				<p
					class={['stock-earnings-streak mt-2 text-sm font-semibold', earnings.streakTone]}
					data-earnings-streak
				>
					{tLabel(earnings.streakHeadline)}
				</p>
			{/if}
			{#if earnings.hasData}
				<div
					class="stock-earnings-list mt-4 space-y-3"
					{@attach staggerOnMount(':scope > div', 35)}
				>
					{#each earnings.events as event, i (i)}
						<div class="stock-earnings-row glass-card p-4 md:p-5">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div>
									<p class="stock-earnings-date">{tLabel(event.date)}</p>
									<dl class="stock-earnings-metrics mt-3 grid gap-2 sm:grid-cols-2">
										<div>
											<dt class="text-xs text-muted-foreground">{t('EPS actual / est.')}</dt>
											<dd class="spring-pop font-semibold" data-motion="spring">
												{event.epsActual} / {event.epsEstimated}
											</dd>
										</div>
										<div>
											<dt class="text-xs text-muted-foreground">{t('Revenue actual / est.')}</dt>
											<dd class="spring-pop font-semibold" data-motion="spring">
												{event.revenueActual} / {event.revenueEstimated}
											</dd>
										</div>
										{#if event.surprise !== ''}
											<div>
												<dt class="text-xs text-muted-foreground">{t('Surprise')}</dt>
												<dd class="font-semibold">{event.surprise}</dd>
											</div>
										{/if}
										<div>
											<dt class="text-xs text-muted-foreground">{t('Result')}</dt>
											<dd class={['font-semibold', event.verdictTone]}>{tLabel(event.verdict)}</dd>
										</div>
									</dl>
								</div>
								{#if event.hasTranscript}
									<NativeButton
										class="stock-transcript-btn"
										onclick={() => openTranscript(vm.symbol, event.dateISO)}
										>{t('View transcript')}</NativeButton
									>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{:else if earnings.trouble}
				<TroubleNote trouble={earnings.trouble} inCard />
			{:else}
				<EmptyState
					title={t('No earnings on file')}
					description={t('Past quarters and transcript links will appear here.')}
				/>
			{/if}
		</SectionCard>
	{/if}
</div>
