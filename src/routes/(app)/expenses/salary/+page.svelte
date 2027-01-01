<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import SalaryPanel from '#lib/features/money/expenses/panels/SalaryPanel.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{t('Budget planner')} - Norviq</title></svelte:head>
<div class="app-page-content"><SalaryPanel vm={data.vm} backURL={data.backURL} /></div>
