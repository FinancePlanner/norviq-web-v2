<script lang="ts">
	// simulator.Page(vm) — internal/pages/simulator/page.templ. Rendered by
	// GET /simulator and, after a no-JS post, by POST /simulator/preview and
	// POST /simulator/save.
	//
	// With JS: "Simulate" swaps the results panel only (Go hx-target
	// #simulator-result). "Add position" and "Save" answer the whole page in Go
	// (renderSimulator), which htmx then swapped into #simulator-result,
	// nesting a full page inside the panel; here they re-render the page.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		Field,
		SecondarySubmitButton,
		SelectField,
		SubmitButton,
		SwitchField
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { previewEnhance } from '../planning/preview-enhance.js';
	import SimulatorResult from './SimulatorResult.svelte';
	import {
		capitalValue,
		cashBasisPoints,
		claimedBasisPoints,
		isOverAllocated,
		percent,
		weightValue,
		type PageViewModel,
		type SimulatorActionData
	} from './vm.js';

	let { vm }: { vm: PageViewModel } = $props();

	let pageOverride = $state<PageViewModel | null>(null);
	let resultOverride = $state<PageViewModel | null>(null);
	let formKey = $state(0);
	const pageVM = $derived(pageOverride ?? vm);
	const resultVM = $derived(resultOverride ?? pageVM);
	const overAllocated = $derived(isOverAllocated(pageVM.draft));
	let resultEl = $state<HTMLElement | null>(null);

	function onData(data: SimulatorActionData) {
		if (data.scope === 'page') {
			pageOverride = data.vm;
			resultOverride = null;
			formKey++;
		} else {
			resultOverride = data.vm;
		}
	}

	const portfolioOptions = $derived(
		pageVM.portfolios.map((p) => ({
			value: p.id,
			label: p.name,
			selected: p.id === pageVM.selectedID
		}))
	);
</script>

<vigil.CanvasPage
	pageClass="simulator-page"
	title={t('Portfolio simulator')}
	subtitle={t('See what a portfolio would cost to build before you buy it.')}
>
	{#if pageVM.error}
		<div
			class="rounded-[var(--radius-control)] border border-destructive/40 bg-destructive/10 px-4 py-3 text-footnote text-destructive"
			role="alert"
		>
			{tLabel(pageVM.error)}
		</div>
	{/if}
	{#if pageVM.notice}
		<div
			class="rounded-[var(--radius-control)] border border-border bg-muted/40 px-4 py-3 text-footnote"
			role="status"
		>
			{tLabel(pageVM.notice)}
		</div>
	{/if}
	<div
		class="grid grid-cols-[minmax(0,1fr)] gap-[var(--card-pad)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
	>
		<vigil.Panel titleID="simulator-builder-title">
			<vigil.PanelHeader
				id="simulator-builder-title"
				title={t('Positions')}
				desc={t('Weights can add up to less than 100%. The rest is held as cash.')}
			/>
			{#key formKey}
				<form
					method="post"
					action="/simulator/preview"
					class="flex flex-col gap-4"
					use:enhance={previewEnhance<SimulatorActionData>(() => resultEl, onData)}
				>
					<Field name="name" label={t('Name')} type="text" value={pageVM.draft.name} />
					<div class="grid gap-4 sm:grid-cols-2">
						<Field
							name="targetCapital"
							label={t('Amount to invest')}
							type="number"
							value={capitalValue(pageVM.draft.targetCapital)}
							min="0"
							step="100"
						/>
						<Field
							name="baseCurrency"
							label={t('Currency')}
							type="text"
							value={pageVM.draft.baseCurrency}
						/>
					</div>
					{#if pageVM.portfolios.length > 0}
						<SelectField
							name="sourcePortfolioId"
							label={t('Compare against')}
							placeholder={t('Start from scratch')}
							description={t(
								'Start from the holdings of a portfolio and see which trades you would need.'
							)}
							options={portfolioOptions}
						/>
					{/if}
					<vigil.DataTable>
						<thead>
							<tr>
								<th scope="col">{t('Ticker')}</th>
								<th scope="col">{t('Weight %')}</th>
							</tr>
						</thead>
						<tbody>
							{#each pageVM.draft.legs as leg, index (index)}
								<tr>
									<td>
										<Field
											name="symbol"
											type="text"
											value={leg.symbol}
											placeholder="AAPL"
											aria-label={t('Ticker %@', index + 1)}
											autocapitalize="characters"
										/>
									</td>
									<td>
										<Field
											name="weight"
											type="number"
											value={weightValue(leg.targetBasisPoints)}
											aria-label={t('Weight %@', index + 1)}
											min="0"
											max="100"
											step="0.01"
										/>
									</td>
								</tr>
							{/each}
						</tbody>
					</vigil.DataTable>
					<div class="flex flex-wrap items-center justify-between gap-3">
						<p
							class={[
								'text-footnote',
								overAllocated && 'text-destructive',
								!overAllocated && 'text-muted-foreground'
							]}
						>
							{#if overAllocated}
								{t(
									'Weights total %@ — that is more than the whole portfolio.',
									percent(claimedBasisPoints(pageVM.draft))
								)}
							{:else}
								{t(
									'%@ allocated, %@ held as cash.',
									percent(claimedBasisPoints(pageVM.draft)),
									percent(cashBasisPoints(pageVM.draft))
								)}
							{/if}
						</p>
						<SecondarySubmitButton name="action" value="add-row" formnovalidate
							>{t('Add position')}</SecondarySubmitButton
						>
					</div>
					<SwitchField
						name="fractionalShares"
						label={t('Allow fractional shares')}
						description={t(
							'Off means whole shares only, which is what most brokers allow — and why there is usually cash left over.'
						)}
						checked={pageVM.draft.fractionalSharesEnabled}
						value="true"
					/>
					<div class="flex flex-wrap gap-2">
						<SubmitButton disabled={overAllocated}>{t('Simulate')}</SubmitButton>
						<SecondarySubmitButton disabled={overAllocated} formaction="/simulator/save"
							>{t('Save')}</SecondarySubmitButton
						>
					</div>
				</form>
			{/key}
		</vigil.Panel>
		<div id="simulator-result" bind:this={resultEl}>
			<SimulatorResult vm={resultVM} />
		</div>
	</div>
</vigil.CanvasPage>
