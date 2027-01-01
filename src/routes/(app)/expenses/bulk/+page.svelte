<script lang="ts">
	// expenses.BulkTargetsPage (internal/pages/expenses/bulk.templ). A plain
	// full-page POST, as in Go (no htmx on this form).
	import { t } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { CheckboxField, Field, SelectField, SubmitButton } from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import { formatFloat } from '#lib/format.js';

	let { data } = $props();

	/** targetTypeOptions (internal/pages/expenses/viewmodel.go) */
	function targetTypeOptions(selected: string): Option[] {
		return [
			{ value: 'fixed', label: t('Fixed amount'), selected: selected !== 'percentageIncome' },
			{
				value: 'percentageIncome',
				label: t('% of income'),
				selected: selected === 'percentageIncome'
			}
		];
	}
</script>

<svelte:head>
	<title>{t('Bulk budget targets')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-canvas-page expenses-modern-page">
	<vigil.ModernPageHeader title={t('Bulk target editor')} subtitle={data.monthLabel}>
		{#snippet actions()}
			<a class="btn-secondary" href={'/expenses?month=' + data.monthQuery}>{t('Back to planner')}</a
			>
		{/snippet}
	</vigil.ModernPageHeader>
	{#if data.drift === null}
		<section>
			<vigil.PanelHeader title={t('No budget targets')} />
			<p class="mb-4 text-subhead text-muted-foreground">
				{t('Create a monthly budget before using bulk editing.')}
			</p>
			<a class="btn-secondary" href="/expenses">{t('Back')}</a>
		</section>
	{:else}
		<div class="money-pair">
			<form method="post" action="/expenses/bulk" class="@container">
				<input type="hidden" name="snapshot_id" value={data.drift.snapshotID} />
				<input type="hidden" name="revision" value={String(data.drift.revision)} />
				<input type="hidden" name="month" value={data.monthQuery} />
				{#each data.planItems as item (item.id)}
					<!-- By the room in the form, which the text beside it takes some of. -->
					<div
						class="grid items-end gap-3 border-t border-border py-4 @min-[20rem]:grid-cols-2 @min-[40rem]:grid-cols-4"
					>
						<div class="col-span-full">
							<p class="font-semibold wrap-anywhere">{item.title}</p>
							<p class="text-footnote text-muted-foreground">{item.pillar}</p>
						</div>
						<Field
							name={'amount_' + item.id}
							label={t('Monthly target')}
							type="number"
							value={formatFloat(item.plannedValue, 2)}
							required
							class="mt-1"
							min="0"
							step="0.01"
						/>
						<SelectField
							name={'type_' + item.id}
							label={t('Target type')}
							class="mt-1"
							options={targetTypeOptions(item.targetType)}
						/>
						<Field
							name={'percentage_' + item.id}
							label={t('Income %')}
							type="number"
							value={item.incomePercentage}
							placeholder="—"
							class="mt-1"
							min="0"
							max="1000"
							step="any"
						/>
						<Field
							name={'threshold_' + item.id}
							label={t('Alert drift %')}
							type="number"
							value={item.thresholdOverride}
							placeholder={t('Default')}
							class="mt-1"
							min="0"
							max="1000"
							step="any"
						/>
						<CheckboxField
							name={'eligible_' + item.id}
							label={t('Eligible for reallocation')}
							value="true"
							checked={item.reallocationEligible}
							wrapperClass="col-span-full text-sm"
						/>
					</div>
				{/each}
				<div class="flex justify-end border-t border-border pt-4">
					<SubmitButton>{t('Save all targets')}</SubmitButton>
				</div>
			</form>
			<section>
				<vigil.PanelHeader title={t('Bulk editing')} />
				<p class="text-subhead text-muted-foreground">
					{t(
						'Adjust every pillar target in one pass. Changes apply to the current month snapshot.'
					)}
				</p>
				<p class="mt-2 text-footnote text-muted-foreground">
					{t('%@ line items', data.planItems.length)}
				</p>
			</section>
		</div>
	{/if}
</div>
