<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import CompareCompanies from '#lib/features/insights/markets/CompareCompanies.svelte';
	import { comparisonHref, parseComparison } from '#lib/features/insights/markets/comparison.js';
	import { t } from '#lib/i18n/context.svelte.js';

	// The address holds the choice, so the Compare tab can link to one and a
	// reload keeps it.
	const symbols = $derived(parseComparison(page.url.searchParams.get('symbols')));
	const choose = (next: string[]) => goto(comparisonHref(next), { replace: true, reset: false });
</script>

<svelte:head>
	<title>{t('Compare companies')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<vigil.CanvasPage
	pageClass="markets-compare-page"
	title={t('Compare companies')}
	subtitle={t('Set two or three side by side and share the image')}
>
	<CompareCompanies {symbols} onchange={choose} />
</vigil.CanvasPage>
