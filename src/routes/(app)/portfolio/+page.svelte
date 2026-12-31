<script lang="ts">
	// pages/portfolio/holdings.templ HoldingsPage (+ scripts.js holdingsPage()).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import {
		PilotFollowingBanner,
		PrimaryButton,
		SelectField
	} from '#lib/components/norviq/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import ActionMenu from '#lib/features/portfolio/holdings/ActionMenu.svelte';
	import AddPositionPanel from '#lib/features/portfolio/holdings/AddPositionPanel.svelte';
	import HeroCard from '#lib/features/portfolio/holdings/HeroCard.svelte';
	import HoldingsTable from '#lib/features/portfolio/holdings/HoldingsTable.svelte';
	import PositionActionPanel from '#lib/features/portfolio/holdings/PositionActionPanel.svelte';
	import { positionAction } from '#lib/features/portfolio/holdings/client.js';
	import { navContextFrom } from '#lib/nav/context.js';
	import { visibleDestinations } from '#lib/nav/visible.js';
	import type {
		AddPositionFormVM,
		PositionActionResult,
		PositionQuoteVM
	} from '#lib/features/portfolio/holdings/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);

	// The same test the sidebar's Cadence entry passes.
	const showCadence = $derived(
		visibleDestinations(navContextFrom(page.data)).some((d) => d.id === 'cadence')
	);

	// Quote poll: hx-trigger "load, every 20s [visible], visibilitychange [visible]".
	const quotesQuery = createQuery(() => ({
		queryKey: ['portfolio-holdings-quotes'],
		queryFn: async (): Promise<{ quotes: PositionQuoteVM[]; updatedAt: string } | null> => {
			const res = await fetch('/portfolio/quotes', { headers: { accept: 'application/json' } });
			if (!res.ok) return null;
			return await res.json();
		},
		refetchInterval: 20_000,
		refetchOnWindowFocus: true,
		staleTime: 0
	}));
	const quotes = $derived(new Map((quotesQuery.data?.quotes ?? []).map((q) => [q.id, q])));
	const updatedAt = $derived(quotesQuery.data?.updatedAt ?? '');

	// Dialogs. The add panel starts from the server form; a failed submit
	// replaces it (hx-swap outerHTML). The action panel holds whatever the
	// last row action answered (hx-target #position-action-panel).
	let addOverride = $state<AddPositionFormVM | null>(null);
	const addForm = $derived(addOverride ?? vm.addPosition);
	// svelte-ignore state_referenced_locally
	let addOpen = $state(data.vm.showAddPosition);
	let actionPanel = $state<Exclude<
		PositionActionResult,
		{ redirect: string } | { panel: 'add' }
	> | null>(null);

	async function apply(result: PositionActionResult | null) {
		if (!result) return;
		if ('redirect' in result) {
			// HX-Redirect was a full navigation; close what it would have discarded.
			dialog.closeDialog('add-position-dialog');
			dialog.closeDialog('position-action-dialog');
			addOverride = null;
			await goto(result.redirect, { invalidateAll: true });
			return;
		}
		if (result.panel === 'add') addOverride = result.form;
		else actionPanel = result;
	}

	async function openAction(url: string) {
		dialog.openDialog('position-action-dialog');
		await apply(await positionAction(url));
	}

	const scopeOptions = $derived(
		vm.portfolios.map((item) => ({
			value: item.id,
			label: item.name + ' (' + tLabel(item.mode) + ')',
			// EqualFold: /v1/portfolios lists upper-case UUIDs, links may carry lower-case.
			selected: item.id.toLowerCase() === vm.selectedPortfolio.toLowerCase()
		}))
	);
	const importHref = $derived(
		'/portfolio/import' +
			(vm.selectedPortfolio ? '?portfolio_list_id=' + encodeURIComponent(vm.selectedPortfolio) : '')
	);
	const menuLinks = $derived([
		{ label: 'One page', href: '/portfolio/one-page?portfolio=' + vm.selectedPortfolio },
		{ label: 'Manage', href: '/portfolios' },
		{ label: 'Import from broker', href: importHref }
	]);
</script>

<svelte:head>
	<title>{t('Portfolio')} - Norviq</title>
	<meta name="keywords" content="Portfolio holdings" />
	<meta name="description" content="View and manage your stock, ETF, and crypto positions." />
</svelte:head>

<div class="app-page-content vigil-deck-page portfolio-page portfolio-modern-page">
	{#if vm.hasLoadError}
		<div class="portfolio-error glass-card" role="alert">
			<p class="font-semibold">{t('Could not load portfolio')}</p>
			<p class="mt-2 text-sm text-muted-foreground">{tLabel(vm.errorMessage)}</p>
			<a href="/portfolio" class="portfolio-retry-btn mt-4 inline-block">{t('Try again')}</a>
		</div>
	{:else}
		<header class="holdings-header">
			<h1 class="vigil-page-title text-title1 font-bold tracking-tight">{t('Holdings')}</h1>
			<div class="holdings-tools">
				{#if vm.portfolios.length > 0}
					<SelectField
						id="portfolio-scope"
						name="portfolio"
						class="min-w-48"
						options={scopeOptions}
						aria-label={t('Portfolio')}
						onchange={(e) =>
							(window.location.href =
								'/portfolio?portfolio=' + encodeURIComponent(e.currentTarget.value))}
					/>
				{/if}
				<ActionMenu label={t('More actions')} class="btn-secondary size-11 !p-0">
					{#each menuLinks as link (link.label)}
						<a class="holdings-menu-item" href={link.href}>{t(link.label)}</a>
					{/each}
				</ActionMenu>
			</div>
			<PrimaryButton
				class="portfolio-add-btn holdings-add"
				data-guide="holding-add"
				onclick={() => dialog.openDialog('add-position-dialog')}
			>
				{t('Add position')}
			</PrimaryButton>
		</header>
		{#if vm.followingPilot}
			<PilotFollowingBanner vm={vm.followingPilot} />
		{/if}
		<HeroCard {vm} {showCadence} />
		<HoldingsTable
			positions={vm.positions}
			assetFilters={vm.assetFilters}
			{quotes}
			{updatedAt}
			isPro={vm.isPro}
			rangeKey={vm.selectedTimeRange}
			{importHref}
			onadd={() => dialog.openDialog('add-position-dialog')}
			onaction={openAction}
			ondelete={async (url) => apply(await positionAction(url, 'DELETE'))}
		/>
		<dialog.Dialog id="add-position-dialog" bind:open={addOpen}>
			<dialog.Content class="glass-card vigil-modal-panel border-0 sm:max-w-2xl">
				<AddPositionPanel
					form={addForm}
					onsubmit={async (form) =>
						apply(await positionAction('/portfolio/positions', 'POST', form))}
				/>
			</dialog.Content>
		</dialog.Dialog>
		<dialog.Dialog id="position-action-dialog">
			<dialog.Content class="glass-card vigil-modal-panel border-0 sm:max-w-2xl">
				{#if actionPanel}
					<PositionActionPanel
						result={actionPanel}
						onsubmit={async (form, method, url) => apply(await positionAction(url, method, form))}
						onrequest={async (method, url) => apply(await positionAction(url, method))}
					/>
				{:else}
					<div id="position-action-panel"></div>
				{/if}
			</dialog.Content>
		</dialog.Dialog>
	{/if}
</div>

<style>
	/* Phone: title and Add position, then the portfolio and the menu under them. */
	.holdings-header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-3) var(--space-2);
	}
	.holdings-tools {
		display: flex;
		grid-column: 1 / -1;
		grid-row: 2;
		gap: var(--space-2);
	}
	.holdings-tools > :global(:first-child:not(button)) {
		flex: 1;
		min-width: 0;
	}
	.holdings-header :global(.holdings-add) {
		grid-column: 2;
		grid-row: 1;
		width: auto;
	}
	@media (min-width: 640px) {
		.holdings-header {
			display: flex;
		}
		.holdings-header h1 {
			margin-right: auto;
		}
		.holdings-tools > :global(:first-child:not(button)) {
			flex: none;
		}
	}
</style>
