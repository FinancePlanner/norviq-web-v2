<script lang="ts">
	// The holdings list: a table from 768px, a list below it. The whole row opens
	// the stock through the link on its name, which is stretched over the row; the
	// action menu sits above that. Filter and sort are kept here.
	import { onMount } from 'svelte';
	import { Icon, NativeButton, SelectField, SentimentBadge } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import QuoteRefreshStatus from '../QuoteRefreshStatus.svelte';
	import ActionMenu from './ActionMenu.svelte';
	import { positionActionURL } from './client.js';
	import {
		HOLDINGS_SORT_KEY,
		categoryFilter,
		holdingsComparators,
		parseHoldingsSort,
		type HoldingsSort
	} from './sort.js';
	import type { AssetFilterVM, PositionRowVM } from './types.js';

	let {
		positions,
		assetFilters,
		updatedAt,
		stale = false,
		isPro,
		rangeKey,
		portfolioKey = '',
		stockPortfolio = '',
		importHref,
		onadd,
		onaction,
		ondelete
	}: {
		positions: PositionRowVM[];
		assetFilters: AssetFilterVM[];
		updatedAt: string;
		stale?: boolean;
		isPro: boolean;
		rangeKey: string;
		/** The portfolio named in the address, for the row actions. */
		portfolioKey?: string;
		/** The portfolio the links to a stock name; '' for the default one. */
		stockPortfolio?: string;
		importHref: string;
		onadd: () => void;
		/** A row action that answers with a panel for the dialog. */
		onaction: (url: string) => void;
		/** Delete, already confirmed. */
		ondelete: (url: string) => void;
	} = $props();

	let filter = $state('all');
	let sort = $state<HoldingsSort>('name');
	onMount(() => {
		try {
			sort = parseHoldingsSort(localStorage.getItem(HOLDINGS_SORT_KEY));
		} catch {
			/* storage blocked */
		}
	});
	function sortBy(value: string) {
		sort = parseHoldingsSort(value);
		try {
			localStorage.setItem(HOLDINGS_SORT_KEY, sort);
		} catch {
			/* storage blocked */
		}
	}

	const rows = $derived(
		positions.filter((p) => categoryFilter(p.category, filter)).toSorted(holdingsComparators[sort])
	);

	// A poll can reorder rows, and moving an open modal dialog takes it out of the
	// top layer: close any open menu before its row moves.
	let section = $state<HTMLElement>();
	const order = $derived(rows.map((r) => r.id).join());
	$effect.pre(() => {
		void order;
		section?.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close());
	});

	const columns: { label: string; sort?: HoldingsSort; order?: 'ascending' | 'descending' }[] = [
		{ label: 'Holding', sort: 'name', order: 'ascending' },
		{ label: 'Price' },
		{ label: 'Shares' },
		{ label: 'Value' },
		{ label: 'Today' },
		{ label: 'Total gain', sort: 'gains', order: 'descending' },
		{ label: '% of portfolio', sort: 'weight', order: 'descending' }
	];

	// By the printed sign, so a zero, which has none, is neutral as in the strip.
	const tone = (value: string) =>
		value.startsWith('+')
			? 'text-[var(--color-gain)]'
			: value.startsWith('−')
				? 'text-[var(--color-loss)]'
				: '';

	function act(row: PositionRowVM, path: string) {
		onaction(positionActionURL('/portfolio/positions/' + row.id + path, rangeKey, portfolioKey));
	}

	function remove(row: PositionRowVM) {
		if (window.confirm(t('Delete this position from your portfolio?')))
			ondelete(positionActionURL('/portfolio/positions/' + row.id, rangeKey, portfolioKey));
	}
</script>

{#snippet menu(row: PositionRowVM)}
	<ActionMenu
		label={t('Actions for %@', row.symbol)}
		class="relative z-10 size-11 rounded-lg text-muted-foreground hover:bg-accent md:size-8"
	>
		{#snippet children(close)}
			{@const choose = (action: () => void) => () => {
				close();
				action();
			}}
			<button type="button" class="holdings-menu-item" onclick={choose(() => act(row, '/edit'))}
				>{t('Edit')}</button
			>
			<button type="button" class="holdings-menu-item" onclick={choose(() => act(row, '/sell'))}
				>{t('Sell')}</button
			>
			<button type="button" class="holdings-menu-item" onclick={choose(() => act(row, '/alert'))}>
				{#if row.targetAlertID !== ''}
					<span>{t('Edit price alert')}</span>
					<span class="text-muted-foreground tabular-nums">{row.targetAlertPrice}</span>
				{:else if isPro}
					{t('Add price alert')}
				{:else}
					{t('Price alert (Pro)')}
				{/if}
			</button>
			<button
				type="button"
				class="holdings-menu-item text-destructive"
				onclick={choose(() => remove(row))}>{t('Delete position')}</button
			>
		{/snippet}
	</ActionMenu>
{/snippet}

{#snippet name(row: PositionRowVM)}
	<span class="flex flex-wrap items-center gap-2">
		<a
			href={positionActionURL(row.detailURL, '', stockPortfolio)}
			class="font-semibold after:absolute after:inset-0">{row.symbol}</a
		>
		{#if row.sentiment.hasReading}
			<SentimentBadge vm={row.sentiment} />
		{/if}
	</span>
{/snippet}

<!-- On a phone a note keeps to one line; the stock page has all of it. -->
{#snippet extras(row: PositionRowVM)}
	{#if row.notes !== ''}
		<span class="block text-footnote text-muted-foreground max-md:truncate">{row.notes}</span>
	{/if}
	{#if row.targetAlertPrice !== ''}
		<span class="flex items-center gap-1 text-footnote text-muted-foreground">
			<Icon name="bell" class="size-3" />
			<span class="sr-only">{t('Price alert')}</span>
			<span class="tabular-nums">{row.targetAlertPrice}</span>
		</span>
	{/if}
{/snippet}

{#if positions.length === 0}
	<div class="portfolio-empty empty-state-inline">
		<p class="empty-state-inline-title">{t('No positions')}</p>
		<p class="empty-state-inline-desc">{t('Add your first holding or change your filter.')}</p>
		<div class="mt-4 flex flex-wrap gap-2">
			<NativeButton class="btn-primary" onclick={onadd}>{t('Add position')}</NativeButton>
			<a class="btn-secondary" href={importHref}>{t('Import from broker')}</a>
		</div>
	</div>
{:else}
	<!-- One block: the controls and the refresh time belong to the list. -->
	<section bind:this={section}>
		<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
			<!-- The grid's gap is the distance below the title here. -->
			<div class="[&>div]:!mb-0">
				<vigil.PanelHeader
					title={positions.length === 1 ? t('1 holding') : t('%d holdings', positions.length)}
				/>
			</div>
			<div class="md:hidden">
				<SelectField
					id="portfolio-sort"
					name="sort"
					options={[
						{ value: 'name', label: t('Name') },
						{ value: 'gains', label: t('Gains') },
						{ value: 'weight', label: t('% of portfolio') }
					]}
					aria-label={t('Sort holdings')}
					bind:value={() => sort, (v) => sortBy(typeof v === 'string' ? v : '')}
				/>
			</div>
			<div
				class="segmented-control holdings-filter col-span-2 md:col-span-1"
				role="group"
				aria-label={t('Filter holdings')}
			>
				{#each assetFilters as f (f.id)}
					<button
						type="button"
						class={[
							'segmented-link min-h-11 flex-1 md:min-h-0',
							filter === f.id && 'segmented-link-active'
						]}
						aria-pressed={filter === f.id}
						onclick={() => (filter = f.id)}>{tLabel(f.label)}</button
					>
				{/each}
			</div>
		</div>
		<div class="mt-2">
			<QuoteRefreshStatus id="portfolio-quotes-updated" {updatedAt} {stale} />
		</div>

		{#if rows.length === 0}
			<p class="mt-3 text-subhead text-muted-foreground">{t('No holdings match this filter.')}</p>
		{:else}
			<div class="holdings-table mt-3 hidden overflow-x-auto md:block">
				<table class="w-full border-collapse text-subhead">
					<thead>
						<tr class="text-caption text-muted-foreground">
							{#each columns as column, i (column.label)}
								<th
									scope="col"
									class={[
										'py-2 font-normal',
										i === 0 ? 'pr-2 text-left lg:pr-3' : 'px-2 text-right lg:px-3'
									]}
									aria-sort={column.sort === sort ? column.order : undefined}
								>
									{#if column.sort}
										{@const key = column.sort}
										<button
											type="button"
											class={[
												'holdings-sort min-h-8 cursor-pointer',
												sort === key && 'font-semibold text-foreground'
											]}
											onclick={() => sortBy(key)}>{t(column.label)}</button
										>
									{:else}
										{t(column.label)}
									{/if}
								</th>
							{/each}
							<th scope="col" class="w-8"><span class="sr-only">{t('Actions')}</span></th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.id)}
							<tr data-symbol={row.symbol} class="holdings-row border-t border-border align-top">
								<th scope="row" class="py-3 pr-3 text-left font-normal">
									{@render name(row)}
									{@render extras(row)}
								</th>
								<td class="px-2 py-3 text-right whitespace-nowrap tabular-nums lg:px-3">
									{#if row.hasPrice}
										{row.lastPrice}
									{:else}
										<span class="text-muted-foreground">{t('No price')}</span>
									{/if}
								</td>
								<td class="px-2 py-3 text-right whitespace-nowrap tabular-nums lg:px-3">
									<div>{row.sharesRaw}</div>
									<div class="holdings-cost text-footnote whitespace-nowrap text-muted-foreground">
										{t('Cost %@', row.costBasis)}
									</div>
								</td>
								<td
									class="px-2 py-3 text-right font-semibold whitespace-nowrap tabular-nums lg:px-3"
									>{row.marketValue}</td
								>
								<td class="px-2 py-3 text-right whitespace-nowrap tabular-nums lg:px-3">
									<div class={tone(row.todayGL)}>{row.todayGL}</div>
									{#if row.chgPct !== '—'}
										<div class={['text-footnote', tone(row.chgPct)]}>
											{row.chgPct}
										</div>
									{/if}
								</td>
								<td class="px-2 py-3 text-right whitespace-nowrap tabular-nums lg:px-3">
									<div class={tone(row.totalGL)}>{row.totalGL}</div>
									{#if row.totalGLPct !== '—'}
										<div class={['text-footnote', tone(row.totalGLPct)]}>
											{row.totalGLPct}
										</div>
									{/if}
								</td>
								<td class="px-2 py-3 text-right whitespace-nowrap tabular-nums lg:px-3"
									>{row.weightPct}</td
								>
								<td class="py-2 text-right">{@render menu(row)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<ul class="holdings-list mt-3 md:hidden">
				{#each rows as row (row.id)}
					<li
						data-symbol={row.symbol}
						class="relative flex items-center gap-2 border-t border-border py-3"
					>
						<div class="min-w-0 flex-1 text-subhead">
							{@render name(row)}
							<span class="block text-footnote text-muted-foreground"
								>{t('%@ shares', row.sharesRaw)}</span
							>
							{@render extras(row)}
						</div>
						<div class="holdings-figures shrink-0 text-right text-subhead tabular-nums">
							{#if row.hasPrice}
								<span class="block font-semibold">{row.marketValue}</span>
								<span class={['block text-footnote', tone(row.todayGL)]}
									>{row.todayGL === '—' && row.chgPct === '—'
										? '—'
										: t('%@ (%@) today', row.todayGL, row.chgPct)}</span
								>
							{:else}
								<span class="block text-muted-foreground">{t('No price')}</span>
							{/if}
						</div>
						{@render menu(row)}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	/* Beside the sidebar there may be less room than eight columns of long amounts
	   (Portuguese) need, so the type and the gaps tighten and the cost may wrap. */
	.holdings-table {
		container-type: inline-size;
	}
	@container (max-width: 53.75rem) {
		.holdings-table table {
			font-size: var(--text-footnote);
		}
		.holdings-table :is(th, td) {
			padding-inline: 0.25rem;
		}
		.holdings-table .holdings-cost {
			white-space: normal;
		}
	}
	/* A containing block for the stretched name link. Not every WebKit has taken
	   `position: relative` on a table row, so the transform asks for one as well. */
	.holdings-row {
		position: relative;
		transform: translate(0, 0);
	}
	.holdings-row:hover {
		background: var(--accent);
	}
	th[aria-sort='ascending'] .holdings-sort::after {
		content: ' \2191';
		content: ' \2191' / '';
	}
	th[aria-sort='descending'] .holdings-sort::after {
		content: ' \2193';
		content: ' \2193' / '';
	}
</style>
