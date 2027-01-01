<script lang="ts">
	// Port of pages/expenses/import.templ ImportSummaryPanel (post-commit).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { PrimaryButton } from '#lib/components/norviq/index.js';
	import { monthLabel, parseExpensesMonth } from '../expenses/month.js';
	import type { ImportSummaryVM } from './vm.js';

	let { vm }: { vm: ImportSummaryVM } = $props();
</script>

<section class="money-section space-y-3">
	<vigil.PanelHeader title={t('%@ expenses imported', vm.imported)} />
	{#if vm.skipped > 0}
		<p class="text-subhead text-muted-foreground">{t('%@ skipped.', vm.skipped)}</p>
	{/if}
	{#if vm.failed > 0}
		<p class="text-subhead text-muted-foreground">{t('%@ could not be written.', vm.failed)}</p>
	{/if}
	{#if vm.createdCategories.length > 0}
		<p class="text-subhead text-muted-foreground">{t('New categories were created for you.')}</p>
	{/if}
	<div class="flex flex-wrap gap-2">
		{#each vm.months as month (month)}
			<a class="btn-secondary" href={'/expenses?month=' + month}
				>{tLabel(monthLabel(parseExpensesMonth(month)))}</a
			>
		{/each}
	</div>
	<PrimaryButton href="/expenses" fullWidth>{t('Back to expenses')}</PrimaryButton>
</section>
