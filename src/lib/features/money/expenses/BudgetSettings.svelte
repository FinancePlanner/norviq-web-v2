<script lang="ts">
	// Alert limits, templates and the reallocations made so far.
	import { enhance } from '$app/forms';
	import { CheckboxField, Field, SecondarySubmitButton } from '#lib/components/norviq/index.js';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { BudgetDriftVM, PlannerViewModel } from './vm.js';

	let {
		vm,
		drift,
		alertsOpen = $bindable(false)
	}: { vm: PlannerViewModel; drift: BudgetDriftVM; alertsOpen?: boolean } = $props();
</script>

<section>
	<vigil.PanelHeader title={t('Budget settings')} />
	{#if vm.alertPolicy}
		<!-- Not "bind:open": that alone would put its helper into the first load of every page. -->
		<details
			id="budget-alerts"
			open={alertsOpen}
			ontoggle={(e) => (alertsOpen = e.currentTarget.open)}
		>
			<summary class="cursor-pointer text-subhead font-semibold">{t('Drift alert policy')}</summary>
			<form
				method="POST"
				action="?/alertPolicy"
				class="mt-4 grid gap-4 sm:grid-cols-2"
				use:enhance={withSpinner()}
			>
				<input type="hidden" name="snapshot_id" value={drift.snapshotID} />
				<input type="hidden" name="month" value={vm.monthQuery} />
				<Field
					name="category_threshold"
					label={t('Category threshold (%)')}
					type="number"
					value={vm.alertPolicy.categoryThreshold}
					required
					min="0"
					max="1000"
					step="0.1"
				/>
				<Field
					name="total_threshold"
					label={t('Total budget threshold (%)')}
					type="number"
					value={vm.alertPolicy.totalThreshold}
					required
					min="0"
					max="1000"
					step="0.1"
				/>
				<CheckboxField
					name="alerts_enabled"
					label={t('Enable drift alerts')}
					value="true"
					checked={vm.alertPolicy.alertsEnabled}
				/>
				<CheckboxField
					name="alert_on_unbudgeted"
					label={t('Alert on unbudgeted spending')}
					value="true"
					checked={vm.alertPolicy.alertOnUnbudgeted}
				/>
				<div class="sm:col-span-2">
					<SecondarySubmitButton>{t('Save alert policy')}</SecondarySubmitButton>
				</div>
			</form>
		</details>
	{/if}
	{#if vm.isPro}
		<div class="mt-4 border-t border-border pt-4">
			<h3 class="text-subhead font-semibold">{t('Budget templates')}</h3>
			<div class="mt-3 flex flex-wrap gap-2">
				<form
					method="POST"
					action="?/templates"
					class="flex flex-wrap gap-2"
					use:enhance={withSpinner()}
				>
					<input type="hidden" name="snapshot_id" value={drift.snapshotID} />
					<input type="hidden" name="month" value={vm.monthQuery} />
					<Field
						name="name"
						placeholder={t('Template name')}
						required
						maxlength={80}
						aria-label={t('Template name')}
					/>
					<SecondarySubmitButton>{t('Save current targets')}</SecondarySubmitButton>
				</form>
				{#each vm.templates as template (template.id)}
					<form
						method="POST"
						action="?/templateApply"
						use:enhance={withSpinner()}
						onsubmit={(e) => {
							if (
								!confirm(
									t(
										'Replace this month’s target items with the selected template? Recorded expenses will not be changed.'
									)
								)
							)
								e.preventDefault();
						}}
					>
						<input type="hidden" name="template_id" value={template.id} />
						<input type="hidden" name="snapshot_id" value={drift.snapshotID} />
						<input type="hidden" name="revision" value={String(drift.revision)} />
						<input type="hidden" name="month" value={vm.monthQuery} />
						<input type="hidden" name="replace_existing" value="true" />
						<SecondarySubmitButton>{t('Apply %@', template.name)}</SecondarySubmitButton>
					</form>
				{/each}
			</div>
		</div>
		{#if vm.reallocations.length > 0}
			<div class="mt-4 border-t border-border pt-4">
				<h3 class="text-subhead font-semibold">{t('Recent reallocations')}</h3>
				<ul class="mt-2">
					{#each vm.reallocations as event, i (i)}
						<li class="flex justify-between gap-3 border-t border-border py-3 text-subhead">
							<span>{tLabel(event.effectiveMonth)}</span>
							<strong class="tabular-nums">{t('%@ to Investments', event.freedCapital)}</strong>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	{/if}
</section>
