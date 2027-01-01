<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import RecordExpensePanel from '#lib/features/money/expenses/panels/RecordExpensePanel.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{t('Budget planner')} - Norviq</title></svelte:head>
<div class="app-page-content"><RecordExpensePanel vm={data.vm} backURL={data.backURL} /></div>
