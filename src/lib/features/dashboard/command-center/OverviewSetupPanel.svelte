<script lang="ts">
	// dashboard.OverviewSetupPanel. "Record expense" dispatches openQuickExpense
	// like the Alpine $dispatch; on /dashboard/pulse there is no modal listening,
	// exactly as in Go.
	import { t } from '#lib/i18n/context.svelte.js';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
</script>

<section class="dash-panel overview-setup-panel p-5 md:p-6">
	<div class="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
		<div>
			<h2 class="text-xl font-semibold">{t('Finish setting up')}</h2>
			<p class="mt-2 max-w-2xl text-sm text-muted-foreground">
				{t('Add a holding, record an expense and set a goal to fill this page.')}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<a href="/portfolio?add=position" class="instrument-action">{t('Add holding')}</a>
			<NativeButton
				class="dash-btn dash-btn-secondary"
				onclick={() => window.dispatchEvent(new CustomEvent('openQuickExpense'))}
			>
				{t('Record expense')}
			</NativeButton>
			<a href="/dashboard/insights" class="dash-btn dash-btn-ghost">{t('Set goal')}</a>
		</div>
	</div>
</section>
