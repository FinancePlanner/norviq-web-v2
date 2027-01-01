<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import PlanItemPanel from '#lib/features/money/expenses/panels/PlanItemPanel.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{t('Budget planner')} - Norviq</title></svelte:head>
<div class="app-page-content"><PlanItemPanel vm={data.vm} backURL={data.backURL} /></div>
