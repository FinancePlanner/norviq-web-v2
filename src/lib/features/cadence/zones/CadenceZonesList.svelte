<script lang="ts">
	// The Cadence zones list for one scope: a section per zone, deepest first,
	// then the symbols Cadence hasn't read yet. Mirrors iOS's CadenceZonesList.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CadenceZoneBadge from '#lib/features/stock/cadence/CadenceZoneBadge.svelte';
	import { cadenceCopy, cadencePrice } from '#lib/features/stock/cadence/model.js';
	import type { AppLocale } from '#lib/money.js';
	import { MAX_SHARE_STOCKS } from '../share/model.js';
	import type { CadenceZonesVM } from './load.server.js';
	import type { CadenceScope, CadenceZoneRow } from './model.js';

	let {
		vm,
		scope,
		locale,
		picking = false,
		picked = $bindable([])
	}: {
		vm: CadenceZonesVM;
		scope: CadenceScope;
		locale: AppLocale;
		/** Rows pick stocks to share instead of opening them. */
		picking?: boolean;
		/** In the order of picking, which is the order of the posts. */
		picked?: string[];
	} = $props();

	const full = $derived(picked.length >= MAX_SHARE_STOCKS);
	const toggle = (symbol: string) => {
		picked = picked.includes(symbol) ? picked.filter((s) => s !== symbol) : [...picked, symbol];
	};

	// The list carries no currency: prices are plain numbers, as on iOS.
	const price = (v: number) => cadencePrice(v, null, locale);
	const plural = (n: number) => (n === 1 ? t('1 stock') : t('%@ stocks', n));
</script>

{#snippet details(row: CadenceZoneRow)}
	<div class="min-w-0">
		<p class="font-semibold">{row.symbol}</p>
		<p class="text-xs text-muted-foreground">
			{row.note ? `${tLabel(row.basisLabel)} · ${tLabel(row.note)}` : tLabel(row.basisLabel)}
		</p>
	</div>
{/snippet}

{#if vm.state === 'off'}
	<section class="glass-card p-4 md:p-5" data-testid="cadence-zones-off">
		<p class="font-semibold">{t("Cadence isn't available on your account yet")}</p>
		<p class="mt-2 text-sm text-muted-foreground">{t("It appears here once it's turned on.")}</p>
	</section>
{:else if vm.state === 'error' || !vm.model}
	<section class="glass-card p-4 md:p-5" role="alert" data-testid="cadence-zones-error">
		<p class="font-semibold">{tLabel(cadenceCopy.errorTitle)}</p>
		<p class="mt-2 text-sm text-muted-foreground">{t('Try again in a moment.')}</p>
		<a
			class="mt-4 inline-block text-sm font-medium underline"
			href={`/cadence?scope=${scope}`}
			data-sveltekit-reload
		>
			{t('Try again')}
		</a>
	</section>
{:else if vm.model.isEmpty}
	<section class="glass-card p-4 md:p-5" data-testid="cadence-zones-empty">
		{#if scope === 'watchlist'}
			<p class="font-semibold">{t('Your watchlist is empty')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t('Watch a stock and Cadence places it at the next update, every 6 hours.')}
			</p>
			<a class="mt-4 inline-block text-sm font-medium underline" href="/portfolio/watchlist">
				{t('Open your watchlist')}
			</a>
		{:else}
			<p class="font-semibold">{t('No holdings yet')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t('Add a position and Cadence places it at the next update, every 6 hours.')}
			</p>
			<a class="mt-4 inline-block text-sm font-medium underline" href="/portfolio">
				{t('Open your holdings')}
			</a>
		{/if}
	</section>
{:else}
	<div class="flex flex-col gap-4" data-testid="cadence-zones">
		{#each vm.model.sections as section (section.kind)}
			<section
				class={['glass-card p-4 md:p-5', section.isGolden && 'cadence-golden']}
				aria-label={`${tLabel(section.title)}, ${plural(section.rows.length)}`}
				data-zone={section.kind}
			>
				<header class="flex items-center justify-between gap-3">
					<CadenceZoneBadge kind={section.kind} />
					<span class="text-sm text-muted-foreground" aria-hidden="true">
						{plural(section.rows.length)}
					</span>
				</header>
				<ul class="mt-3 divide-y divide-border">
					{#each section.rows as row (row.symbol)}
						<li>
							{#if picking}
								{@const isPicked = picked.includes(row.symbol)}
								{@const blocked = section.kind === 'insufficient' || (full && !isPicked)}
								<label
									class={[
										'flex items-center gap-3 py-3',
										blocked ? 'opacity-60' : 'cursor-pointer hover:bg-muted/30'
									]}
								>
									<input
										type="checkbox"
										class="h-5 w-5 shrink-0 accent-[var(--color-tint)]"
										checked={isPicked}
										disabled={blocked}
										onchange={() => toggle(row.symbol)}
									/>
									{@render details(row)}
									<span class="ml-auto shrink-0 text-sm tabular-nums">{price(row.close)}</span>
								</label>
							{:else}
								<a
									href={row.href}
									class="flex items-center justify-between gap-3 py-3 hover:bg-muted/30"
								>
									{@render details(row)}
									<div class="flex shrink-0 items-center gap-2">
										<span class="text-sm tabular-nums">{price(row.close)}</span>
										<ChevronRight
											class="h-4 w-4 text-muted-foreground"
											aria-hidden="true"
											data-lucide="icon"
										/>
									</div>
								</a>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}

		{#if vm.model.pending.length > 0}
			<section class="glass-card p-4 md:p-5" data-testid="cadence-zones-pending">
				<p class="font-semibold">{t('Waiting for a reading')}</p>
				<p class="mt-1 text-sm text-muted-foreground">
					{t('Cadence reads these every 6 hours, once there is enough price history.')}
				</p>
				<ul class="mt-3 flex flex-wrap gap-2">
					{#each vm.model.pending as symbol (symbol)}
						<li>
							{#if picking}
								<span
									class="rounded-full border border-border px-3 py-1 text-sm font-medium opacity-60"
									>{symbol}</span
								>
							{:else}
								<a
									class="rounded-full border border-border px-3 py-1 text-sm font-medium hover:bg-muted/30"
									href={`/portfolio/${encodeURIComponent(symbol)}/cadence`}>{symbol}</a
								>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}

<style>
	.cadence-golden {
		border-color: var(--color-tint);
	}
</style>
