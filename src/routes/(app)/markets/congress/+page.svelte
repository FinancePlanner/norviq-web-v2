<script lang="ts">
	// markets.CongressFeedPage. Neither empty branch claims Congress traded
	// nothing: a failed fetch and an empty 200 both just say what the page has.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>{t('Congressional trades')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet actions()}
	{#if vm.pilotsEnabled}
		<a
			href="/pilots"
			class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
			>{t('Follow a politician')}</a
		>
	{/if}
	<a
		href="/markets/earnings"
		class="rounded-md border border-border px-3 py-2 text-sm font-medium hover:bg-muted"
		>{t('Earnings calendar')}</a
	>
{/snippet}

<vigil.CanvasPage
	pageClass="markets-congress-page"
	title={t('Congressional trades')}
	subtitle={t('Disclosures from both chambers, newest transaction first')}
	{actions}
>
	{#if vm.loadError}
		<p class="mt-4 text-sm text-muted-foreground">
			{t('No disclosures to show right now — the feed is unavailable. Try again shortly.')}
		</p>
	{:else if vm.trades.length === 0}
		<p class="mt-4 text-sm text-muted-foreground">{t('No disclosures to show right now.')}</p>
	{:else}
		<vigil.Panel class="p-5 md:p-6">
			<vigil.DataTable>
				<thead>
					<tr>
						<th>{t('Filer')}</th>
						<th>{t('Chamber')}</th>
						<th>{t('Symbol')}</th>
						<th>{t('Type')}</th>
						<th>{t('Amount')}</th>
						<th>{t('Traded')}</th>
						<th>{t('Disclosed')}</th>
					</tr>
				</thead>
				<tbody>
					{#each vm.trades as trade, i (i)}
						<tr>
							<td>{trade.politician}</td>
							<td class="text-muted-foreground">{tLabel(trade.chamber)}</td>
							<td class="vigil-mono font-semibold">
								{#if trade.symbolHref}
									<a class="hover:text-[var(--color-tint)]" href={trade.symbolHref}
										>{trade.symbol}</a
									>
								{:else}
									{trade.symbol}
								{/if}
							</td>
							<td>{tLabel(trade.type)}</td>
							<td class="vigil-mono tabular-nums">{trade.amountRange}</td>
							<td class="whitespace-nowrap tabular-nums">{tLabel(trade.transactionDate)}</td>
							<td class="whitespace-nowrap text-muted-foreground tabular-nums"
								>{tLabel(trade.disclosureDate)}</td
							>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		</vigil.Panel>
	{/if}
</vigil.CanvasPage>
