<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import DipList from '#lib/features/dips/DipList.svelte';
	import { dipsHref, parseRef } from '#lib/features/dips/model.js';
	import type { DipRef } from '#lib/features/dips/types.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The comparison lives in the address bar. replaceState leaves `page.url` as
	// it was and puts the new address in `page.shallow`.
	const ref = $derived(parseRef((page.shallow?.url ?? page.url).searchParams.get('ref')));

	function choose(next: DipRef) {
		// Its replacement, goto({ shallow: true }), counts as a page view and asks for
		// new achievements each time. Choosing a comparison should send nothing.
		// oxlint-disable-next-line typescript/no-deprecated
		void replaceState(dipsHref(data.scope, next), page.state);
	}
</script>

<svelte:head>
	<title>{t('Dip Finder')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page">
	<vigil.ModernPageHeader
		title={t('Dip Finder')}
		subtitle={t('How far each of your stocks sits below its usual price, or its high.')}
	/>
	<DipList dips={data.dips} scope={data.scope} {ref} onref={choose} />
	<p class="mt-6 max-w-3xl text-xs text-muted-foreground">
		{t(
			'Distances use closing prices, adjusted for splits. Dividends are not counted. A fall can have a good reason: check what changed at the company. Not financial advice.'
		)}
	</p>
</div>
