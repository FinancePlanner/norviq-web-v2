<script lang="ts">
	// Port of pages/expenses/import.templ ImportSummaryPanel (post-commit).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { PrimaryButton } from '#lib/components/norviq/index.js';
	import type { ImportSummaryVM } from './vm.js';

	let { vm }: { vm: ImportSummaryVM } = $props();
</script>

<section class="glass-card">
	<h3>{t('%@ expenses imported', vm.imported)}</h3>
	{#if vm.skipped > 0}
		<p class="field-hint">{t('%@ skipped.', vm.skipped)}</p>
	{/if}
	{#if vm.failed > 0}
		<p class="field-hint">{t('%@ could not be written.', vm.failed)}</p>
	{/if}
	{#if vm.createdCategories.length > 0}
		<p class="field-hint">{t('New categories were created for you.')}</p>
	{/if}
	{#each vm.months as month (month)}
		<a class="btn-secondary" href={'/expenses?month=' + month}>{tLabel(month)}</a>
	{/each}
	<PrimaryButton href="/expenses" fullWidth>{t('Back to expenses')}</PrimaryButton>
</section>
