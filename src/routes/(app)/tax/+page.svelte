<script lang="ts">
	// Port of norviq-web internal/pages/tax/page.templ (tax.Page).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { untrack } from 'svelte';
	import type { SubmitFunction } from '$app/forms';
	import { applyAction, enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import {
		Field,
		FormErrorBanner,
		PrimaryButton,
		SecondarySubmitButton,
		SelectField,
		SubmitButton,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import {
		accountOptions,
		actionPlanKind,
		actionPlanLegCount,
		isoDate,
		lossCategory,
		lossExpiry,
		money,
		rebalancingPlanCount,
		sprintfPercent,
		valueOptions
	} from '#lib/features/money/tax/helpers.js';
	import type { TaxWorkspace } from '#lib/features/money/tax/types.js';
	import AdvanceLumpSumInputPanel from '#lib/features/money/tax/components/AdvanceLumpSumInputPanel.svelte';
	import InstrumentPanels from '#lib/features/money/tax/components/InstrumentPanels.svelte';
	import ProfileForm from '#lib/features/money/tax/components/ProfileForm.svelte';
	import NotificationForm from '#lib/features/money/tax/components/NotificationForm.svelte';
	import OpportunityTableRow from '#lib/features/money/tax/components/OpportunityTableRow.svelte';
	import ScenarioPanel from '#lib/features/money/tax/components/ScenarioPanel.svelte';
	import LocationScenarioPanel from '#lib/features/money/tax/components/LocationScenarioPanel.svelte';
	import ActionPlanPanel from '#lib/features/money/tax/components/ActionPlanPanel.svelte';
	import ReportsPanel from '#lib/features/money/tax/components/ReportsPanel.svelte';

	let { data, form } = $props();
	const vm = $derived(data.vm);

	// #tax-workspace: Go swapped the scenario / location / plan fragments in
	// with hx-target. Without JS the action result renders the page with it.
	let workspace = $state<TaxWorkspace | null>(
		untrack(() => (form && 'workspace' in form ? (form.workspace ?? null) : null))
	);
	let workspaceError = $state('');

	const workspaceSubmit: SubmitFunction = withSpinner(() => async ({ result }) => {
		if (result.type === 'success') {
			workspaceError = '';
			workspace = (result.data?.workspace as TaxWorkspace | undefined) ?? null;
		} else if (result.type === 'failure') {
			workspaceError = String(result.data?.error ?? '');
		} else {
			await applyAction(result);
		}
	});

	const actionError = $derived(form && 'error' in form ? String(form.error ?? '') : '');
	const filtered = $derived(
		vm.accountFilter !== '' || vm.assetFilter !== '' || vm.statusFilter !== ''
	);
</script>

<svelte:head>
	<title>{t('Tax strategy')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<vigil.DeckPage pageClass="tax-modern-page" title={t('Tax strategy')}>
	<form method="get" action="/tax" class="flex flex-wrap items-end gap-3">
		<label class="field-label"
			>{t('Jurisdiction')}
			<SelectField
				name="jurisdiction"
				class="mt-2"
				options={valueOptions(['US', 'PT', 'ES', 'DE', 'FR', 'IT'], vm.jurisdiction, '')}
			/>
		</label>
		<Field
			name="taxYear"
			label={t('Tax year')}
			type="number"
			value={String(vm.taxYear)}
			class="mt-2"
		/>
		<SecondarySubmitButton class="px-4">{t('Update rules')}</SecondarySubmitButton>
	</form>
	{#if vm.errorMessage !== ''}
		<div class="mt-6"><FormErrorBanner message={tLabel(vm.errorMessage)} /></div>
	{/if}
	{#if actionError !== ''}
		<div class="mt-6"><FormErrorBanner message={actionError} /></div>
	{/if}

	<!-- jurisdictionSupportBanner -->
	<section class="glass-card mt-6 border border-warning/20 bg-warning/5 p-5">
		{#if vm.jurisdiction === 'US'}
			<p class="text-sm font-semibold">
				{t('US estimates become actionable once your tax profile is complete.')}
			</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Always review with a tax professional before filing or trading.')}
			</p>
		{:else if vm.jurisdiction === 'FR' || vm.jurisdiction === 'IT'}
			<p class="text-sm font-semibold">
				{t('Capital gains rules for France and Italy are not available yet.')}
			</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Your imported lots stay here for your records and for a tax professional.')}
			</p>
		{:else if vm.jurisdiction === 'ES'}
			<p class="text-sm font-semibold">
				{t('Estimates only for Spain, until a professional has validated the rules.')}
			</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{t(
					'You set whether each security is listed or unlisted. Norviq can’t look this up from the ISIN.'
				)}
			</p>
		{:else if vm.jurisdiction === 'PT' || vm.jurisdiction === 'DE'}
			<p class="text-sm font-semibold">
				{t('Estimates only for %@, until a professional has validated the rules.', vm.jurisdiction)}
			</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Norviq does not suggest loss-harvesting trades here yet.')}
			</p>
		{:else}
			<p class="text-sm font-semibold">{t('Educational estimates only.')}</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Confirm the assumptions below before acting.')}
			</p>
		{/if}
	</section>

	<div class="mt-6">
		<vigil.MetricStrip>
			<vigil.Metric
				label={t('Estimated tax drag')}
				value={money(vm.dashboard.summary.embeddedUnrealizedLiability)}
			/>
			<vigil.Metric
				label={t('Harvestable losses')}
				value={money(vm.dashboard.summary.harvestableLosses)}
			/>
			<vigil.Metric
				label={t('Potential net benefit')}
				value={money(vm.dashboard.summary.estimatedNetBenefit)}
			/>
		</vigil.MetricStrip>
	</div>
	{#if vm.dashboard.taxDrag}
		<vigil.Panel class="mt-6 rounded-lg p-6" titleID="tax-drag-panel">
			<div class="flex flex-wrap items-end justify-between gap-4">
				<div>
					<p class="command-metric-label">{t('Tax drag projection')}</p>
					<h2 class="mt-2 text-2xl font-semibold tabular-nums">
						{t('%@ projected this year', money(vm.dashboard.taxDrag.projectedYearEndTax))}
					</h2>
				</div>
				<p class="text-sm text-muted-foreground">
					{t('Year to date %@', money(vm.dashboard.taxDrag.yearToDateTax))}
				</p>
			</div>
			<vigil.CommandDeck class="is-3col mt-5">
				{#each vm.dashboard.taxDrag.components as component (component.id)}
					<div class="rounded-lg border border-current/10 p-4">
						<p class="command-metric-label">{tLabel(component.label)}</p>
						<p class="mt-1 text-lg font-semibold tabular-nums">
							{money(component.projectedYearEnd)}
						</p>
						<p class="mt-1 text-xs text-muted-foreground">{tLabel(component.dataQuality)}</p>
					</div>
				{/each}
			</vigil.CommandDeck>
		</vigil.Panel>
	{/if}
	{#if vm.dashboard.assumptions.length > 0}
		<vigil.Panel class="mt-6 rounded-lg p-6" titleID="tax-assumptions-panel">
			<p class="command-metric-label">{t('Assumptions')}</p>
			<ul class="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
				{#each vm.dashboard.assumptions as line, i (i)}
					<li>{tLabel(line)}</li>
				{/each}
			</ul>
		</vigil.Panel>
	{/if}
	{#if vm.jurisdiction === 'ES'}
		<InstrumentPanels {vm} kind="market-admission" />
	{/if}
	{#if vm.jurisdiction === 'DE'}
		<InstrumentPanels {vm} kind="fund-classification" />
	{/if}

	{#if !vm.isPro}
		<section class="glass-card mt-8 p-7">
			<h2 class="text-2xl font-semibold">{t('Get the full tax workspace with Pro')}</h2>
			<p class="mt-2 max-w-2xl opacity-70">
				{t(
					'Classify accounts, review each opportunity, compare scenarios, set alerts, and export workpapers.'
				)}
			</p>
			<PrimaryButton href="/settings/subscription" class="mt-5 inline-flex"
				>{t('View Pro plans')}</PrimaryButton
			>
		</section>
	{/if}
	{#if vm.isPro}
		{#if vm.jurisdiction === 'DE'}
			<AdvanceLumpSumInputPanel {vm} />
		{/if}
		<div class="mt-8 grid gap-6 xl:grid-cols-[1.05fr_.95fr]">
			<ProfileForm {vm} />
			<NotificationForm {vm} />
		</div>
		{#if vm.dashboard.locationOpportunities && vm.dashboard.locationOpportunities.length > 0}
			<section class="mt-10">
				<h2 class="text-2xl font-semibold">{t('Asset location')}</h2>
				<p class="mt-1 opacity-60">
					{t('Compare which account to hold an asset in before you rebalance.')}
				</p>
				<div class="mt-4 grid gap-4 lg:grid-cols-2">
					{#each vm.dashboard.locationOpportunities as item (item.id)}
						<!-- locationCard -->
						<article class="glass-card p-6">
							<div class="flex items-start justify-between gap-4">
								<div>
									<h3 class="text-xl font-semibold">{item.title}</h3>
									<p class="text-sm text-muted-foreground">
										{t('%@ confidence', sprintfPercent(item.confidence * 100, 0))}
									</p>
								</div>
								<span class="rounded-full border border-current/10 px-3 py-1 text-xs"
									>{tLabel(item.supportLevel)}</span
								>
							</div>
							<div class="mt-5 grid grid-cols-2 gap-3">
								<div>
									<p class="text-xs text-muted-foreground">{t('Annual savings')}</p>
									<p class="font-semibold">{money(item.annualSavings)}</p>
								</div>
								<div>
									<p class="text-xs text-muted-foreground">{t('Immediate tax cost')}</p>
									<p class="font-semibold">{money(item.immediateTaxCost)}</p>
								</div>
							</div>
							<form
								class="mt-5"
								method="POST"
								action="/tax?/locationScenarios"
								use:enhance={workspaceSubmit}
							>
								<input type="hidden" name="opportunityId" value={item.id} /><input
									type="hidden"
									name="jurisdiction"
									value={vm.jurisdiction}
								/><input type="hidden" name="taxYear" value={vm.taxYear} /><SecondarySubmitButton
									>{t('Compare placement')}</SecondarySubmitButton
								>
							</form>
						</article>
					{/each}
				</div>
			</section>
		{/if}
		<section class="mt-10">
			<h2 class="text-2xl font-semibold">{t('Opportunities')}</h2>
			<p class="mt-1 opacity-60">
				{t('Select lots, choose replacements, then compare the result.')}
			</p>
			<form
				method="get"
				action="/tax"
				class="glass-card mt-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4"
			>
				<input type="hidden" name="jurisdiction" value={vm.jurisdiction} />
				<input type="hidden" name="taxYear" value={vm.taxYear} />
				<label class="field-label"
					>{t('Account')}
					<SelectField
						name="accountId"
						class="mt-2"
						options={accountOptions(vm, vm.accountFilter, t('All accounts'))}
					/>
				</label>
				<label class="field-label"
					>{t('Asset class')}
					<SelectField
						name="assetClass"
						class="mt-2"
						options={valueOptions(vm.assetClasses, vm.assetFilter, t('All asset classes'))}
					/>
				</label>
				<label class="field-label"
					>{t('Status')}
					<SelectField
						name="status"
						class="mt-2"
						options={valueOptions(
							['actionable', 'watch', 'blocked', 'dismissed', 'accepted'],
							vm.statusFilter,
							t('All statuses')
						)}
					/>
				</label>
				<div class="flex items-end gap-2">
					<SecondarySubmitButton>{t('Apply filters')}</SecondarySubmitButton>
					{#if filtered}
						<a class="btn-secondary" href="/tax?jurisdiction={vm.jurisdiction}&taxYear={vm.taxYear}"
							>{t('Clear')}</a
						>
					{/if}
				</div>
			</form>
			<form class="mt-4" action="/tax?/scenarios" method="POST" use:enhance={workspaceSubmit}>
				<input type="hidden" name="jurisdiction" value={vm.jurisdiction} /><input
					type="hidden"
					name="taxYear"
					value={vm.taxYear}
				/>
				{#if vm.dashboard.opportunities.length === 0}
					<p class="glass-card p-6 opacity-60">
						{t('No supported opportunities meet your threshold.')}
					</p>
				{:else}
					<vigil.DataTable class="mt-4" box={scrollRegion(t('Opportunities'))}>
						<thead>
							<tr>
								<th scope="col">{t('Select')}</th>
								<th scope="col">{t('Symbol')}</th>
								<th scope="col">{t('Type')}</th>
								<th scope="col">{t('Period')}</th>
								<th scope="col">{t('Status')}</th>
								<th scope="col">{t('Loss')}</th>
								<th scope="col">{t('Benefit')}</th>
								<th scope="col">{t('Replacement')}</th>
								<th scope="col"></th>
							</tr>
						</thead>
						<tbody>
							{#each vm.dashboard.opportunities as item (item.id)}
								<OpportunityTableRow {item} />
							{/each}
						</tbody>
					</vigil.DataTable>
					<SubmitButton class="mt-5">{t('Compare selected lots')}</SubmitButton>
				{/if}
			</form>
			<div id="tax-workspace" class="mt-5">
				{#if workspaceError !== ''}
					<FormErrorBanner message={tLabel(workspaceError)} />
				{:else if workspace?.kind === 'scenario'}
					<ScenarioPanel s={workspace.scenario} submit={workspaceSubmit} />
				{:else if workspace?.kind === 'location'}
					<LocationScenarioPanel s={workspace.scenario} submit={workspaceSubmit} />
				{:else if workspace?.kind === 'plan'}
					<ActionPlanPanel plan={workspace.plan} />
				{/if}
			</div>
		</section>
		{#if vm.actionPlans.length > 0}
			<!-- actionPlanHistory -->
			<section class="mt-10">
				<h2 class="text-2xl font-semibold">{t('Plan history')}</h2>
				<div
					class="mt-4 overflow-x-auto rounded-lg border border-current/10"
					{@attach scrollRegion(t('Plan history'))}
				>
					<table class="w-full text-left text-sm">
						<thead
							><tr
								><th class="p-4">{t('Created')}</th><th>{t('Strategy')}</th><th>{t('Status')}</th
								><th>{t('Legs')}</th><th>{t('Rebalancing drafts')}</th></tr
							></thead
						>
						<tbody>
							{#each vm.actionPlans as plan (plan.id)}
								<tr class="border-t border-current/10"
									><td class="p-4">{tLabel(isoDate(plan.createdAt))}</td><td
										>{tLabel(actionPlanKind(plan))}</td
									><td>{tLabel(plan.status)}</td><td>{actionPlanLegCount(plan)}</td><td
										>{rebalancingPlanCount(plan)}</td
									></tr
								>
							{/each}
						</tbody>
					</table>
				</div>
			</section>
		{/if}
		{#if (vm.jurisdiction === 'PT' || vm.jurisdiction === 'DE' || vm.jurisdiction === 'US' || vm.jurisdiction === 'ES') && vm.carryforwards}
			<!-- carryforwardLedger -->
			<section class="mt-10">
				<div class="mb-4">
					<h2 class="text-2xl font-semibold">{t('Carried tax losses')}</h2>
					<p class="opacity-60">{t('Eligible balances, expiry, and consumption history.')}</p>
				</div>
				<div class="glass-card p-6">
					<p class="text-sm text-muted-foreground">
						{t('Available for %@', vm.carryforwards.asOfTaxYear)}
					</p>
					<p class="mt-1 text-3xl font-semibold">{money(vm.carryforwards.totalAvailable)}</p>
					<div class="mt-6 grid gap-3">
						{#if vm.carryforwards.balances.length === 0}
							<p class="opacity-60">{t('No carried losses recorded.')}</p>
						{/if}
						{#each vm.carryforwards.balances as balance (balance.id)}
							<details class="rounded-lg border border-current/10 p-4">
								<summary class="cursor-pointer list-none"
									><div class="flex items-center justify-between gap-4">
										<div>
											<div class="flex items-center gap-2">
												<p class="font-medium">{balance.sourceTaxYear}</p>
												<span class="rounded-full bg-black/5 px-2 py-0.5 text-xs"
													>{tLabel(lossCategory(balance))}</span
												>
											</div>
											<p class="text-sm text-muted-foreground">{tLabel(lossExpiry(balance))}</p>
										</div>
										<p class="font-semibold">{money(balance.remainingAmount)}</p>
									</div></summary
								>
								<div class="mt-4 border-t border-current/10 pt-4 text-sm">
									<p>{t('Original loss: %@', money(balance.originalAmount))}</p>
									{#each balance.applications as application (application.id)}
										<p class="mt-2 opacity-70">
											{t('Applied in %@: %@', application.targetTaxYear, money(application.amount))}
										</p>
									{/each}
								</div>
							</details>
						{/each}
					</div>
				</div>
			</section>
		{/if}
		{#if vm.jurisdiction === 'FR' || vm.jurisdiction === 'IT'}
			<section class="glass-card mt-8 p-6">
				<p class="text-footnote font-semibold text-muted-foreground">{t('Loss carryforwards')}</p>
				<p class="mt-2 text-sm text-muted-foreground">
					{t(
						'Loss-carryforward ledgers are not calculated for %@ until a complete capital-gains rule pack is enabled. Imported lots remain visible for your records only.',
						vm.jurisdiction
					)}
				</p>
			</section>
		{/if}
	{/if}
	<ReportsPanel {vm} />
	<p class="mt-10 text-sm text-muted-foreground">{tLabel(vm.dashboard.disclaimer)}</p>
</vigil.DeckPage>
