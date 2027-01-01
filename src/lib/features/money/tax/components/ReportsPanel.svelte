<script lang="ts">
	// tax.reportsPanel (Workpapers). Generate posts to /tax?/reports (Go: hx-post="/tax/reports").
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		EmptyState,
		NativeButton,
		SelectField,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import { staticOptions, workpaperDescription } from '../helpers.js';
	import type { TaxPageViewModel } from '../types.js';
	import ReportRow from './ReportRow.svelte';

	let { vm }: { vm: TaxPageViewModel } = $props();
</script>

<section>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div>
			<h2 class="nq-panel-title">{t('Workpapers')}</h2>
			<p class="nq-panel-desc">{tLabel(workpaperDescription(vm.isPro))}</p>
		</div>
		{#if vm.isPro}
			<div class="flex flex-wrap gap-2">
				<form
					method="POST"
					action="/tax?/reports"
					use:enhance={withSpinner()}
					class="flex max-w-full min-w-0 flex-wrap gap-2"
				>
					<input type="hidden" name="taxYear" value={vm.taxYear} /><input
						type="hidden"
						name="jurisdiction"
						value={vm.jurisdiction}
					/><input type="hidden" name="format" value="pdf" /><SelectField
						name="kind"
						aria-label={t('Report kind')}
						wrapperClass="min-w-60 flex-1"
						options={staticOptions(
							'',
							['transaction_workpaper', t('Transaction workpaper')],
							['form_8949', t('Form 8949 workpaper')],
							['schedule_d_summary', t('Schedule D summary')],
							['country_capital_gains', t('Country capital gains')]
						)}
					/><NativeButton type="submit" class="btn-secondary shrink-0 whitespace-nowrap"
						>{t('Generate PDF')}</NativeButton
					>
				</form>
				<form method="POST" action="/tax?/reports" use:enhance={withSpinner()}>
					<input type="hidden" name="taxYear" value={vm.taxYear} /><input
						type="hidden"
						name="jurisdiction"
						value={vm.jurisdiction}
					/><input type="hidden" name="kind" value="transaction_workpaper" /><input
						type="hidden"
						name="format"
						value="csv"
					/><NativeButton type="submit" class="btn-secondary">{t('Generate CSV')}</NativeButton>
				</form>
			</div>
		{:else}
			<a href="/settings/subscription" class="btn-secondary">{t('Unlock exports')}</a>
		{/if}
	</div>
	<div class="mt-4 flex flex-col gap-[var(--card-pad)]">
		{#if vm.reports.length === 0}
			<EmptyState
				title={t('No reports generated yet')}
				description={t('Generate a tax report from your holdings to see it listed here.')}
			/>
		{/if}
		{#each vm.reports as report (report.id)}
			<ReportRow {report} isPro={vm.isPro} />
		{/each}
	</div>
</section>
