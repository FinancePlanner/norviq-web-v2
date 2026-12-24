<script lang="ts">
	// The Cadence tab on a stock: where its price sits against its own
	// history. Mirrors iOS's CadenceStockTab. One response carries all four
	// timeframes, so the chips are client state with no refetch.
	import Lock from '@lucide/svelte/icons/lock';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { SecondaryButton, SubmitButton } from '#lib/components/norviq/index.js';
	import { shareImage } from '#lib/components/norviq/share-image.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import CadenceChart from './CadenceChart.svelte';
	import CadenceZoneBadge from './CadenceZoneBadge.svelte';
	import {
		cadenceCopy,
		cadencePrice,
		cadenceTabModel,
		shareTitle,
		TIMEFRAMES,
		timeframeTitle
	} from './model.js';
	import type { CadenceTabVM } from './types.js';

	let {
		vm,
		symbol,
		currency,
		isHeld,
		isPro
	}: {
		vm: CadenceTabVM;
		symbol: string;
		/** The listing currency; anything that is not a code shows plain numbers. */
		currency: string;
		/** An open position: a pending answer then means missing prices, not a stock Cadence doesn't follow. */
		isHeld: boolean;
		isPro: boolean;
	} = $props();

	let selected = $state('M');
	// Monthly is the free timeframe; a lapsed plan falls back to it.
	const timeframe = $derived(isPro ? selected : 'M');
	const model = $derived(vm.detail ? cadenceTabModel(vm.detail, timeframe, { isPro }) : null);
	const price = (v: number) => cadencePrice(v, currency, locale());

	let watchlist = $state<'idle' | 'adding' | 'added' | 'failed'>('idle');
	let sharing = $state(false);
	let shareFailed = $state(false);

	async function share() {
		if (!model || sharing) return;
		sharing = true;
		shareFailed = false;
		const result = await shareImage({
			url: `/portfolio/${encodeURIComponent(symbol.toLowerCase())}/cadence/card.png`,
			fileName: `norviq-cadence-${symbol.toLowerCase()}.png`,
			text: shareTitle(model)
		});
		shareFailed = result === 'failed';
		sharing = false;
	}
</script>

{#snippet message(title: string, body: string)}
	<p class="font-semibold">{title}</p>
	<p class="mt-2 text-sm text-muted-foreground">{body}</p>
{/snippet}

<div class="mt-6 flex flex-col gap-4" data-testid="cadence-tab">
	{#if !model}
		<section class="glass-card p-4 md:p-5" role="alert">
			{@render message(cadenceCopy.errorTitle, vm.error)}
			<SecondaryButton class="mt-4" onclick={() => invalidateAll()}
				>{t('Try again')}</SecondaryButton
			>
		</section>
	{:else}
		{#if model.state !== 'notCovered'}
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="segmented-control" role="group" aria-label={t('Timeframe')}>
					{#each TIMEFRAMES as tf (tf)}
						{#if tf !== 'M' && !isPro}
							<a href="/settings/subscription" class="segmented-link gap-1">
								{tLabel(timeframeTitle(tf))}
								<Lock class="h-3 w-3" aria-hidden="true" data-lucide="icon" />
								<span class="sr-only">{t('Part of Pro')}</span>
							</a>
						{:else}
							<button
								type="button"
								class={['segmented-link', timeframe === tf && 'segmented-link-active']}
								aria-pressed={timeframe === tf}
								onclick={() => (selected = tf)}
							>
								{tLabel(timeframeTitle(tf))}
							</button>
						{/if}
					{/each}
				</div>
				<!-- The card is the monthly reading, the one every plan includes. -->
				{#if model.shareable && timeframe === 'M'}
					<SecondaryButton onclick={share} disabled={sharing} aria-busy={sharing}>
						<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
						{t('Share')}
					</SecondaryButton>
				{/if}
			</div>
			{#if shareFailed}
				<p class="text-sm text-muted-foreground" role="status">
					{t("Couldn't make the share card. Try again.")}
				</p>
			{/if}
		{/if}

		<section
			class={['glass-card p-4 md:p-5', model.headline?.isGolden && 'cadence-golden']}
			aria-label={t('Cadence')}
		>
			{#if model.state === 'notCovered'}
				<p class="font-semibold">{tLabel(cadenceCopy.notCoveredTitle(model.symbol))}</p>
				{#if isHeld}
					<p class="mt-2 text-sm text-muted-foreground">
						{tLabel(cadenceCopy.notCoveredHeld(model.symbol))}
					</p>
				{:else if watchlist === 'added'}
					<p class="mt-2 text-sm text-muted-foreground" role="status">
						{tLabel(cadenceCopy.watchlistAdded)}
					</p>
				{:else}
					<p class="mt-2 text-sm text-muted-foreground">{tLabel(cadenceCopy.watchlistPrompt)}</p>
					{#if watchlist === 'failed'}
						<p class="mt-2 text-sm text-[var(--color-warning)]" role="alert">
							{tLabel(cadenceCopy.watchlistFailed)}
						</p>
					{/if}
					<form
						method="POST"
						action="/portfolio/watchlist?/add"
						class="mt-4"
						use:enhance={() => {
							watchlist = 'adding';
							return ({ result }) => {
								watchlist = result.type === 'success' ? 'added' : 'failed';
							};
						}}
					>
						<input type="hidden" name="symbol" value={model.symbol} />
						<SubmitButton disabled={watchlist === 'adding'} loading={watchlist === 'adding'}>
							{t('Add to watchlist')}
						</SubmitButton>
					</form>
				{/if}
			{:else if model.state === 'locked'}
				{@render message(cadenceCopy.lockedTitle, cadenceCopy.lockedBody)}
				<SecondaryButton class="mt-4" href="/settings/subscription">{t('See Pro')}</SecondaryButton>
			{:else if model.state === 'updatingPlan'}
				{@render message(cadenceCopy.updatingTitle, cadenceCopy.updatingBody)}
				<SecondaryButton class="mt-4" onclick={() => invalidateAll()}
					>{t('Try again')}</SecondaryButton
				>
			{:else if model.state === 'noReading' || !model.headline}
				{@render message(cadenceCopy.noReadingTitle, model.noReadingBody)}
			{:else}
				{@const headline = model.headline}
				<div class="flex flex-wrap items-center gap-2">
					<CadenceZoneBadge kind={headline.kind} />
				</div>
				{#if headline.explanation}
					<p class="mt-2 text-sm text-muted-foreground">{tLabel(headline.explanation)}</p>
				{/if}
				{#if headline.comparison}
					<p class="mt-3 text-body font-semibold">{tLabel(headline.comparison)}</p>
				{/if}
				{#if headline.previousNote}
					<p class="mt-1 text-sm text-muted-foreground">{tLabel(headline.previousNote)}</p>
				{/if}
				<p class="mt-1 text-sm text-muted-foreground tabular-nums">{tLabel(headline.basisLine)}</p>
				{#if headline.guardNote}
					<p class="mt-1 text-sm text-muted-foreground">{tLabel(headline.guardNote)}</p>
				{/if}
				{#if headline.guardUncheckedNote}
					<p class="mt-1 text-sm text-muted-foreground">{tLabel(headline.guardUncheckedNote)}</p>
				{/if}
				<div class="cadence-rule mt-4 pt-4">
					<CadenceChart {model} {price} />
				</div>
			{/if}
		</section>
	{/if}

	<p class="text-xs text-muted-foreground">{tLabel(cadenceCopy.disclaimer)}</p>
</div>

<style>
	button.segmented-link {
		border: 0;
		background: none;
		cursor: pointer;
	}
	button.segmented-link.segmented-link-active {
		background: var(--color-card-bg);
	}
	/* The only gold besides the chart marker: a hairline when the zone is 4x or 3x. */
	.cadence-golden {
		border-color: var(--color-tint);
	}
	.cadence-rule {
		border-top: 1px solid var(--border);
	}
</style>
