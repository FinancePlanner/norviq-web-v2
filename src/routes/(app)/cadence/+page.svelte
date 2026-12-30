<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import Share2 from '@lucide/svelte/icons/share-2';
	import SkeletonBlock from '#lib/components/norviq/SkeletonBlock.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import CadenceZonesList from '#lib/features/cadence/zones/CadenceZonesList.svelte';
	import type { MarketMoodModel } from '#lib/features/insights/markets/mood/view.js';
	import { cadenceCopy } from '#lib/features/stock/cadence/model.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { PrimaryButton, SecondaryButton } from '#lib/components/norviq/index.js';
	import { MAX_SHARE_STOCKS, parseSymbols, shareHref } from '#lib/features/cadence/share/model.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Picking stocks to share. The page stays mounted when the list switches, so
	// picks from holdings and watchlist add up; Back from the share page finds them in its URL.
	// svelte-ignore state_referenced_locally
	let picked = $state<string[]>(data.pick);
	// svelte-ignore state_referenced_locally
	let picking = $state(data.pick.length > 0);
	afterNavigate(({ type, from }) => {
		if (type !== 'popstate' || from?.route.id !== '/(app)/cadence/share') return;
		picked = parseSymbols(from.url.searchParams.get('symbols'));
		picking = picked.length > 0;
	});
	function stopPicking() {
		picking = false;
		picked = [];
	}

	// Switching lists loads the mood again. The last one stays up meanwhile, so
	// the line does not vanish and move the list.
	let mood = $state<MarketMoodModel | null>(null);
	$effect(() => {
		let current = true;
		void data.mood.then((m) => {
			if (current) mood = m;
		});
		return () => {
			current = false;
		};
	});

	const scopes = [
		{ key: 'holdings', label: t('Holdings') },
		{ key: 'watchlist', label: t('Watchlist') }
	] as const;
</script>

<svelte:head>
	<title>{t('Cadence')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet shareAction()}
	{#if picking}
		<SecondaryButton onclick={stopPicking}>{t('Cancel')}</SecondaryButton>
	{:else}
		{#await data.zones then vm}
			{#if vm.model && !vm.model.isEmpty}
				<SecondaryButton onclick={() => (picking = true)}>
					<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
					{t('Share stocks')}
				</SecondaryButton>
			{/if}
		{/await}
	{/if}
{/snippet}

<div class="app-page-content vigil-deck-page">
	<vigil.ModernPageHeader
		title={t('Cadence')}
		subtitle={t('Where each of your stocks sits against its own history.')}
		actions={shareAction}
	/>
	<nav class="segmented-control mb-4 w-fit" aria-label={t('List')}>
		{#each scopes as s (s.key)}
			<a
				href={`/cadence?scope=${s.key}`}
				class={['segmented-link', data.scope === s.key && 'segmented-link-active']}
				aria-current={data.scope === s.key ? 'page' : undefined}
				data-sveltekit-noscroll
			>
				{tLabel(s.label)}
			</a>
		{/each}
	</nav>
	{#if mood}
		<p class="mb-4 text-sm text-muted-foreground" data-market-mood-line>
			<a class="hover:text-foreground hover:underline" href="/markets"
				>{t('Market mood')}:
				<span class="font-semibold text-foreground tabular-nums">{mood.score}</span>
				{[tLabel(mood.band), mood.asOf && t('Close of %@', tLabel(mood.asOf))]
					.filter(Boolean)
					.join(' · ')}</a
			>
		</p>
	{/if}
	{#await data.zones}
		<div class="flex flex-col gap-4" aria-busy="true" aria-label={t('Loading Cadence')}>
			{#each [0, 1, 2] as i (i)}
				<SkeletonBlock heightClass="h-32 rounded-lg" />
			{/each}
		</div>
	{:then vm}
		<CadenceZonesList {vm} scope={data.scope} locale={locale()} {picking} bind:picked />
	{/await}
	{#if picking}
		<div
			class="glass-card sticky bottom-2 z-10 mt-4 flex items-center justify-between gap-3 p-3 md:bottom-4"
			data-testid="share-bar"
		>
			<p class="text-sm" role="status">
				{t('%@ of %@ picked', picked.length, MAX_SHARE_STOCKS)}
			</p>
			<PrimaryButton
				href={picked.length > 0 ? shareHref(picked) : undefined}
				disabled={picked.length === 0}
			>
				{t('Next')}
			</PrimaryButton>
		</div>
	{/if}
	<p class="mt-6 text-xs text-muted-foreground">{tLabel(cadenceCopy.disclaimer)}</p>
</div>
