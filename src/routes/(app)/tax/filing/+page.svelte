<script lang="ts">
	// Port of norviq-web internal/pages/tax/filing.templ (tax.FilingPage).
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { civilDateLabel } from '#lib/as-of.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import {
		EmptyState,
		NativeButton,
		ProGateOverlay,
		SelectField,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import { filingMoney, filingTone, yearOptions } from '#lib/features/money/tax/helpers.js';

	let { data } = $props();
	const vm = $derived(data.vm);
	/** A cell that is only a date reads as one; every other cell is the backend's text. */
	const isDate = (cell: string) => /^\d{4}-\d{2}-\d{2}$/.test(cell);
	const readable = (cell: string) => (isDate(cell) ? civilDateLabel(cell, locale()) : cell);
</script>

<svelte:head>
	<title>{t('Annual filing pack')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<vigil.DocumentPage
	pageClass="tax-filing-page"
	backHref="/tax?taxYear={vm.taxYear}"
	backLabel={t('Tax')}
	title={t('Annual filing pack')}
	subtitle={t('Your trades and dividends mapped to your national return.')}
>
	<form method="get" action="/tax/filing" class="flex flex-wrap items-end gap-3">
		<SelectField
			name="taxYear"
			label={t('Tax year')}
			options={yearOptions(vm.years, vm.taxYear)}
			onchange={(e) => e.currentTarget.form?.requestSubmit()}
		/>
		<NativeButton type="submit" class="btn-secondary">{t('Show')}</NativeButton>
	</form>
	{#if vm.errorMessage !== ''}
		<p class="text-sm text-danger" role="alert">{tLabel(vm.errorMessage)}</p>
	{/if}
	{#if !vm.isPro}
		<div>
			<ProGateOverlay featureName="Annual filing pack" />
			{#if vm.taxPackURL !== ''}
				<p class="mt-4 text-sm text-muted-foreground">
					{t('Not ready for Pro? Buy just the %@ pack:', vm.taxYear)}
					<a
						href={vm.taxPackURL}
						rel="noopener"
						target="_blank"
						class="ml-1 underline underline-offset-2">{t('Buy the %@ filing pack', vm.taxYear)}</a
					>. {t(
						'It unlocks this page and the PDF/CSV for that year only; the app refreshes once the purchase is confirmed.'
					)}
				</p>
			{/if}
		</div>
	{:else if vm.profileIncomplete}
		<div>
			<EmptyState
				title={t('Complete your tax profile first')}
				description={t('The %@ pack needs your jurisdiction and reporting currency.', vm.taxYear)}
				actionLabel={t('Open tax profile')}
				actionHref="/tax?taxYear={vm.taxYear}#profile"
			/>
		</div>
	{:else if vm.unsupported}
		<div>
			<EmptyState
				title={t('Not available for your jurisdiction yet')}
				description={t(
					'Portugal (Anexo J) and Germany (Anlage KAP / KAP-INV) are live; other countries follow.'
				)}
			/>
		</div>
	{:else if vm.preview}
		{@const preview = vm.preview}
		<section aria-labelledby="filing-summary">
			<h2 id="filing-summary" class="sr-only">{t('Summary')}</h2>
			<MetaLine
				class="text-sm text-muted-foreground"
				items={[
					preview.formName,
					preview.jurisdiction,
					t('Rules version %@', preview.rulePackVersion)
				]}
			/>
			<div class="mt-4 grid gap-4 sm:grid-cols-3">
				<vigil.Metric
					label={t('Realised gain')}
					value={filingMoney(preview.summary['totalGain'], preview.reportingCurrency, locale())}
					sentiment={filingTone(preview.summary['totalGain'])}
				/>
				<vigil.Metric
					label={t('Dividends (gross)')}
					value={filingMoney(
						preview.summary['totalDividendsGross'],
						preview.reportingCurrency,
						locale()
					)}
				/>
				<vigil.Metric
					label={t('Tax withheld abroad')}
					value={filingMoney(
						preview.summary['totalWithholding'],
						preview.reportingCurrency,
						locale()
					)}
				/>
			</div>
			{#if vm.provisional}
				<p class="mt-4 text-sm text-muted-foreground" role="status">
					{t(
						'Provisional: %@ is not closed yet. The numbers grow as you import trades and dividends; file from the final pack next spring.',
						vm.taxYear
					)}
				</p>
			{/if}
			{#if preview.unsupportedCount > 0}
				<p class="mt-4 text-sm text-warning" role="status">
					{t('%@ row(s) need a manual check — see the last section.', preview.unsupportedCount)}
				</p>
			{/if}
		</section>
		{#each preview.sections as section (section.id)}
			<section aria-labelledby={'filing-' + section.id}>
				<h2 id={'filing-' + section.id} class="nq-panel-title">{tLabel(section.title)}</h2>
				{#if section.rows.length === 0}
					<p class="mt-2 text-sm text-muted-foreground">{t('No rows.')}</p>
				{:else}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div
						class="mt-3 overflow-x-auto"
						tabindex="0"
						role="region"
						aria-label={tLabel(section.title)}
					>
						<table class="w-full text-sm">
							<thead>
								<tr>
									{#each section.columns as column, i (i)}
										<th scope="col" class="px-2 py-1 text-left font-medium text-muted-foreground"
											>{tLabel(column)}</th
										>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each section.rows as row, i (i)}
									<tr class="border-t border-border">
										{#each row as cell, j (j)}
											<td class={['px-2 py-1 tabular-nums', isDate(cell) && 'whitespace-nowrap']}>
												{readable(cell)}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
				{#each section.notes as note, i (i)}
					<p class="mt-2 text-xs text-muted-foreground">{tLabel(note)}</p>
				{/each}
			</section>
		{/each}
		<!-- filingGenerate: posts to /tax?/reports (Go: hx-post="/tax/reports") -->
		<section class="border-t border-border pt-6">
			<div class="flex flex-wrap gap-2">
				<form method="POST" action="/tax?/reports" use:enhance={withSpinner()}>
					<input type="hidden" name="taxYear" value={vm.taxYear} />
					<input type="hidden" name="jurisdiction" value={vm.jurisdiction} />
					<input type="hidden" name="kind" value="annual_filing_pack" />
					<input type="hidden" name="format" value="pdf" />
					<NativeButton type="submit" class="btn-primary">{t('Generate PDF')}</NativeButton>
				</form>
				<form method="POST" action="/tax?/reports" use:enhance={withSpinner()}>
					<input type="hidden" name="taxYear" value={vm.taxYear} />
					<input type="hidden" name="jurisdiction" value={vm.jurisdiction} />
					<input type="hidden" name="kind" value="annual_filing_pack" />
					<input type="hidden" name="format" value="csv" />
					<NativeButton type="submit" class="btn-secondary">{t('Generate CSV')}</NativeButton>
				</form>
			</div>
			<p class="mt-4 max-w-2xl text-xs text-muted-foreground">{tLabel(preview.disclaimer)}</p>
			<p class="mt-1 text-xs text-muted-foreground">
				{t('Generated files appear under Workpapers on the tax page.')}
			</p>
		</section>
	{/if}
</vigil.DocumentPage>
