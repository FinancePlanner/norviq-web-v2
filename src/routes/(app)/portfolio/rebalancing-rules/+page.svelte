<script lang="ts">
	// pages/automation/page.templ RebalancingPage (rebalancing rules).
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import CheckboxField from '#lib/components/norviq/CheckboxField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import {
		amount,
		fixed,
		moment,
		policyCadence,
		policyCurrency,
		policyDrift,
		policyEnabled,
		portfolioOptions,
		targetText
	} from '#lib/features/portfolio/automation/format.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	const cadence = $derived(policyCadence(vm.policy));
	const eventAct = (eventID: string, name: string) =>
		`/portfolio/rebalancing-rules?id=${encodeURIComponent(vm.selectedID)}&event=${encodeURIComponent(eventID)}&/${name}`;
</script>

<svelte:head>
	<title>{t('Rebalancing rules')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

<div class="app-page-content vigil-deck-page automation-modern-page">
	<vigil.ModernPageHeader
		title={t('Rebalancing rules')}
		subtitle={t('Draft trades are review-only and never execute automatically.')}
	/>
	{#if vm.error}
		<div class="rounded-xl border border-danger p-4" role="alert">{tLabel(vm.error)}</div>
	{/if}
	<section class="glass-card">
		<form class="flex flex-wrap items-end gap-4" method="get" action="/portfolio/rebalancing-rules">
			<SelectField
				name="portfolio"
				label={t('Portfolio')}
				required
				wrapperClass="grid gap-1 text-sm"
				options={portfolioOptions(vm.portfolios, (id) => vm.selectedID === id, '')}
			/>
			<SubmitButton>{t('Open')}</SubmitButton>
		</form>
	</section>
	{#if vm.selectedID}
		{#key vm}
			<section class="glass-card">
				<vigil.PanelHeader title={t('Policy')} />
				<form
					class="grid gap-4 md:grid-cols-3"
					method="POST"
					action={`/portfolio/rebalancing-rules?id=${encodeURIComponent(vm.selectedID)}&/save`}
					use:enhance={withSpinner()}
				>
					<SelectField
						name="cadence"
						label={t('Cadence')}
						wrapperClass="grid gap-1 text-sm"
						options={[
							{ value: 'quarterly', label: t('Quarterly'), selected: cadence === 'quarterly' },
							{ value: 'monthly', label: t('Monthly'), selected: cadence === 'monthly' },
							{ value: 'semiannual', label: t('Semi-annual'), selected: cadence === 'semiannual' },
							{ value: 'annual', label: t('Annual'), selected: cadence === 'annual' },
							{ value: 'disabled', label: t('Drift only'), selected: cadence === 'disabled' }
						]}
					/><Field
						name="drift"
						label={t('Drift threshold %')}
						type="number"
						value={policyDrift(vm.policy)}
						wrapperClass="grid gap-1 text-sm"
						step="0.1"
						min="0.1"
						max="100"
					/><Field
						name="base_currency"
						label={t('Base currency')}
						value={policyCurrency(vm.policy)}
						required
						class="tabular-nums"
						wrapperClass="grid gap-1 text-sm"
						minlength={3}
						maxlength={3}
					/><Field
						name="targets"
						label={t('Targets')}
						value={targetText(vm.policy)}
						placeholder={t('AAPL:60,MSFT:30,cash:10')}
						description={t('Use SYMBOL:PERCENT pairs totaling 100%.')}
						required
						wrapperClass="grid gap-1 text-sm md:col-span-2"
					/><CheckboxField
						name="enabled"
						label={t('Enabled')}
						checked={policyEnabled(vm.policy)}
						wrapperClass="flex items-center gap-2 text-sm"
					/>
					<div><SubmitButton class="btn-primary">{t('Save and preview')}</SubmitButton></div>
				</form>
			</section>
		{/key}
	{/if}
	{#if vm.preview}
		<section class="glass-card">
			<vigil.PanelHeader title={t('Review draft')} />
			<p class="text-sm text-muted-foreground">
				{t(
					'%@, maximum drift %@%%',
					amount(vm.preview.portfolioValue, vm.preview.currency, locale()),
					fixed(vm.preview.maximumDrift * 100, 1)
				)}
			</p>
			{#each vm.preview.warnings ?? [] as warning, i (i)}
				<p class="mt-2 rounded-lg border border-warning p-2 text-sm" role="status">
					{tLabel(warning)}
				</p>
			{/each}
			<div class="mt-4 overflow-x-auto" {@attach scrollRegion(t('Review draft'))}>
				<table class="w-full text-sm">
					<thead
						><tr class="text-left"
							><th>{t('Asset')}</th><th>{t('Action')}</th><th>{t('Current')}</th><th
								>{t('Target')}</th
							><th>{t('Amount')}</th></tr
						></thead
					>
					<tbody>
						{#each vm.preview.trades ?? [] as trade, i (i)}
							<tr class="border-t border-border"
								><td class="py-2">
									{#if trade.symbol !== null && trade.symbol !== undefined}
										{trade.symbol}
									{:else}
										{t('Cash')}
									{/if}
								</td><td>{tLabel(trade.action)}</td><td>{fixed(trade.currentWeight * 100, 1)}%</td
								><td>{fixed(trade.targetWeight * 100, 1)}%</td><td
									>{amount(trade.amount, vm.preview.currency, locale())}</td
								></tr
							>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
	{#if vm.events.length > 0}
		<section class="glass-card">
			<vigil.PanelHeader title={t('Rebalance events')} />
			<div class="space-y-3">
				{#each vm.events as event, i (i)}
					<article class="glass-card rounded-xl border border-black/5 p-4 dark:border-white/10">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div>
								<p class="font-medium">{tLabel(event.status)}</p>
								<p class="text-sm text-muted-foreground">
									{t(
										'%@, %@, maximum drift %@%%',
										moment(event.createdAt, locale(), data.timezone ?? 'UTC'),
										amount(event.preview.portfolioValue, event.preview.currency, locale()),
										fixed(event.preview.maximumDrift * 100, 1)
									)}
								</p>
							</div>
							{#if event.status === 'pending'}
								<div class="flex gap-2">
									<form
										method="POST"
										action={eventAct(event.id, 'confirm')}
										use:enhance={withSpinner()}
									>
										<SubmitButton class="btn-primary">{t('Confirm reviewed')}</SubmitButton>
									</form>
									<form
										method="POST"
										action={eventAct(event.id, 'dismiss')}
										use:enhance={withSpinner()}
									>
										<SubmitButton>{t('Dismiss')}</SubmitButton>
									</form>
								</div>
							{/if}
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}
</div>
