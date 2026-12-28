<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import EditExpensePanel from '#lib/features/money/expenses/panels/EditExpensePanel.svelte';
	let { data, form } = $props();
</script>

<svelte:head><title>{t('Edit expense')} - Norviq</title></svelte:head>
<div class="app-page-content">
	<EditExpensePanel vm={form?.vm ?? data.vm} backURL={data.backURL} />
</div>
