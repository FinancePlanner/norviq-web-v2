<script lang="ts">
	// pages/portfolio/holdings.templ HoldingsPage (+ scripts.js holdingsPage()).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { goto, invalidateAll } from '$app/navigation';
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
	import { defaultPortfolioID } from '#lib/features/portfolio/holdings/hero-vm.js';
	import HeroCard from '#lib/features/portfolio/holdings/HeroCard.svelte';
	import HoldingsTable from '#lib/features/portfolio/holdings/HoldingsTable.svelte';
	import PositionDialog from '#lib/features/portfolio/holdings/PositionDialog.svelte';
	import {
		holdingsChanged,
		withPoll,
		type HoldingsPollAnswer
	} from '#lib/features/portfolio/holdings/client.js';
	import { navContextFrom } from '#lib/nav/context.js';
	import { visibleDestinations } from '#lib/nav/visible.js';
	import type {
		AddPositionFormVM,
		PositionActionResult
	} from '#lib/features/portfolio/holdings/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);

	// The same test the sidebar's Cadence entry passes.
	const showCadence = $derived(
		visibleDestinations(navContextFrom(page.data)).some((d) => d.id === 'cadence')
	);

	// Poll: hx-trigger "load, every 20s [visible], visibilitychange [visible]", for
	// the portfolio and range on screen. A failed poll throws, so the query keeps
	// its last good answer, whole.
	const scope = $derived(page.url.searchParams.get('portfolio') || vm.selectedPortfolio);
	// The stock page needs no name for the default portfolio. Ids differ in case.
	const stockPortfolio = $derived(
		scope.toLowerCase() === defaultPortfolioID(vm.portfolios).toLowerCase() ? '' : scope
	);
	const pollQuery = createQuery(() => ({
		queryKey: ['portfolio-holdings-poll', scope, vm.selectedTimeRange],
		queryFn: async (): Promise<HoldingsPollAnswer> => {
			const query = new URLSearchParams({ portfolio: scope, range: vm.selectedTimeRange });
			const res = await fetch('/portfolio/quotes?' + query, {
				headers: { accept: 'application/json' }
			});
			if (!res.ok) throw new Error('portfolio poll ' + res.status);
			return await res.json();
		},
		refetchInterval: 20_000,
		refetchOnWindowFocus: true,
		staleTime: 0,
		retry: false
	}));
	const poll = $derived(pollQuery.data ?? null);
	const view = $derived(withPoll(vm, poll));
	const updatedAt = $derived(view === vm ? vm.updatedAt : (poll?.updatedAt ?? vm.updatedAt));
	// Whether the last finished poll failed. Not isError: without data a retry
	// goes back to pending, while the times of the last results stay. Offline,
	// the query pauses instead of failing.
	const stale = $derived(
		pollQuery.errorUpdatedAt > pollQuery.dataUpdatedAt || pollQuery.fetchStatus === 'paused'
	);

	// Dialogs. The add panel starts from the server form, which a failed submit
	// replaces. The other one holds what the last row action answered.
	let position = $state<PositionDialog>();
	let actionOpen = $state(false);
	// A load starts it afresh, also when what it was refused with is saved by then.
	let addForm = $derived<AddPositionFormVM>(vm.addPosition);
	// svelte-ignore state_referenced_locally
	let addOpen = $state(data.vm.showAddPosition);
	// One that was sent is not opened again: sent once more, it adds a second holding.
	let addDraft = $state.raw({});
	let addSent = false;
	function openAdd() {
		if (addSent) {
			addSent = false;
			addDraft = {};
			addForm = vm.addPosition;
		}
		dialog.openDialog('add-position-dialog');
	}
	// Closing the add form leaves it: an answer to it is then for `position` to tell.
	let addVisit = 0;
	$effect(() => {
		if (!addOpen) addVisit++;
	});

	// Holdings added or sold elsewhere need a reload, which would reset what is
	// typed in an open dialog: it waits until the dialog is closed.
	$effect(() => {
		if (holdingsChanged(vm, poll) && !addOpen && !actionOpen) void invalidateAll();
	});

	async function applyAdd(result: PositionActionResult) {
		if ('redirect' in result) {
			// HX-Redirect was a full navigation; close what it would have discarded.
			dialog.closeDialog('add-position-dialog');
			await goto(result.redirect, { invalidateAll: true });
		} else if (result.panel === 'add') addForm = result.form;
	}

	function add(form: HTMLFormElement) {
		const sent = addVisit;
		addSent = true;
		return position?.send(
			'add',
			['/portfolio/positions', 'POST', form],
			() => sent !== addVisit,
			applyAdd
		);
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
			<!-- A full load: the same address again would not run the server's. -->
			<a
				href={'/portfolio' + page.url.search}
				data-sveltekit-reload
				class="portfolio-retry-btn mt-4 inline-block">{t('Try again')}</a
			>
			<!-- An id that cannot open would fail the same way every time. -->
			{#if page.url.searchParams.get('portfolio')}
				<a href="/portfolio" class="ml-4 inline-block text-sm underline">{t('View portfolio')}</a>
			{/if}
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
					{#snippet children(close)}
						{#each menuLinks as link (link.label)}
							<a class="holdings-menu-item" href={link.href} onclick={close}>{t(link.label)}</a>
						{/each}
					{/snippet}
				</ActionMenu>
			</div>
			<PrimaryButton
				class="portfolio-add-btn holdings-add"
				data-guide="holding-add"
				onclick={openAdd}
			>
				{t('Add position')}
			</PrimaryButton>
		</header>
		{#if vm.followingPilot}
			<PilotFollowingBanner vm={vm.followingPilot} />
		{/if}
		<HeroCard vm={view} {showCadence} />
		<HoldingsTable
			positions={view.positions}
			assetFilters={vm.assetFilters}
			{updatedAt}
			{stale}
			isPro={vm.isPro}
			rangeKey={vm.selectedTimeRange}
			portfolioKey={page.url.searchParams.get('portfolio') ?? ''}
			{stockPortfolio}
			{importHref}
			onadd={openAdd}
			onaction={(url) => position?.load(url)}
			ondelete={(url) => position?.remove(url)}
		/>
		<dialog.Dialog id="add-position-dialog" bind:open={addOpen}>
			<dialog.Content class="glass-card vigil-modal-panel border-0 sm:max-w-2xl">
				{#key addDraft}
					<AddPositionPanel form={addForm} onsubmit={add} />
				{/key}
			</dialog.Content>
		</dialog.Dialog>
		<PositionDialog bind:this={position} bind:open={actionOpen} blocked={addOpen} />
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
