<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import CategoryPanel from '#lib/features/money/expenses/panels/CategoryPanel.svelte';
	let { data } = $props();
</script>

<svelte:head><title>{t('Budget planner')} - Norviq</title></svelte:head>
<div class="app-page-content"><CategoryPanel vm={data.vm} backURL={data.backURL} /></div>
