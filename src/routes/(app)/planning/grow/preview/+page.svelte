<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import GrowPage from '#lib/features/planning-tools/planning/GrowPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Grow')}</title>
</svelte:head>

<GrowPage vm={form?.vm ?? data.vm} />
