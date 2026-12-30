<script lang="ts">
	import { page } from '$app/state';
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import { comparisonHref } from '#lib/features/insights/markets/comparison.js';
	import { parseComparisonSlug } from '#lib/features/insights/markets/comparison-path.js';
	import PublicNav from '#lib/features/public/stock/PublicNav.svelte';
	import { t } from '#lib/i18n/context.svelte.js';

	const missing = $derived(page.status === 404);
	const makeURL = $derived(comparisonHref(parseComparisonSlug(page.params.slug ?? '') ?? []));
</script>

<svelte:head>
	<title>{t('Compare companies')} · Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main id="main-content" class="mx-auto w-full max-w-xl px-6 py-10">
	<PublicNav logIn={t('Log in')} signUp={t('Sign up')} />
	<h1 class="text-2xl font-semibold">
		{missing ? t("This comparison isn't available") : t("Couldn't load this comparison")}
	</h1>
	<p class="mt-2 text-muted-foreground">
		{missing ? t('Nobody has made it yet, or the link may be wrong.') : t('Try again in a minute.')}
	</p>
	{#if missing}
		<PrimaryButton href={makeURL} class="mt-6">{t('Make your own')}</PrimaryButton>
	{/if}
</main>
