<script lang="ts">
	// The way back, another stock, what can be done with this one, and its tabs.
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import Plus from '@lucide/svelte/icons/plus';
	import { PrimaryButton } from '#lib/components/norviq/index.js';
	import StockSubNav from '#lib/components/shell/StockSubNav.svelte';
	import AssetSearch from '#lib/features/dashboard/command-center/AssetSearch.svelte';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { stockDetailTabs } from '#lib/nav.js';
	import type { DetailViewModel } from './detail.js';
	import PositionActionsMenu from './PositionActionsMenu.svelte';
	import type { PositionActionKind } from './PositionDialog.svelte';
	import ShareButton from './ShareButton.svelte';
	import WatchButton from './WatchButton.svelte';

	let {
		vm,
		isPro,
		shareURL,
		onaction
	}: {
		vm: DetailViewModel;
		isPro: boolean;
		/** The stock's public page; '' when it has none. */
		shareURL: string;
		onaction: (kind: PositionActionKind) => void;
	} = $props();

	const lower = $derived(vm.symbol.toLowerCase());
	const back = $derived(
		!vm.hasPosition && !vm.holdingUnknown && vm.activeTab === 'earnings'
			? { href: '/portfolio/earnings', label: t('Earnings calendar') }
			: { href: positionActionURL('/portfolio', '', vm.portfolio), label: t('Holdings') }
	);
	const addHref = $derived.by(() => {
		const query = new URLSearchParams({ add: 'position', symbol: vm.symbol });
		if (vm.portfolio) query.set('portfolio', vm.portfolio);
		return `/portfolio?${query}`;
	});
</script>

{#snippet backLink(place: string)}
	<a href={back.href} class={['back', place]}>
		<ChevronLeft class="size-4 shrink-0" aria-hidden="true" data-lucide="icon" />
		<span>{back.label}</span>
	</a>
{/snippet}

<div class="stock-toolbar">
	{@render backLink('above')}
	<div class="glass-card bar">
		<div class="row">
			{@render backLink('inside')}
			<div class="picker">
				<!-- Another stock is another search. -->
				{#key vm.symbol}<AssetSearch placeholder={t('Find a stock')} />{/key}
			</div>
			{#if !vm.hasLoadError}
				<div class="actions">
					{#if shareURL}<ShareButton url={shareURL} title={vm.companyName} />{/if}
					{#if vm.holdingUnknown}
						<!-- Neither what one does with a holding nor what one does without. -->
					{:else if !vm.hasPosition}
						<!-- What it says is of one stock, so the next one has its own. -->
						<div class="hidden items-center gap-3 sm:flex">
							{#key vm.symbol}<WatchButton symbol={vm.symbol} />{/key}
						</div>
						<PrimaryButton href={addHref} class="stock-button" aria-label={t('Add to holdings')}>
							<Plus class="size-4" aria-hidden="true" data-lucide="icon" />
							<span class="xl:hidden">{t('Add')}</span>
							<span class="hidden xl:inline">{t('Add to holdings')}</span>
						</PrimaryButton>
					{:else if vm.positionID !== ''}
						<PositionActionsMenu {isPro} {onaction} />
					{/if}
				</div>
			{/if}
		</div>
		<StockSubNav
			symbol={vm.symbol}
			tabs={stockDetailTabs(lower)}
			activePath={'/portfolio/' + lower + (vm.activeTab !== '' ? '/' + vm.activeTab : '')}
			portfolio={vm.portfolio}
		/>
	</div>
</div>

<style>
	.bar {
		/* The results of the search lie over the cards below. */
		position: relative;
		z-index: 30;
		--pad: var(--space-3);
		--control: 2.75rem;
		padding: var(--space-3) 0 0;
	}
	.row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding-inline: var(--pad);
	}
	.back {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: var(--space-1);
		min-height: 1.75rem;
		font-size: var(--text-subhead);
		font-weight: 600;
		color: var(--color-tint);
	}
	.back.above {
		margin-bottom: var(--space-4);
	}
	.back.inside {
		display: none;
	}
	.picker {
		flex: 1;
		min-width: 0;
	}
	/* On a phone the results take the width of the card, not of the field. */
	.picker :global(.pines-search) {
		position: static;
	}
	.picker :global(.pines-search-results) {
		inset-inline: var(--pad);
		top: calc(var(--space-3) + var(--control));
	}
	.picker :global(.pines-search-input) {
		height: var(--control);
		padding-block: 0;
		padding-left: 2.375rem;
		border: 1px solid var(--input);
		border-radius: var(--radius-md);
		background: var(--color-card-bg);
		font-size: var(--text-subhead);
	}
	/* Room for the button that clears the field only when there is something to clear. */
	.picker :global(.pines-search-input:placeholder-shown) {
		padding-right: var(--space-2);
		text-overflow: ellipsis;
	}
	.picker :global(.pines-search-icon) {
		left: var(--space-3);
		width: 1rem;
		height: 1rem;
	}
	.actions {
		display: flex;
		flex-shrink: 0;
		align-items: center;
		gap: var(--space-2);
	}
	.actions :global(:is(.stock-button, .stock-icon-button, .stock-manage)) {
		height: var(--control);
		border-radius: var(--radius-md);
		font-size: var(--text-footnote);
		font-weight: 600;
	}
	.actions :global(.stock-button) {
		padding-inline: var(--space-3);
	}
	.actions :global(:is(.stock-icon-button, .stock-manage)) {
		width: var(--control);
		padding: 0;
	}
	/* The same outline on the three that are not the main action. */
	.actions :global(:is(.stock-icon-button, .stock-manage, form .stock-button)) {
		border: 1px solid var(--input);
		background: var(--color-card-bg);
		box-shadow: none;
		color: var(--foreground);
	}
	@media (min-width: 640px) {
		.bar {
			--pad: var(--card-pad);
			--control: 2.5rem;
		}
		/* What does not fit beside a field one can type in goes under it. */
		.row {
			flex-wrap: wrap;
			gap: var(--space-2) var(--space-4);
		}
		.back.above {
			display: none;
		}
		.back.inside {
			display: inline-flex;
		}
		.picker {
			flex-basis: 12rem;
			min-width: 12rem;
		}
		.picker :global(.pines-search) {
			position: relative;
		}
		.picker :global(.pines-search-results) {
			inset-inline: 0 auto;
			top: 100%;
			width: 24rem;
		}
		.actions {
			flex-shrink: 1;
			flex-wrap: wrap;
			justify-content: flex-end;
			margin-left: auto;
		}
		.actions :global(:is(.stock-button, .stock-manage)) {
			width: auto;
			padding-inline: var(--space-4);
			font-size: var(--text-subhead);
		}
	}
	@media (min-width: 768px) {
		.picker {
			max-width: 16.25rem;
		}
	}
</style>
