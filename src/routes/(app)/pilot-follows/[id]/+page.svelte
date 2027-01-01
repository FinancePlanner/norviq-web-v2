<script lang="ts">
	// pages/pilots/follow_detail.templ FollowDetailPage.
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import { SecondarySubmitButton, withSpinner } from '#lib/components/norviq/index.js';
	import EChart from '#lib/charts/EChart.svelte';
	import { wealthLine } from '#lib/charts/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import SymbolLink from '#lib/features/settings-admin/pilots/SymbolLink.svelte';
	import { DISCLAIMER } from '#lib/features/settings-admin/pilots/vm.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	// Go built charts.WealthLine("pilot_follow_value", …) server-side; a failed
	// build fell back to "The value chart is unavailable right now."
	const chart = $derived(
		vm.chartLabels.length >= 2
			? wealthLine('pilot_follow_value', vm.chartLabels, vm.chartValues, {
					currency: vm.currency,
					locale: locale()
				})
			: null
	);
	const chartNote = $derived(
		vm.chartLabels.length >= 2 && !chart
			? t('The value chart is unavailable right now.')
			: vm.chartNote
	);

	const stopConfirm = t(
		'Stop following? The portfolio or watchlist and everything copied into it stay where they are.'
	);
</script>

<svelte:head>
	<title>{tLabel(data.title)} - Norviq</title>
</svelte:head>

{#snippet followDetailActions()}
	{#if vm.targetHref}
		<a
			href={vm.targetHref}
			class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
			>{tLabel(vm.targetLinkLabel)}</a
		>
	{/if}
	<a
		href={vm.pilot.href}
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		>{t('About %@', vm.pilot.name)}</a
	>
{/snippet}

<vigil.CanvasPage
	pageClass="pilot-follow-detail-page"
	title={t('Following %@', vm.pilot.name)}
	subtitle={vm.targetLabel + ', ' + vm.statusLabel}
	actions={followDetailActions}
>
	{#if vm.notice}
		<div class="rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-sm" role="status">
			{tLabel(vm.notice)}
		</div>
	{/if}
	{#if vm.error}
		<div class="rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-sm" role="alert">
			{tLabel(vm.error)}
		</div>
	{/if}
	<div class="rounded-lg bg-current/5 px-4 py-3 text-sm" role="note">
		<p class="font-medium">{t('Simulated trades')}</p>
		<p class="mt-1 text-muted-foreground">{tLabel(DISCLAIMER)}</p>
	</div>
	{#if vm.paused}
		<p class="text-sm" role="status">
			{t('Paused. Norviq is not copying new trades until you resume.')}
		</p>
	{/if}
	{#if vm.waiting}
		<p class="text-sm text-muted-foreground">
			{t(
				'Waiting for the first copied trades. Norviq applies the latest disclosures within a few hours.'
			)}
		</p>
	{/if}
	{#if vm.isPortfolio}
		<div>
			<vigil.MetricStrip>
				<vigil.Metric label={t('Started with')} value={vm.startingCapital} />
				<vigil.Metric label={t('Value now')} value={vm.latestValue} sentiment={vm.changeTone} />
				<vigil.Metric label={t('Change')} value={vm.change} sentiment={vm.changeTone} />
			</vigil.MetricStrip>
		</div>
		<vigil.Panel titleID="pilot-follow-value-title">
			<vigil.PanelHeader
				id="pilot-follow-value-title"
				title={t('Simulated value')}
				desc={t('Daily, from the copied trades')}
			/>
			{#if chart}
				<EChart {...chart} />
			{:else}
				<p class="text-sm text-muted-foreground">{tLabel(chartNote)}</p>
			{/if}
		</vigil.Panel>
	{/if}
	<vigil.Panel titleID="pilot-follow-events-title">
		<vigil.PanelHeader
			id="pilot-follow-events-title"
			title={t('Copied trades')}
			desc={t('Newest first. Priced when Norviq saw the disclosure.')}
		/>
		{#if vm.eventsError}
			<p class="text-sm text-muted-foreground">
				{t('The trade log is unavailable right now. Try again shortly.')}
			</p>
		{:else if vm.events.length === 0}
			<p class="text-sm text-muted-foreground">{t('No trades copied yet.')}</p>
		{:else}
			<vigil.DataTable box={scrollRegion(t('Table: %@', t('Copied trades')))}>
				<thead>
					<tr>
						<th>{t('Date')}</th>
						<th>{t('Change')}</th>
						<th>{t('Symbol')}</th>
						<th>{t('Shares')}</th>
						<th>{t('Price')}</th>
						<th>{t('Note')}</th>
					</tr>
				</thead>
				<tbody>
					{#each vm.events as row, i (i)}
						<tr>
							<td class="whitespace-nowrap tabular-nums">{tLabel(row.when)}</td>
							<td>
								<span
									class={{
										'text-success': row.tone === 'positive',
										'text-danger': row.tone === 'negative'
									}}>{tLabel(row.label)}</span
								>
							</td>
							<td class="vigil-mono font-semibold"
								><SymbolLink symbol={row.symbol} href={row.symbolHref} /></td
							>
							<td class="vigil-mono tabular-nums">{row.quantity}</td>
							<td class="vigil-mono tabular-nums">{row.price}</td>
							<td class="text-muted-foreground">{tLabel(row.note)}</td>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		{/if}
	</vigil.Panel>
	<vigil.Panel titleID="pilot-follow-manage-title">
		<vigil.PanelHeader id="pilot-follow-manage-title" title={t('Manage')} />
		<div class="flex flex-wrap gap-3">
			<form method="post" action="?/status" use:enhance={withSpinner()}>
				{#if vm.paused}
					<input type="hidden" name="status" value="active" />
					<SecondarySubmitButton>{t('Resume')}</SecondarySubmitButton>
				{:else}
					<input type="hidden" name="status" value="paused" />
					<SecondarySubmitButton>{t('Pause')}</SecondarySubmitButton>
				{/if}
			</form>
			<form
				method="post"
				action="?/stop"
				use:enhance={withSpinner(({ cancel }) => {
					// hx-confirm
					if (!window.confirm(stopConfirm)) cancel();
				})}
			>
				<SecondarySubmitButton>{t('Stop following')}</SecondarySubmitButton>
			</form>
		</div>
		<p class="mt-3 text-xs text-muted-foreground">
			{t(
				'Stopping keeps the portfolio or watchlist and everything already copied into it. While you follow, hand edits to the portfolio are blocked so the simulation stays consistent.'
			)}
		</p>
	</vigil.Panel>
</vigil.CanvasPage>
