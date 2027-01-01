<script lang="ts">
	import { tLabel } from '#lib/i18n/context.svelte.js';
	import DetailPage from '#lib/features/stock/DetailPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{tLabel(data.title)}</title>
	<meta name="keywords" content="Norviq dashboard" />
	<meta name="description" content="Your Norviq financial dashboard." />
</svelte:head>

<DetailPage
	vm={data.vm}
	isPro={data.isPro}
	series={data.series}
	forecast={data.forecast}
	sentiment={data.sentiment}
	today={data.today}
	shareURL={data.shareURL}
/>
