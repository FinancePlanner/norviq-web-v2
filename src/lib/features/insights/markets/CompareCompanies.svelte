<script lang="ts">
	// Two or three companies side by side, as the image the backend draws. What
	// is shown is the file that is shared.
	import { tick } from 'svelte';
	import Download from '@lucide/svelte/icons/download';
	import Share2 from '@lucide/svelte/icons/share-2';
	import X from '@lucide/svelte/icons/x';
	import { PrimaryButton, SecondaryButton, SkeletonBlock } from '#lib/components/norviq/index.js';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import PinesSearchField from '#lib/components/norviq/PinesSearchField.svelte';
	import SocialShareRow from '#lib/components/norviq/SocialShareRow.svelte';
	import { canShareFile, shareFile } from '#lib/components/norviq/share-image.js';
	import { siteURL } from '#lib/components/norviq/share-links.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import {
		COMPARISON_MAX,
		COMPARISON_MIN,
		comparisonSymbol,
		fetchComparison,
		type ComparisonImage
	} from './comparison.js';
	import { publicComparisonPath } from './comparison-path.js';

	let {
		symbols,
		onchange
	}: { symbols: string[]; onchange: (symbols: string[]) => void | Promise<void> } = $props();

	type Match = { symbol: string; name: string };
	let query = $state('');
	let searched = $state('');
	let matches = $state.raw<Match[]>([]);
	let searchState = $state<'idle' | 'busy' | 'done' | 'failed'>('idle');

	let searchAttempt = $state(0);
	$effect(() => {
		void searchAttempt;
		const q = searched;
		if (q === '') return;
		const abort = new AbortController();
		searchState = 'busy';
		search(q, abort.signal).then(
			(found) => {
				if (abort.signal.aborted) return;
				matches = found;
				searchState = 'done';
			},
			() => {
				if (!abort.signal.aborted) searchState = 'failed';
			}
		);
		return () => abort.abort();
	});

	async function search(q: string, signal: AbortSignal): Promise<Match[]> {
		const res = await fetch('/api/v1/assets/search?limit=8&q=' + encodeURIComponent(q), {
			headers: { accept: 'application/json' },
			signal
		});
		if (!res.ok) throw new Error(`search ${res.status}`);
		const rows = (await res.json()) as { symbol?: string; name?: string }[] | null;
		const found = new Map<string, Match>();
		for (const row of rows ?? []) {
			const symbol = comparisonSymbol(row.symbol ?? '');
			if (symbol && !found.has(symbol)) found.set(symbol, { symbol, name: row.name?.trim() ?? '' });
		}
		return [...found.values()];
	}
	const offered = $derived(matches.filter((m) => !symbols.includes(m.symbol)));

	// The button that was pressed goes away, so the focus moves to a company,
	// or to the search when none is left.
	let picker = $state<HTMLElement | null>(null);
	async function choose(next: string[], focus: string | undefined) {
		await onchange(next);
		await tick();
		picker?.querySelector<HTMLElement>(`[data-compare-symbol="${focus}"], input`)?.focus();
	}
	function add(symbol: string) {
		query = '';
		void choose([...symbols, symbol], symbol);
	}
	function remove(index: number) {
		const next = symbols.toSpliced(index, 1);
		void choose(next, next[index] ?? next.at(-1));
	}

	// The image, asked for again when the companies or the language change.
	let attempt = $state(0);
	let image = $state.raw<ComparisonImage | null>(null);
	let preview = $state('');
	const chosen = $derived(symbols.join(','));
	// Derived, so that new page data in the same language asks for nothing.
	const lang = $derived(locale());
	let imageTitle = $state<HTMLElement | null>(null);
	function retry() {
		// The button goes away while the image loads.
		imageTitle?.focus();
		attempt++;
	}
	$effect(() => {
		void attempt;
		const wanted = chosen.split(',');
		const wantedLang = lang;
		image = null;
		preview = '';
		sharing = 'idle';
		if (wanted.length < COMPARISON_MIN) return;
		const abort = new AbortController();
		let objectURL = '';
		void fetchComparison(wanted, wantedLang, abort.signal).then((result) => {
			if (abort.signal.aborted) return;
			if (result.state === 'ready') preview = objectURL = URL.createObjectURL(result.file);
			image = result;
		});
		return () => {
			abort.abort();
			if (objectURL) URL.revokeObjectURL(objectURL);
		};
	});

	const title = $derived(symbols.join(' vs '));
	// Making the image has made this page: anyone can open it.
	const publicPath = $derived(publicComparisonPath(symbols, lang));
	let sharing = $state<'idle' | 'busy' | 'downloaded'>('idle');
	async function share() {
		if (image?.state !== 'ready' || sharing === 'busy') return;
		sharing = 'busy';
		const result = await shareFile(image.file, `${title} · ${siteURL(publicPath)}`);
		sharing = result === 'downloaded' ? 'downloaded' : 'idle';
	}
</script>

{#snippet results()}
	{#if query.trim() === ''}
		<p class="px-4 py-3 text-sm text-muted-foreground">{t('Type to search symbols')}</p>
	{:else if searchState === 'failed'}
		<div class="px-4 py-3 text-sm text-muted-foreground">
			<p>{t('Search is unavailable. Try again in a minute.')}</p>
			<NativeButton
				class="btn-secondary mt-2 min-h-11 px-4 text-sm"
				onclick={(e: MouseEvent) => {
					// The results close on a click inside them.
					e.stopPropagation();
					picker?.querySelector('input')?.focus();
					searchAttempt++;
				}}>{t('Try again')}</NativeButton
			>
		</div>
	{:else if searchState !== 'done' || searched !== query.trim()}
		<p class="px-4 py-3 text-sm text-muted-foreground">{t('Searching…')}</p>
	{:else if offered.length === 0}
		<p class="px-4 py-3 text-sm text-muted-foreground">
			{t('No matches for "%@"', searched)}
		</p>
	{:else}
		<ul class="pines-search-list">
			{#each offered as match (match.symbol)}
				<li class="flex items-center justify-between gap-3 rounded-lg px-3 py-2">
					<div class="min-w-0">
						<p class="font-semibold">{match.symbol}</p>
						<p class="truncate text-sm text-muted-foreground">{match.name}</p>
					</div>
					<NativeButton
						class="btn-secondary min-h-11 shrink-0 px-4 text-sm"
						aria-label={t('Add %@', match.symbol)}
						onclick={() => add(match.symbol)}>{t('Add')}</NativeButton
					>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<div class="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
	<vigil.Panel class="p-5 md:p-6" titleID="compare-pick-title">
		<h2 id="compare-pick-title" class="text-lg font-semibold">{t('Companies')}</h2>
		<div bind:this={picker}>
			{#if symbols.length > 0}
				<ul class="mt-4 flex flex-wrap gap-2">
					{#each symbols as symbol, i (symbol)}
						<li>
							<NativeButton
								class="btn-secondary inline-flex min-h-11 items-center gap-2 px-4 font-semibold"
								aria-label={t('Remove %@', symbol)}
								data-compare-symbol={symbol}
								onclick={() => remove(i)}
							>
								{symbol}
								<X class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
							</NativeButton>
						</li>
					{/each}
				</ul>
			{/if}
			{#if symbols.length < COMPARISON_MAX}
				<div class="mt-4">
					<PinesSearchField
						resultsId="compare-search-results"
						bind:query
						onsearch={(q) => (searched = q.trim())}
						{results}
					/>
				</div>
			{/if}
		</div>
		<p class="mt-4 text-sm text-muted-foreground">
			{#if symbols.length < COMPARISON_MIN}{t('Choose two or three companies.')}
			{:else if symbols.length < COMPARISON_MAX}{t('You can add one more.')}
			{:else}{t('Remove a company to add another one.')}{/if}
			{t('Only US-listed companies that report in dollars are covered.')}
		</p>
	</vigil.Panel>

	<vigil.Panel class="p-5 md:p-6" titleID="compare-image-title">
		<h2
			id="compare-image-title"
			class="text-lg font-semibold outline-none"
			tabindex="-1"
			bind:this={imageTitle}
		>
			{title || t('Image')}
		</h2>
		<div class="mt-4">
			<div aria-busy={symbols.length >= COMPARISON_MIN && !image}>
				{#if symbols.length < COMPARISON_MIN}
					<p class="text-sm text-muted-foreground">
						{t('The comparison appears here once you have chosen two companies.')}
					</p>
				{:else if image?.state === 'ready'}
					<img
						src={preview}
						alt={t('Comparison of %@', symbols.join(', '))}
						width="1080"
						height="1350"
						class="h-auto w-full rounded-lg"
					/>
				{:else if !image}
					<SkeletonBlock heightClass="aspect-[4/5] w-full rounded-lg" />
				{/if}
			</div>
			<!-- Always there, so a screen reader hears the text arrive. -->
			<p class="text-sm text-muted-foreground" role="status">
				{#if symbols.length >= COMPARISON_MIN && !image}
					<span class="mt-3 block">{t('Collecting the figures…')}</span>
				{:else if image?.state === 'refused'}
					{image.symbol
						? t(
								'We don’t have complete figures for %@. Remove it and choose another company.',
								image.symbol
							)
						: t('We don’t have complete figures for these companies.')}
				{:else if image?.state === 'failed'}
					{t("Couldn't get the image. Try again in a minute.")}
				{:else if sharing === 'downloaded'}
					<span class="mt-3 block">{t('Image downloaded.')}</span>
				{:else if image?.state === 'ready'}
					<span class="sr-only">{t('The image is ready.')}</span>
				{/if}
			</p>
			{#if image?.state === 'ready'}
				<PrimaryButton class="mt-4" fullWidth onclick={share} aria-disabled={sharing === 'busy'}>
					{#if canShareFile(image.file)}
						<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
						{t('Share image')}
					{:else}
						<Download class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
						{t('Download image')}
					{/if}
				</PrimaryButton>
				<!-- On a phone the share sheet has every app, and takes the image along. -->
				<div class={['mt-5', canShareFile(image.file) && 'pointer-coarse:hidden']}>
					<SocialShareRow
						file={image.file}
						text={symbols.map((s) => `$${s}`).join(' vs ')}
						path={publicPath}
					/>
				</div>
			{:else if image?.state === 'failed'}
				<SecondaryButton class="mt-4" onclick={retry}>{t('Try again')}</SecondaryButton>
			{/if}
		</div>
	</vigil.Panel>
</div>
