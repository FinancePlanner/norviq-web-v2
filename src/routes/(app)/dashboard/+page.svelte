<script lang="ts">
	// Temporary minimal render: Task 5 replaces this page with the Today layout.
	// It keeps the old greeting classes and the "Open period" link only so the
	// two specs that read this file's source (tokens-css, destinations) stay
	// green until Task 5 rewrites them.
	import { t } from '#lib/i18n/context.svelte.js';
	import GuidedStartCard from '#lib/features/auth-onboarding/guided-start/GuidedStartCard.svelte';

	let { data } = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>Dashboard - Norviq</title>
	<meta name="keywords" content="Norviq dashboard" />
	<meta name="description" content="Your Norviq financial dashboard." />
</svelte:head>

<div class="app-page-content command-center-page">
	<h1 class="cc-greeting text-title1 font-semibold tracking-tight text-balance">{vm.greeting}</h1>
	<GuidedStartCard vm={data.guidedStart} />
	<a href="/dashboard/pulse" class="link-tint text-subhead font-semibold">{t('Open period')}</a>
</div>
