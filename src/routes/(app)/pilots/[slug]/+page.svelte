<script lang="ts">
	// pages/pilots/detail.templ DetailPage.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { scrollRegion } from '#lib/components/norviq/scroll-region.js';
	import SymbolLink from '#lib/features/settings-admin/pilots/SymbolLink.svelte';
	import { DISCLAIMER, NO_TRADES_YET } from '#lib/features/settings-admin/pilots/vm.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>{tLabel(data.title)} - Norviq</title>
</svelte:head>

{#snippet detailActions()}
	<a
		href="/pilots"
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		>{t('All pilots')}</a
	>
	{#if vm.following}
		<a
			href={vm.following.href}
			class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
			>{t('View your follow')}</a
		>
	{/if}
	{#if vm.pilot.followHref}
		<a href={vm.pilot.followHref} class="btn-primary w-auto px-4 py-2 text-sm">{t('Follow')}</a>
	{/if}
{/snippet}

<vigil.CanvasPage
	pageClass="pilot-detail-page"
	title={vm.pilot.name}
	subtitle={tLabel(vm.pilot.kindLabel)}
	actions={detailActions}
>
	{#if vm.pilot.updatedLabel}
		<p class="text-sm text-muted-foreground">{tLabel(vm.pilot.updatedLabel)}</p>
	{/if}
	{#if !vm.pilot.hasTrades}
		<p class="text-sm" role="status">
			{t(
				'%@. Norviq lists this pilot but has not seen a disclosed trade, so there is nothing to follow yet.',
				NO_TRADES_YET
			)}
		</p>
	{/if}
	<vigil.Panel titleID="pilot-notes-title">
		<vigil.PanelHeader id="pilot-notes-title" title={t('Before you follow')} />
		<ul class="space-y-2 text-sm text-muted-foreground" role="list">
			{#if vm.lagNote}
				<li>{tLabel(vm.lagNote)}</li>
			{/if}
			{#if vm.skippedPutsNote}
				<li>{tLabel(vm.skippedPutsNote)}</li>
			{/if}
			<li>{tLabel(DISCLAIMER)}</li>
		</ul>
	</vigil.Panel>
	{#if vm.weights.length > 0}
		<vigil.Panel titleID="pilot-weights-title">
			<vigil.PanelHeader
				id="pilot-weights-title"
				title={t('Current book')}
				desc={t('What a what-if portfolio follow would hold, by weight')}
			/>
			<vigil.DataTable box={scrollRegion(t('Table: %@', t('Current book')))}>
				<thead>
					<tr>
						<th>{t('Symbol')}</th>
						<th>{t('Weight')}</th>
					</tr>
				</thead>
				<tbody>
					{#each vm.weights as row, i (i)}
						<tr>
							<td class="vigil-mono font-semibold"
								><SymbolLink symbol={row.symbol} href={row.symbolHref} /></td
							>
							<td class="vigil-mono tabular-nums">{row.weight}</td>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		</vigil.Panel>
	{/if}
	{#if vm.disclosures.length > 0}
		<vigil.Panel titleID="pilot-disclosures-title">
			<vigil.PanelHeader
				id="pilot-disclosures-title"
				title={t('Recent disclosures')}
				desc={t('Newest first, as filed')}
			/>
			<vigil.DataTable box={scrollRegion(t('Table: %@', t('Recent disclosures')))}>
				<thead>
					<tr>
						<th>{t('Symbol')}</th>
						<th>{t('Trade')}</th>
						<th>{t('Instrument')}</th>
						<th>{t('Amount')}</th>
						<th>{t('Traded')}</th>
						<th>{t('Disclosed')}</th>
					</tr>
				</thead>
				<tbody>
					{#each vm.disclosures as row, i (i)}
						<tr>
							<td class="vigil-mono font-semibold"
								><SymbolLink symbol={row.symbol} href={row.symbolHref} /></td
							>
							<td>{tLabel(row.side)}</td>
							<td class="text-muted-foreground">{tLabel(row.instrument)}</td>
							<td class="vigil-mono tabular-nums">{row.amount}</td>
							<td class="whitespace-nowrap tabular-nums">{row.traded}</td>
							<td class="whitespace-nowrap text-muted-foreground tabular-nums">{row.disclosed}</td>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		</vigil.Panel>
	{/if}
</vigil.CanvasPage>
