<script lang="ts">
	// Which stock this is and where its price stands. It polls the quote, once for
	// the page: the position card shows the same answer.
	import { untrack } from 'svelte';
	import { createQuery } from '@tanstack/svelte-query';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { money } from '#lib/money.js';
	import type { DetailViewModel, QuoteVM } from './detail.js';
	import { priceCurrency } from './figures.js';
	import Change from './overview/Change.svelte';
	import { yearRange, type PriceSeries } from './price-series.js';
	import { quoteKey } from './quote.js';

	let {
		vm,
		quote,
		onquote,
		series,
		pending,
		today
	}: {
		vm: DetailViewModel;
		/** The figures on screen: the last good quote, else those of the page load. */
		quote: QuoteVM;
		onquote: (quote: QuoteVM, key: string) => void;
		/** Null when there are none, undefined before they are here and on the tabs without them. */
		series: PriceSeries | null | undefined;
		/** The closes are on the way: their range keeps its place. */
		pending: boolean;
		today: string;
	} = $props();

	const poll = createQuery(() => {
		const url = positionActionURL(`/portfolio/${vm.symbol}/quote`, '', vm.portfolio);
		const key = quoteKey(vm);
		return {
			queryKey: ['stock-quote', key],
			queryFn: async (): Promise<{ key: string; quote: QuoteVM } | null> => {
				const res = await fetch(url, {
					headers: { accept: 'application/json' }
				});
				return res.ok ? { key, quote: (await res.json()) as QuoteVM } : null;
			},
			// Each answer counts, the same one again too: the page load it asked for
			// may have failed.
			structuralSharing: false,
			refetchInterval: 20_000,
			refetchOnWindowFocus: true,
			staleTime: 0,
			// Back on a stock, the page load is newer than its last quote.
			gcTime: 0,
			retry: false
		};
	});
	// Once per answer: this runs again with the page load that an answer asks for,
	// which would ask for the next one.
	let given: typeof poll.data;
	$effect(() => {
		const answer = poll.data;
		if (!answer || answer === given) return;
		given = answer;
		untrack(() => onquote(answer.quote, answer.key));
	});

	/** The address of a logo that did not load: its stock shows its initial. */
	let broken = $state('');

	// From the closes, which are in the series' currency; without enough of them,
	// the two numbers the ratios carry for Pro.
	const range = $derived.by(() => {
		if (series === undefined) return null;
		const closes = series && yearRange(series, today);
		if (closes) {
			const label = t('52-week range, from daily closes');
			return { ...closes, currency: series!.currency, label };
		}
		const provided = vm.isPro || vm.billingUnknown ? vm.basicFinancials.yearRange : null;
		return provided && { ...provided, label: t('52-week range') };
	});
	/** Where the price is in the range, in percent; null when the two cannot be compared. */
	const now = $derived.by(() => {
		if (!range || quote.price === null || range.high <= range.low) return null;
		const currency = priceCurrency(vm.symbol);
		if (currency === null || currency !== range.currency) return null;
		const at = (quote.price - range.low) / (range.high - range.low);
		return Math.min(100, Math.max(0, at * 100));
	});
	const price = (value: number) => money(value, range?.currency, locale());

	const meta = $derived([
		...(vm.companyName === vm.symbol ? [] : [vm.symbol]),
		...[vm.exchange, tLabel(vm.industry)].filter(Boolean)
	]);
</script>

<header class="glass-card stock-header">
	<div class="row">
		<div class="who">
			<div class="logo" data-testid="logo" aria-hidden="true">
				{#if vm.logo && vm.logo !== broken}
					<img
						src={vm.logo}
						alt=""
						width="48"
						height="48"
						referrerpolicy="no-referrer"
						onerror={() => (broken = vm.logo)}
					/>
				{:else}{vm.symbolInitial}{/if}
			</div>
			<div class="min-w-0">
				<h1>{vm.companyName}</h1>
				<p class="meta">
					{#each meta as part, i (i)}<span class:ticker={part === vm.symbol}>{part}</span>{/each}
				</p>
			</div>
		</div>
		<div class="price">
			<p class="value">{quote.currentPrice}</p>
			<p class="text-subhead" data-testid="day-change">
				<Change change={quote.dayChange} basis={t('vs previous close')} />
			</p>
		</div>
		{#if range}
			<div class="range" data-testid="year-range">
				<p class="text-muted-foreground">{range.label}</p>
				<div
					class="track"
					role="img"
					aria-label={t('%@: %@ to %@', range.label, price(range.low), price(range.high))}
				>
					{#if now !== null}<span style:left="{now}%" data-testid="year-range-now"></span>{/if}
				</div>
				<p class="ends"><span>{price(range.low)}</span><span>{price(range.high)}</span></p>
			</div>
		{:else if pending}
			<div class="range wait"></div>
		{/if}
	</div>
</header>

<style>
	/* Laid out by the width of the card: a window with the sidebar has less room than
	   a smaller one without it. */
	.stock-header {
		container-type: inline-size;
		padding: var(--card-pad);
	}
	.row {
		display: grid;
		gap: var(--space-4);
	}
	.who {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-width: 0;
	}
	.logo {
		display: grid;
		flex: none;
		place-items: center;
		width: 3rem;
		height: 3rem;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		font-size: var(--text-title3);
		font-weight: 600;
		color: var(--muted-foreground);
	}
	/* Logos are drawn for a white page, and some are transparent. */
	.logo img {
		width: 100%;
		height: 100%;
		object-fit: contain;
		background: white;
	}
	h1 {
		margin: 0;
		font-size: var(--text-title2);
		line-height: var(--text-title2--line-height);
		font-weight: 700;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		column-gap: var(--space-3);
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
		color: var(--muted-foreground);
	}
	.ticker {
		font-weight: 600;
	}
	.value {
		font-size: var(--text-title1);
		line-height: var(--text-title1--line-height);
		font-weight: 600;
		letter-spacing: -0.02em;
		font-variant-numeric: tabular-nums;
	}
	.range {
		font-size: var(--text-footnote);
		line-height: var(--text-footnote--line-height);
	}
	.wait {
		height: 3.375rem;
	}
	.track {
		position: relative;
		height: 2px;
		margin: var(--space-2) 5px;
		border-radius: 2px;
		background: var(--input);
	}
	.track span {
		position: absolute;
		top: -4px;
		width: 10px;
		height: 10px;
		margin-left: -5px;
		border-radius: 50%;
		background: var(--foreground);
	}
	.ends {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4);
		font-variant-numeric: tabular-nums;
	}
	/* The name beside the price, and the range under them. The name keeps room for a
	   long word, and what the change is measured from wraps first. */
	@container (min-width: 36rem) {
		.row {
			grid-template-columns: minmax(15rem, 1fr) auto;
			align-items: center;
			column-gap: var(--space-8);
		}
		.price {
			text-align: right;
		}
		.range {
			grid-column: 1 / -1;
		}
	}
	/* Read after the name, drawn between it and the price. */
	@container (min-width: 56rem) {
		.row {
			grid-template-columns: minmax(15rem, 1fr) 16.25rem auto;
		}
		.range {
			grid-column: 2;
			grid-row: 1;
		}
		.price {
			grid-column: 3;
		}
	}
</style>
