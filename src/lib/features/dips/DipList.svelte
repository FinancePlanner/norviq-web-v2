<script lang="ts">
	// The Dip Finder under its page header: which list, compared with what, and
	// the stocks. The answer holds every distance, so another comparison only
	// sorts again.
	import SkeletonBlock from '#lib/components/norviq/SkeletonBlock.svelte';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import DipTable from './DipTable.svelte';
	import type { DipsVM } from './load.server.js';
	import { dipModel, dipsHref, parseRef, stockHref } from './model.js';
	import type { DipAside, DipRef, DipScope } from './types.js';

	let {
		dips,
		scope,
		ref,
		onref
	}: {
		dips: Promise<DipsVM>;
		scope: DipScope;
		ref: DipRef;
		/** Another comparison was chosen. */
		onref: (ref: DipRef) => void;
	} = $props();

	const id = $props.id();

	// Held here instead of an await block: the summary is one element that stays,
	// so a screen reader hears the new sentence when another list arrives.
	let vm = $state.raw<DipsVM | null>(null);
	let asked: DipScope | undefined;
	$effect(() => {
		let current = true;
		// The same list read again, after an expense was recorded from here: it stays up.
		if (scope !== asked) vm = null;
		asked = scope;
		void dips.then((arrived) => {
			if (current) vm = arrived;
		});
		return () => {
			current = false;
		};
	});
	const model = $derived(vm?.list ? dipModel(vm.list, ref, locale(), t) : null);
	const summary = $derived.by(() => {
		if (!model) return '';
		if (model.summary) return model.summary;
		const some = model.tooFew.length + model.old.length > 0;
		return some ? t('None of these can be compared yet') : '';
	});
	const scopes = $derived<{ key: DipScope; label: string }[]>([
		{ key: 'holdings', label: t('Holdings') },
		{ key: 'watchlist', label: t('Watchlist') }
	]);
</script>

{#snippet apart(key: string, title: string, text: string, stocks: DipAside[])}
	<section class="glass-card" aria-labelledby={`${id}-${key}`}>
		<h2 id={`${id}-${key}`} class="text-body font-semibold">{title}</h2>
		<p class="mt-1 text-subhead text-muted-foreground">{text}</p>
		<ul class="mt-3 divide-y divide-border border-t border-border">
			{#each stocks as stock (stock.symbol)}
				<li class="flex items-baseline justify-between gap-3 pt-3 pb-3 last:pb-0">
					<div class="min-w-0">
						<a class="font-semibold hover:text-[var(--color-tint)]" href={stock.href}>
							{stock.symbol}
						</a>
						<p class="text-footnote text-[var(--color-warning)]">{stock.note}</p>
					</div>
					<div class="shrink-0 text-right">
						<p class="text-subhead tabular-nums">{stock.price}</p>
						<p class="text-footnote text-muted-foreground">{t('Not ranked')}</p>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
	<nav aria-label={t('List')}>
		<div class="segmented-control">
			{#each scopes as s (s.key)}
				<a
					href={dipsHref(s.key, ref)}
					class={['segmented-link', scope === s.key && 'segmented-link-active']}
					aria-current={scope === s.key ? 'page' : undefined}
					data-sveltekit-reset="false"
				>
					{s.label}
				</a>
			{/each}
		</div>
	</nav>
	<div class="flex w-full items-center gap-2 sm:w-auto">
		<label class="field-label shrink-0" for={`${id}-ref`}>{t('Compare with')}</label>
		<!-- SelectField and NativeSelect take a flat list; these options come in groups. -->
		<select
			id={`${id}-ref`}
			class="min-w-0 flex-1 form-select"
			value={ref}
			onchange={(e) => onref(parseRef(e.currentTarget.value))}
		>
			<optgroup label={t('Average price')}>
				<option value="sma200">{t('200-day average')}</option>
				<option value="sma100">{t('100-day average')}</option>
				<option value="sma50">{t('50-day average')}</option>
				<option value="sma10">{t('10-day average')}</option>
			</optgroup>
			<optgroup label={t('Highest price')}>
				<option value="high52w">{t('52-week high')}</option>
			</optgroup>
			<optgroup label={t('Change over')}>
				<option value="d1">{t('1 day')}</option>
				<option value="w1">{t('1 week')}</option>
				<option value="m1">{t('1 month')}</option>
				<option value="m3">{t('3 months')}</option>
				<option value="m6">{t('6 months')}</option>
				<option value="y1">{t('1 year')}</option>
			</optgroup>
		</select>
	</div>
</div>

<!-- Keeps its line while a list loads, and takes no room when there is nothing to say. -->
<div
	class={[
		'flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1',
		vm && !summary && 'sr-only'
	]}
>
	<p class="min-h-[1lh] text-body font-semibold sm:text-title3" role="status">{summary}</p>
	{#if summary && model?.asOf}
		<p class="text-footnote text-muted-foreground">{t('Close of %@', model.asOf)}</p>
	{/if}
</div>

{#if !vm}
	<div
		class="flex flex-col gap-[var(--card-gap)]"
		aria-busy="true"
		aria-label={t('Loading Dip Finder')}
	>
		{#each [0, 1] as i (i)}
			<SkeletonBlock heightClass="h-64 rounded-lg" />
		{/each}
	</div>
{:else if !model}
	<section class="glass-card" role="alert">
		<p class="font-semibold">{t("Couldn't load Dip Finder")}</p>
		<p class="mt-2 text-sm text-muted-foreground">{t('Try again in a moment.')}</p>
		<a
			class="mt-4 inline-block text-sm font-medium underline"
			href={dipsHref(scope, ref)}
			data-sveltekit-reload
		>
			{t('Try again')}
		</a>
	</section>
{:else if model.isEmpty}
	<section class="glass-card">
		{#if scope === 'watchlist'}
			<p class="font-semibold">{t('Your watchlist is empty')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t('Watch a stock and it appears here. Its prices can take up to a day.')}
			</p>
			<a class="mt-4 inline-block text-sm font-medium underline" href="/portfolio/watchlist">
				{t('Open your watchlist')}
			</a>
		{:else}
			<p class="font-semibold">{t('No holdings yet')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t('Add a position and it appears here. Its prices can take up to a day.')}
			</p>
			<a class="mt-4 inline-block text-sm font-medium underline" href="/portfolio">
				{t('Open your holdings')}
			</a>
		{/if}
	</section>
{:else}
	<div class="flex flex-col gap-[var(--card-gap)]">
		{#if model.below.length > 0}<DipTable
				title={model.belowTitle}
				distanceTitle={model.distanceTitle}
				rows={model.below}
			/>{/if}
		{#if model.above.length > 0}<DipTable
				title={model.aboveTitle}
				distanceTitle={model.distanceTitle}
				rows={model.above}
			/>{/if}
		{#if model.tooFew.length > 0}
			{@render apart(
				'few',
				t('Not enough prices for this comparison'),
				t('This comparison needs more daily prices than we have. Another one can still work.'),
				model.tooFew
			)}
		{/if}
		{#if model.old.length > 0}
			{@render apart(
				'old',
				t('Old price'),
				t('A stock without a recent close stays out of the ranking and shows its own date.'),
				model.old.map((stock) => ({ ...stock, note: t('Close of %@', stock.note) }))
			)}
		{/if}
		{#if model.waiting.length > 0}
			<section class="glass-card" aria-labelledby={`${id}-waiting`}>
				<h2 id={`${id}-waiting`} class="text-body font-semibold">{t('Waiting for prices')}</h2>
				<p class="mt-1 text-subhead text-muted-foreground">
					{t("We don't have checked prices for these yet. Prices update once a day.")}
				</p>
				<ul class="mt-3 flex flex-wrap gap-2">
					{#each model.waiting as symbol (symbol)}
						<li>
							<a
								class="inline-block rounded-full border border-border px-3 py-1 text-footnote font-semibold hover:bg-muted/30"
								href={stockHref(symbol)}>{symbol}</a
							>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
{/if}
