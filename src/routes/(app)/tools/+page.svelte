<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import ToolsHubPage from '#lib/features/planning-tools/tools/ToolsHubPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Tools')}</title>
</svelte:head>

<ToolsHubPage features={data.features} billingUnknown={data.billingUnknown} />
