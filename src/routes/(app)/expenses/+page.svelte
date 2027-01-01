<script lang="ts">
	// Port of expenses.PlannerPage (internal/pages/expenses/planner.templ +
	// command_deck.templ). The htmx modal (#expense-action-dialog, panels loaded
	// by hx-get into #expense-action-panel) is a native dialog whose panel is the
	// fragment route's component, fed by preloadData().
	import { goto, preloadData } from '$app/navigation';
	import { tick, type Component } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		FormErrorBanner,
		Icon,
		ListSkeleton,
		PrimaryButton,
		ProGateOverlay
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import ActionMenu from '#lib/features/portfolio/holdings/ActionMenu.svelte';
	import { DASH, formatFloat } from '#lib/format.js';
	import ActivityList from '#lib/features/money/expenses/ActivityList.svelte';
	import BudgetSettings from '#lib/features/money/expenses/BudgetSettings.svelte';
	import CategoryLines from '#lib/features/money/expenses/CategoryLines.svelte';
	import HeadAction from '#lib/features/money/expenses/HeadAction.svelte';
	import InvestPanel from '#lib/features/money/expenses/InvestPanel.svelte';
	import PillarTable from '#lib/features/money/expenses/PillarTable.svelte';
	import PlanItems from '#lib/features/money/expenses/PlanItems.svelte';
	import RecurringList from '#lib/features/money/expenses/RecurringList.svelte';
	import SavingsSuggestions from '#lib/features/money/expenses/SavingsSuggestions.svelte';
	import SurplusPanel from '#lib/features/money/expenses/SurplusPanel.svelte';
	import TaxEstimate from '#lib/features/money/expenses/TaxEstimate.svelte';
	import { PANEL_CLOSE_EVENT } from '#lib/features/money/expenses/panel.js';
	import type { PlannerViewModel } from '#lib/features/money/expenses/vm.js';
	import RecordExpensePanel from '#lib/features/money/expenses/panels/RecordExpensePanel.svelte';
	import SalaryPanel from '#lib/features/money/expenses/panels/SalaryPanel.svelte';
	import PartnerPanel from '#lib/features/money/expenses/panels/PartnerPanel.svelte';
	import PlanItemPanel from '#lib/features/money/expenses/panels/PlanItemPanel.svelte';
	import CategoryPanel from '#lib/features/money/expenses/panels/CategoryPanel.svelte';
	import RecurringTemplatePanel from '#lib/features/money/expenses/panels/RecurringTemplatePanel.svelte';
	import ReceiptImportPanel from '#lib/features/money/receipts/ReceiptImportPanel.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const vm: PlannerViewModel = $derived(data.vm);

	// ---- the expense action dialog ----
	type PanelState =
		| { kind: 'loading' }
		| { kind: 'panel'; component: Component<{ vm: never }>; vm: unknown }
		| { kind: 'receipts'; data: unknown }
		| { kind: 'gate'; name: string }
		| { kind: 'error'; message: string };

	let dialogOpen = $state(false);
	let panel = $state<PanelState>({ kind: 'loading' });
	let panelSeq = 0;

	const PANELS: Record<string, Component<{ vm: never }>> = {
		record: RecordExpensePanel as unknown as Component<{ vm: never }>,
		salary: SalaryPanel as unknown as Component<{ vm: never }>,
		partner: PartnerPanel as unknown as Component<{ vm: never }>,
		'plan-item': PlanItemPanel as unknown as Component<{ vm: never }>,
		category: CategoryPanel as unknown as Component<{ vm: never }>,
		recurring: RecurringTemplatePanel as unknown as Component<{ vm: never }>
	};

	/** hx-get=href hx-target=#expense-action-panel + data-tui-dialog-trigger. */
	async function openPanel(href: string, gate?: { feature?: string; name: string }) {
		const seq = ++panelSeq;
		dialogOpen = true;
		// Go's RequireFeature answered htmx with the ProGateOverlay fragment.
		if (gate && gate.feature && data.features && !data.features[gate.feature]) {
			panel = { kind: 'gate', name: gate.name };
			return;
		}
		panel = { kind: 'loading' };
		// /expenses/{id}/edit names its panel last. Its form is loaded when it is first opened.
		const [, , first = '', last] = new URL(href, location.href).pathname.split('/');
		const edit =
			last === 'edit'
				? import('#lib/features/money/expenses/panels/EditExpensePanel.svelte').catch(() => null)
				: null;
		const result = await preloadData(href);
		if (seq !== panelSeq) return;
		if (result.type === 'redirect') {
			window.location.assign(result.location);
			return;
		}
		if (result.type === 'error') {
			const err = result.error as { proGate?: string; message?: string };
			if (result.status === 402)
				panel = { kind: 'gate', name: err?.proGate ?? gate?.name ?? 'Norviq Pro' };
			else panel = { kind: 'error', message: err?.message || t('Failed to render form') };
			return;
		}
		const pageData = result.data as { vm?: unknown; state?: unknown };
		if (result.status >= 400 || (!pageData.vm && !pageData.state)) {
			panel = { kind: 'error', message: t('Failed to render form') };
			return;
		}
		if (first === 'receipt') {
			panel = { kind: 'receipts', data: { state: pageData.state } };
			return;
		}
		const component = edit
			? ((await edit)?.default as unknown as Component<{ vm: never }> | undefined)
			: PANELS[first];
		if (seq !== panelSeq) return;
		panel = component
			? { kind: 'panel', component, vm: pageData.vm }
			: { kind: 'error', message: t('Failed to render form') };
	}

	$effect(() => {
		const close = () => (dialogOpen = false);
		window.addEventListener(PANEL_CLOSE_EVENT, close);
		return () => window.removeEventListener(PANEL_CLOSE_EVENT, close);
	});

	const openSalary = () => openPanel('/expenses/salary?month=' + vm.monthQuery);
	const openNewPlanItem = () => openPanel('/expenses/plan-item?month=' + vm.monthQuery);
	const openRecurring = (path = '') =>
		openPanel(`/expenses/recurring${path}?month=${vm.monthQuery}`, {
			feature: 'recurring_templates',
			name: t('Recurring templates')
		});
	const openPartner = () =>
		openPanel('/expenses/partner', { feature: 'household_partner', name: t('Household partner') });
	const openReceipts = () =>
		openPanel('/expenses/receipt/import', { feature: 'receipt_scan', name: t('Receipt scanning') });

	// "Edit" beside Alerts opens the limits in the budget settings further down.
	let alertsOpen = $state(false);
	async function showAlerts() {
		alertsOpen = true;
		await tick();
		const details = document.getElementById('budget-alerts');
		details?.scrollIntoView({ block: 'center' });
		details?.querySelector('summary')?.focus({ preventScroll: true });
	}

	const fundError = $derived((form as { fundError?: string } | null)?.fundError ?? '');
	const actionMessage = $derived((form as { message?: string } | null)?.message ?? '');
</script>

<svelte:head>
	<title>{t('Budget')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-deck-page expenses-planner-page expenses-modern-page">
	<header class="budget-header">
		<h1 class="vigil-page-title text-title1 font-bold tracking-tight">{t('Budget')}</h1>
		<nav class="expenses-month-stepper budget-month" aria-label={t('Month')}>
			<a href={vm.prevMonthURL} class="expenses-month-step" aria-label={t('Previous month')}
				><Icon name="chevron-left" class="h-4 w-4" /></a
			>
			<span class="expenses-month-current" aria-current="date">{tLabel(vm.monthLabel)}</span>
			<a href={vm.nextMonthURL} class="expenses-month-step" aria-label={t('Next month')}
				><Icon name="chevron-right" class="h-4 w-4" /></a
			>
		</nav>
		<div class="budget-actions">
			<ActionMenu label={t('More actions')} class="btn-secondary size-11 !p-0">
				{#snippet children(close)}
					{@const choose = (action: () => void) => () => {
						close();
						action();
					}}
					<a class="holdings-menu-item" href="/expenses/import" onclick={close}
						>{t('Import spreadsheet')}</a
					>
					<button type="button" class="holdings-menu-item" onclick={choose(openReceipts)}
						>{t('Scan receipts')}</button
					>
					<a class="holdings-menu-item" href="/expenses/financing" onclick={close}
						>{t('Plan a purchase')}</a
					>
					<button type="button" class="holdings-menu-item" onclick={choose(openPartner)}>
						{t('Household partner')}
						{#if !vm.isPro}<span class="text-footnote text-muted-foreground">Pro</span>{/if}
					</button>
				{/snippet}
			</ActionMenu>
			<PrimaryButton
				class="!w-auto"
				onclick={() => openPanel('/expenses/record?month=' + vm.monthQuery)}
				>{t('Record spend')}</PrimaryButton
			>
		</div>
	</header>
	{#if vm.hasLoadError}
		<div class="text-subhead" role="alert">
			<p class="font-semibold">{t('Could not load budget data')}</p>
			<p class="mt-1 text-muted-foreground">{tLabel(vm.errorMessage)}</p>
		</div>
	{/if}
	<FormErrorBanner message={tLabel(actionMessage)} />
	{#if vm.reportsBack}
		<p class="text-subhead text-muted-foreground">
			{t(
				'The free plan’s reports for this month are used up, and what comes from them is missing here. They start again on the 1st of %@.',
				vm.reportsBack
			)}
			<a href="/settings/subscription" class="font-semibold underline">{t('See plans')}</a>
		</p>
	{/if}
	{#if vm.budgetFailed || vm.spending === 'failed'}
		<div class="space-y-1 text-subhead" role="alert">
			{#if vm.budgetFailed}
				<p>{t('Could not load the budget for %@.', vm.monthLabel)}</p>
			{/if}
			{#if vm.spending === 'failed'}
				<p>{t('Could not load the spending of %@.', vm.monthLabel)}</p>
			{/if}
		</div>
	{/if}

	<section>
		<h2 class="text-subhead text-muted-foreground">{t('Spent this month')}</h2>
		<p class="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.02em] tabular-nums">
			{#if vm.spentTotal}{vm.spentTotal}{:else}<vigil.MoneyText value={null} currency={null} />{/if}
		</p>
		{#if vm.hasPlan}
			<p class="mt-1 flex flex-wrap gap-x-4 text-subhead text-muted-foreground tabular-nums">
				<span>{t('of %@ planned', vm.plannedTotal)}</span>
				{#if vm.overPlan}
					<span class="text-[var(--color-loss)]">{t('%@ over plan', vm.overPlan)}</span>
				{:else}
					<span>{t('%@%% used', formatFloat(vm.spentPct, 0))}</span>
				{/if}
			</p>
		{:else if vm.spending === 'known' && !vm.budgetFailed}
			<p class="mt-1 text-subhead text-muted-foreground">{t('Nothing planned yet')}</p>
		{/if}
		{#if vm.spending === 'tooMany'}
			<p class="mt-1 text-subhead text-muted-foreground">
				{t('There are more expenses in %@ than this page can add up.', vm.monthLabel)}
			</p>
		{/if}
		{#if vm.ownShare}
			<p class="mt-1 text-footnote text-muted-foreground">{t('Your share of shared spending')}</p>
		{/if}
		<div class="budget-strip">
			<vigil.MetricStrip>
				<vigil.Metric label={t('Net salary')} value={vm.salary || DASH} />
				<vigil.Metric label={t('Goals')} value={vm.goalsTotal || DASH} />
				<vigil.Metric label={t('Planned')} value={vm.plannedTotal || DASH} />
				<vigil.Metric
					label={t('Left of goals')}
					value={vm.overGoals ? t('%@ over', vm.leftOfGoals) : vm.leftOfGoals || DASH}
					sentiment={vm.overGoals ? 'negative' : ''}
				/>
			</vigil.MetricStrip>
		</div>
	</section>

	<PillarTable pillars={vm.pillars} goalsUnknown={vm.budgetFailed} onedit={openSalary} />

	<div class="budget-section budget-pair">
		<ActivityList
			{vm}
			onedit={(item) =>
				openPanel(
					// SvelteKit keeps the last answer for a URL. A new one reads the expense again.
					`/expenses/${item.id}/edit?on=${item.day}&month=${vm.monthQuery}&t=${Date.now()}`
				)}
		/>
		<PlanItems
			{vm}
			onadd={openNewPlanItem}
			onedit={(id) => openPanel(`/expenses/plan-item/${id}?month=${vm.monthQuery}`)}
		/>
	</div>

	<div class="budget-section budget-pair">
		<InvestPanel {vm} error={fundError} onsetup={openSalary} />
		<TaxEstimate teaser={data.taxTeaser} />
	</div>

	<section id="expenses-categories-body" class="budget-section">
		<vigil.PanelHeader
			title={t('Categories')}
			desc={t('Labels like groceries or subscriptions for your spending.')}
		>
			{#snippet trailing()}
				<HeadAction onclick={() => openPanel('/expenses/category?month=' + vm.monthQuery)}
					>{t('Add category')}</HeadAction
				>
			{/snippet}
		</vigil.PanelHeader>
		{#if vm.categoriesFailed}
			<p class="text-subhead text-muted-foreground">{t('Could not load the categories.')}</p>
		{:else if vm.categories.length === 0}
			<p class="text-subhead text-muted-foreground">
				{t('No categories yet. Add custom labels or use the defaults when recording spend.')}
			</p>
		{:else}
			<CategoryLines categories={vm.categories} />
		{/if}
	</section>

	<div class="budget-section budget-pair">
		<RecurringList
			recurring={vm.recurring}
			failed={vm.recurringFailed}
			isPro={vm.isPro}
			onadd={() => openRecurring()}
			onlog={(id) => openPanel(`/expenses/record?month=${vm.monthQuery}&recurring=${id}`)}
			onedit={(id) => openRecurring('/' + id)}
		/>
		{#if vm.alertPolicy}
			<section>
				<vigil.PanelHeader title={t('Alerts')}>
					{#snippet trailing()}
						<HeadAction aria-label={t('Edit %@', t('Alerts'))} onclick={showAlerts}
							>{t('Edit')}</HeadAction
						>
					{/snippet}
				</vigil.PanelHeader>
				<p class="text-subhead text-muted-foreground">
					{t('Choose how far spending may go over your plan before you get an alert.')}
				</p>
			</section>
		{/if}
	</div>

	{#if vm.drift}
		<div class="budget-section">
			<SurplusPanel {vm} drift={vm.drift} onadd={openNewPlanItem} />
		</div>
	{:else if vm.driftFailed}
		<section class="budget-section">
			<vigil.PanelHeader title={t('Monthly surplus')} />
			<p class="text-subhead text-muted-foreground">{t('Could not load the monthly surplus.')}</p>
		</section>
	{/if}

	<div class="budget-section"><SavingsSuggestions {vm} /></div>

	{#if vm.hasSnapshot}
		<div class="budget-section">
			<BudgetSettings {vm} bind:alertsOpen />
		</div>
	{/if}

	{#if vm.hasPartner}
		<section class="budget-section">
			<vigil.PanelHeader title={t('Household partner')}>
				{#snippet trailing()}
					<HeadAction aria-label={t('Edit %@', t('Household partner'))} onclick={openPartner}
						>{t('Edit')}</HeadAction
					>
				{/snippet}
			</vigil.PanelHeader>
			<p class="text-subhead wrap-anywhere">{vm.partnerName}</p>
		</section>
	{/if}

	<dialog.Dialog id="expense-action-dialog" bind:open={dialogOpen}>
		<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
			{#if panel.kind === 'loading'}
				<div id="expense-action-loading" class="skeleton-indicator htmx-request">
					<ListSkeleton rows={3} />
				</div>
				<div id="expense-action-panel"></div>
			{:else if panel.kind === 'gate'}
				<div id="expense-action-panel"><ProGateOverlay featureName={panel.name} /></div>
			{:else if panel.kind === 'error'}
				<div id="expense-action-panel">
					<p class="text-sm text-danger" role="alert">{tLabel(panel.message)}</p>
				</div>
			{:else if panel.kind === 'receipts'}
				<ReceiptImportPanel data={panel.data as never} />
			{:else}
				{@const Panel = panel.component}
				<Panel vm={panel.vm as never} />
			{/if}
		</dialog.Content>
	</dialog.Dialog>
</div>

<style>
	/* Phone: title and actions, then the month under them. */
	.budget-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
	}
	.budget-header h1 {
		margin-right: auto;
	}
	.budget-actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.budget-month {
		width: 100%;
		order: 1;
	}
	/* The figures under the first one: lines on a phone, one row from 640px. */
	.budget-strip {
		margin-top: var(--space-4);
		border-bottom: 1px solid var(--border);
	}
	.budget-strip :global(.vigil-metric-strip) {
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
		margin-bottom: 0;
	}
	.budget-strip :global(.command-metric) {
		flex-direction: row;
		justify-content: space-between;
		gap: var(--space-3);
		padding-block: var(--space-3);
		border-top: 1px solid var(--border);
	}
	.budget-strip :global(.command-metric-label) {
		font-size: var(--text-subhead);
		font-weight: 400;
	}
	.budget-strip :global(.command-metric-value) {
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
		text-align: right;
	}
	.budget-section {
		border-top: 1px solid var(--border);
		padding-top: var(--space-6);
	}
	.budget-pair {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6) var(--space-8);
	}
	@media (min-width: 640px) {
		.budget-month {
			width: auto;
			order: 0;
		}
		.budget-header h1 {
			margin-right: 0;
		}
		.budget-actions {
			margin-left: auto;
		}
		.budget-strip {
			border-top: 1px solid var(--border);
			padding-block: var(--space-4);
		}
		.budget-strip :global(.vigil-metric-strip) {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: var(--space-4);
		}
		.budget-strip :global(.command-metric) {
			min-width: 0;
			flex-direction: column;
			gap: var(--space-1);
			padding: 0;
			border-top: 0;
		}
		.budget-strip :global(.command-metric-label) {
			font-size: var(--text-footnote);
		}
		.budget-strip :global(.command-metric-value) {
			font-size: var(--text-body);
			line-height: var(--text-body--line-height);
			text-align: left;
		}
	}
	@media (min-width: 1024px) {
		.budget-pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
