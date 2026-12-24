<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import SimulatorPage from '#lib/features/planning-tools/simulator/SimulatorPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Portfolio simulator')}</title>
</svelte:head>

<SimulatorPage vm={form?.vm ?? data.vm} />
