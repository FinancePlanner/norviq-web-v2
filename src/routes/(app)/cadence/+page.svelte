<script lang="ts">
	import SkeletonBlock from '#lib/components/norviq/SkeletonBlock.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import CadenceZonesList from '#lib/features/cadence/zones/CadenceZonesList.svelte';
	import { cadenceCopy } from '#lib/features/stock/cadence/model.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const scopes = [
		{ key: 'holdings', label: t('Holdings') },
		{ key: 'watchlist', label: t('Watchlist') }
	] as const;
</script>

<svelte:head>
	<title>{t('Cadence')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page">
	<vigil.ModernPageHeader
		title={t('Cadence')}
		subtitle={t('Where each of your stocks sits against its own history.')}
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
	{#await data.mood then mood}
		{#if mood}
			<p class="mb-4 text-sm text-muted-foreground" data-market-mood-line>
				<a class="hover:text-foreground hover:underline" href="/markets"
					>{t('Market mood')}:
					<span class="font-semibold text-foreground tabular-nums">{mood.score}</span>
					{tLabel(mood.band)}</a
				>
			</p>
		{/if}
	{/await}
	{#await data.zones}
		<div class="flex flex-col gap-4" aria-busy="true" aria-label={t('Loading Cadence')}>
			{#each [0, 1, 2] as i (i)}
				<SkeletonBlock heightClass="h-32 rounded-lg" />
			{/each}
		</div>
	{:then vm}
		<CadenceZonesList {vm} scope={data.scope} locale={locale()} />
	{/await}
	<p class="mt-6 text-xs text-muted-foreground">{tLabel(cadenceCopy.disclaimer)}</p>
</div>
