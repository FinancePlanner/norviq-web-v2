<script lang="ts">
	// Port of pages/expenses/import.templ ImportReviewPanel. Every mapping
	// control re-posts the whole form to ?/preview after the same delays the
	// htmx triggers used (change delay:400ms selects, 600ms rates, checkbox at
	// once); the page swaps #import-review with the result.
	//
	// Oddity kept from Go: the "Include" column's checkbox *excludes* a row
	// when checked (name exclude_N), and is pre-checked + disabled for rows
	// that are not importable.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { SubmitFunction } from '$app/forms';
	import { enhance } from '$app/forms';
	import { onDestroy } from 'svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { FormErrorBanner, SecondaryButton, SubmitButton } from '#lib/components/norviq/index.js';
	import { resolvePillars } from '../pillars.js';
	import { SELECTABLE_FIELDS, canCommit, type ImportReviewVM } from './vm.js';

	let { vm, submit }: { vm: ImportReviewVM; submit: SubmitFunction } = $props();

	let formEl = $state<HTMLFormElement | null>(null);
	let previewBtn = $state<HTMLButtonElement | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;

	function schedulePreview(delay: number) {
		clearTimeout(timer);
		const run = () => {
			if (formEl && previewBtn) formEl.requestSubmit(previewBtn);
		};
		if (delay > 0) timer = setTimeout(run, delay);
		else run();
	}
	onDestroy(() => clearTimeout(timer));

	/** components.PillarOptions(selected) */
	function pillarOptions(selected: string) {
		const defs = selected.trim() !== '' ? resolvePillars(selected) : resolvePillars();
		return defs.map((p) => ({
			value: p.key,
			label: p.label,
			selected: p.key.toLowerCase() === selected.trim().toLowerCase()
		}));
	}
</script>

<FormErrorBanner message={tLabel(vm.error)} />
<form
	id="review-form"
	class="space-y-6"
	method="POST"
	action="?/preview"
	bind:this={formEl}
	use:enhance={submit}
>
	<input type="hidden" name="session_id" value={vm.sessionID} />
	<input type="hidden" name="file_name" value={vm.fileName} />
	<input type="hidden" name="sheet_name" value={vm.sheetName} />
	<input type="hidden" name="amount_sign" value={vm.amountSign} />
	<input type="hidden" name="date_order" value={vm.dateOrder} />
	<button
		type="submit"
		formaction="?/preview"
		hidden
		tabindex="-1"
		aria-hidden="true"
		bind:this={previewBtn}
	></button>

	<section class="money-section">
		<vigil.PanelHeader title={vm.fileName} />
		<vigil.MetricStrip>
			<vigil.Metric label={t('Rows')} value={String(vm.totalRows)} />
			<vigil.Metric label={t('Ready')} value={String(vm.importableRows)} sentiment="positive" />
			{#if vm.duplicateRows > 0}
				<vigil.Metric label={t('Already added')} value={String(vm.duplicateRows)} />
			{/if}
			{#if vm.attentionRows > 0}
				<vigil.Metric label={t('Needs a decision')} value={String(vm.attentionRows)} />
			{/if}
			{#if vm.excludedRows > 0}
				<vigil.Metric label={t('Excluded')} value={String(vm.excludedRows)} />
			{/if}
		</vigil.MetricStrip>
		{#if vm.dateRange}<p class="text-footnote text-muted-foreground">
				{t('Dates')}: {vm.dateRange}
			</p>{/if}
	</section>

	{#if vm.warnings.length > 0}
		<section class="money-section">
			<vigil.PanelHeader title={t('Worth checking')} />
			<ul class="space-y-1 text-subhead">
				{#each vm.warnings as warning, i (i)}
					<li>{tLabel(warning)}</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- The tables scroll sideways in themselves, by keyboard too. -->
	{#if vm.categories.length > 0}
		<section class="money-section">
			<vigil.PanelHeader id="import-pillars-title" title={t('Where do these belong?')} />
			<p class="mb-3 text-subhead text-muted-foreground">
				{t('We do not guess a pillar. Rows without one stay out of the import.')}
			</p>
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="expenses-plan-table-wrap"
				role="region"
				aria-labelledby="import-pillars-title"
				tabindex="0"
			>
				<table class="expenses-plan-table">
					<thead>
						<tr><th>{t('From your sheet')}</th><th>{t('Pillar')}</th></tr>
					</thead>
					<tbody>
						{#each vm.categories as category (category.sourceValue)}
							<tr>
								<td>{category.sourceValue}</td>
								<td>
									<select
										class="field-input"
										name={'pillar_' + category.sourceValue}
										onchange={() => schedulePreview(400)}
									>
										<option value="" selected={category.pillar === ''}>{t('Choose…')}</option>
										{#each pillarOptions(category.pillar) as opt (opt.value)}
											<option value={opt.value} selected={opt.selected}>{tLabel(opt.label)}</option>
										{/each}
									</select>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}

	{#if vm.currencies.length > 0}
		<section class="money-section">
			<vigil.PanelHeader title={t('Exchange rates')} />
			<p class="mb-3 text-subhead text-muted-foreground">
				{t(
					'These rows are in another currency. Without a rate they are left out rather than converted at face value.'
				)}
			</p>
			{#each vm.currencies as currency (currency)}
				<label class="field-label" for={'rate_' + currency}>{currency}</label>
				<input
					id={'rate_' + currency}
					name={'rate_' + currency}
					type="text"
					inputmode="decimal"
					class="field-input"
					onchange={() => schedulePreview(600)}
				/>
			{/each}
		</section>
	{/if}

	<section class="money-section">
		<vigil.PanelHeader id="import-columns-title" title={t('Columns')} />
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div
			class="expenses-plan-table-wrap"
			role="region"
			aria-labelledby="import-columns-title"
			tabindex="0"
		>
			<table class="expenses-plan-table">
				<thead>
					<tr><th>{t('Column')}</th><th>{t('Example')}</th><th>{t('Import as')}</th></tr>
				</thead>
				<tbody>
					{#each vm.columns as column (column.letter)}
						<tr>
							<td>
								{column.header}
								{#if column.lowConfidence}
									<span class="block text-footnote text-muted-foreground">{t('check this')}</span>
								{/if}
							</td>
							<td>{column.sample}</td>
							<td>
								<select
									class="field-input"
									name={'column_' + column.letter}
									onchange={() => schedulePreview(400)}
								>
									{#each SELECTABLE_FIELDS as field (field)}
										<option value={field} selected={column.field === field}>{field}</option>
									{/each}
								</select>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="money-section">
		<vigil.PanelHeader
			id="import-rows-title"
			title={vm.truncated ? t('First %@ of %@ rows', vm.rows.length, vm.totalRows) : t('Rows')}
		/>
		{#if vm.rows.length === 0}
			<p class="text-subhead text-muted-foreground">
				{t('Nothing to import')}. {t('We could not read any expense rows from that sheet.')}
			</p>
		{:else}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div
				class="expenses-plan-table-wrap"
				role="region"
				aria-labelledby="import-rows-title"
				tabindex="0"
			>
				<table class="expenses-plan-table">
					<thead>
						<tr
							><th>{t('Include')}</th><th>{t('Date')}</th><th>{t('Description')}</th><th
								>{t('Category')}</th
							><th class="text-right">{t('Amount')}</th><th>{t('Status')}</th></tr
						>
					</thead>
					<tbody>
						{#each vm.rows as row (row.row)}
							<tr>
								<td>
									<input
										type="checkbox"
										name={'exclude_' + row.row}
										checked={!row.importable}
										disabled={!row.importable}
										onchange={() => schedulePreview(0)}
									/>
								</td>
								<td class="whitespace-nowrap">{row.occurredOn}</td>
								<td>{row.title}</td>
								<td>{row.category}</td>
								<td class="text-right whitespace-nowrap">{row.amount}</td>
								<td>
									{tLabel(row.statusLabel)}
									{#if row.message}
										<span class="block text-footnote text-muted-foreground"
											>{tLabel(row.message)}</span
										>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>

	<section class="money-section flex flex-wrap gap-2">
		<SubmitButton disabled={!canCommit(vm)} formaction="?/commit">
			{t('Import %@ expenses', vm.importableRows)}
		</SubmitButton>
		<SecondaryButton type="submit" formaction="?/discard" formnovalidate
			>{t('Cancel')}</SecondaryButton
		>
	</section>
</form>
