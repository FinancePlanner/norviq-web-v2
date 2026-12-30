<script lang="ts">
	import SkeletonBlock from '#lib/components/norviq/SkeletonBlock.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import ShareSet from '#lib/features/cadence/share/ShareSet.svelte';
	import { pickHref } from '#lib/features/cadence/share/model.js';
	import { cadenceCopy } from '#lib/features/stock/cadence/model.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Share stocks')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page">
	<vigil.ModernPageHeader
		title={t('Share stocks')}
		subtitle={t('One image and one text per stock, ready to post.')}
	>
		{#snippet meta()}
			<a class="text-sm font-medium underline" href={pickHref(data.symbols)}>{t('Choose stocks')}</a
			>
		{/snippet}
	</vigil.ModernPageHeader>
	{#await data.share}
		<div class="flex flex-col gap-4" aria-busy="true" aria-label={t('Loading Cadence')}>
			{#each data.symbols as s (s)}
				<SkeletonBlock heightClass="h-64 rounded-lg" />
			{/each}
		</div>
	{:then vm}
		<!-- Keyed: another set starts from its own texts and images. -->
		{#key data.symbols.join()}
			<ShareSet {vm} lang={locale()} />
		{/key}
	{/await}
	<p class="mt-6 text-xs text-muted-foreground">{tLabel(cadenceCopy.disclaimer)}</p>
</div>
