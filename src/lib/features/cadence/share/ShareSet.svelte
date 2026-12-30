<script lang="ts">
	// The posts of a share set: an optional overview image, then an image and an
	// editable text per stock. Images load one after the other, because the
	// backend draws only two at once for everybody.
	import { onDestroy, onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Share2 from '@lucide/svelte/icons/share-2';
	import { SecondaryButton, SwitchField, TextareaField } from '#lib/components/norviq/index.js';
	import { downloadFile, fetchImage, shareFile } from '#lib/components/norviq/share-image.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { ShareSetVM } from './load.server.js';
	import {
		firstText,
		imageFileName,
		offeredKinds,
		overviewImageURL,
		stockImageURL,
		withPrivateLine,
		type PrivateKind,
		type ShareShape
	} from './model.js';

	let { vm, lang }: { vm: ShareSetVM; lang: string } = $props();

	const OVERVIEW = '';
	const shapes = [
		{ key: 'wide', label: t('Wide') },
		{ key: 'portrait', label: t('Portrait') }
	] as const;
	const privateLabels: Record<PrivateKind, string> = {
		amount: t('Amount invested'),
		share: t('Portfolio share'),
		averagePrice: t('Average price')
	};

	const items = $derived(vm.set.items);
	const offered = $derived(offeredKinds(items));
	const several = $derived(items.length > 1);

	let shape = $state<ShareShape>('wide');
	let overview = $state(true);
	const shown = $state<Record<PrivateKind, boolean>>({
		amount: false,
		share: false,
		averagePrice: false
	});
	// The page remounts this component for another set: the first texts are enough.
	// svelte-ignore state_referenced_locally
	const texts = $state(vm.set.items.map((item, i) => firstText(item, i + 1, vm.set.items.length)));
	let status = $state('');

	interface Loaded {
		file: File;
		url: string;
	}
	/** Per shape and stock ('' is the overview); null when it failed. */
	const images = new SvelteMap<string, Loaded | null>();
	const keyOf = (id: string, s: ShareShape = shape) => `${s}/${id}`;
	const wanted = $derived([
		...(several && overview ? [OVERVIEW] : []),
		...items.map((i) => i.symbol)
	]);
	const ready = $derived(wanted.every((id) => images.get(keyOf(id))));

	const alive = new AbortController();
	let loading = false;

	/** Loads what the page shows and does not have yet, one image at a time. */
	async function loadImages() {
		if (loading) return;
		loading = true;
		for (;;) {
			const id = wanted.find((w) => !images.has(keyOf(w)));
			if (id === undefined || alive.signal.aborted) break;
			const s = shape;
			const symbols = items.map((i) => i.symbol);
			const url = id === OVERVIEW ? overviewImageURL(symbols, s, lang) : stockImageURL(id, s, lang);
			const file = await fetchImage(url, imageFileName(id || 'overview'), alive.signal);
			if (alive.signal.aborted) break;
			images.set(keyOf(id, s), file && { file, url: URL.createObjectURL(file) });
		}
		loading = false;
	}

	onMount(loadImages);
	onDestroy(() => {
		alive.abort();
		for (const image of images.values()) if (image) URL.revokeObjectURL(image.url);
	});

	function retry(id: string) {
		images.delete(keyOf(id));
		void loadImages();
	}

	function pickShape(next: ShareShape) {
		shape = next;
		void loadImages();
	}

	function setPrivate(kind: PrivateKind, on: boolean) {
		shown[kind] = on;
		items.forEach((item, i) => (texts[i] = withPrivateLine(texts[i], item, kind, on)));
	}

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			status = t('Text copied');
		} catch {
			status = t("Couldn't copy. Select the text and copy it.");
		}
	}

	async function share(id: string, text?: string) {
		const image = images.get(keyOf(id));
		if (!image) return;
		status = '';
		if ((await shareFile(image.file, text)) === 'downloaded') status = t('Image downloaded');
	}

	async function downloadAll() {
		for (const id of wanted) {
			const image = images.get(keyOf(id));
			if (!image) continue;
			downloadFile(image.file);
			// Browsers drop downloads that start in the same moment.
			await new Promise((done) => {
				setTimeout(done, 300);
			});
		}
		status = t('Images downloaded');
	}
</script>

{#snippet picture(id: string, name: string)}
	{@const image = images.get(keyOf(id))}
	<div
		class={[
			'overflow-hidden rounded-lg border border-border bg-muted/30',
			shape === 'wide' ? 'aspect-[16/9]' : 'aspect-[4/5] max-w-sm'
		]}
	>
		{#if image}
			<img class="h-full w-full" src={image.url} alt={t('Cadence image of %@', name)} />
		{:else}
			<div
				class="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm text-muted-foreground"
				aria-busy={image === undefined}
			>
				{#if image === null}
					<p role="alert">{t("Couldn't get the image. Try again in a minute.")}</p>
					<SecondaryButton onclick={() => retry(id)} aria-label={`${t('Try again')}: ${name}`}>
						{t('Try again')}
					</SecondaryButton>
				{:else}
					<p>{t('Drawing the image…')}</p>
				{/if}
			</div>
		{/if}
	</div>
{/snippet}

{#snippet shareButton(id: string, name: string, text?: string)}
	<SecondaryButton
		onclick={() => share(id, text)}
		disabled={!images.get(keyOf(id))}
		aria-label={`${t('Share image')}: ${name}`}
	>
		<Share2 class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
		{t('Share image')}
	</SecondaryButton>
{/snippet}

{#if vm.state === 'off'}
	<section class="glass-card p-4 md:p-5">
		<p class="font-semibold">{t("Cadence isn't available on your account yet")}</p>
		<p class="mt-2 text-sm text-muted-foreground">{t("It appears here once it's turned on.")}</p>
	</section>
{:else if vm.state === 'error'}
	<section class="glass-card p-4 md:p-5" role="alert">
		<p class="font-semibold">{t("Couldn't load Cadence")}</p>
		<p class="mt-2 text-sm text-muted-foreground">{t('Try again in a moment.')}</p>
	</section>
{:else}
	{#if vm.set.skipped.length > 0}
		<p class="mb-4 text-sm text-muted-foreground" data-testid="share-skipped">
			{t('Left out, no Cadence reading yet: %@', vm.set.skipped.map((s) => s.symbol).join(', '))}
		</p>
	{/if}
	{#if items.length === 0}
		<section class="glass-card p-4 md:p-5" data-testid="share-empty">
			<p class="font-semibold">{t('Nothing to share yet')}</p>
			<p class="mt-2 text-sm text-muted-foreground">
				{t('Choose stocks that have a Cadence reading.')}
			</p>
		</section>
	{:else}
		<section
			class="glass-card mb-4 flex flex-col gap-4 p-4 md:p-5"
			aria-label={t('Options')}
			data-testid="share-options"
		>
			<div class="flex flex-wrap items-center justify-between gap-4">
				<div class="segmented-control w-fit" role="group" aria-label={t('Image shape')}>
					{#each shapes as s (s.key)}
						<button
							type="button"
							class={['segmented-link', shape === s.key && 'segmented-link-active']}
							aria-pressed={shape === s.key}
							onclick={() => pickShape(s.key)}
						>
							{tLabel(s.label)}
						</button>
					{/each}
				</div>
				{#if several}
					<SwitchField
						id="share-overview"
						label={t('Overview image')}
						bind:checked={
							() => overview,
							(on) => {
								overview = on;
								void loadImages();
							}
						}
					/>
				{/if}
			</div>
			{#if offered.length > 0}
				<fieldset>
					<legend class="text-sm font-semibold">{t('Add to the text')}</legend>
					<p class="mt-1 text-xs text-muted-foreground">
						{t('Your own figures, for stocks you hold. They are never on an image.')}
					</p>
					<div class="mt-3 flex flex-wrap gap-x-6 gap-y-3">
						{#each offered as kind (kind)}
							<SwitchField
								id={`share-${kind}`}
								label={privateLabels[kind]}
								bind:checked={() => shown[kind], (on) => setPrivate(kind, on)}
							/>
						{/each}
					</div>
				</fieldset>
			{/if}
			<div class="flex flex-wrap items-center gap-3">
				{#if several}
					<SecondaryButton class="hidden md:inline-flex" onclick={downloadAll} disabled={!ready}>
						<Download class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
						{t('Download all images')}
					</SecondaryButton>
				{/if}
				<!-- Always there, so a screen reader hears the text arrive. -->
				<p class="text-sm text-muted-foreground" role="status">{status}</p>
			</div>
		</section>

		<ol class="flex flex-col gap-4">
			{#if several && overview}
				<li class="glass-card p-4 md:p-5" data-testid="share-overview">
					<h2 class="mb-3 font-semibold">{t('Overview')}</h2>
					<div class="grid gap-4 md:grid-cols-2">
						{@render picture(OVERVIEW, t('Overview'))}
						<div>{@render shareButton(OVERVIEW, t('Overview'))}</div>
					</div>
				</li>
			{/if}
			{#each items as item, i (item.symbol)}
				<li class="glass-card p-4 md:p-5" data-share={item.symbol}>
					<h2 class="mb-3 font-semibold">
						{several ? `${i + 1}. ` : ''}{item.symbol}
						{#if item.name}<span class="font-normal text-muted-foreground">{item.name}</span>{/if}
					</h2>
					<div class="grid gap-4 md:grid-cols-2">
						{@render picture(item.symbol, item.symbol)}
						<div class="flex min-w-0 flex-col gap-3">
							<TextareaField
								id={`share-text-${i}`}
								label={t('Text')}
								rows={9}
								bind:value={texts[i]}
								aria-label={`${t('Text')}: ${item.symbol}`}
							/>
							<div class="flex flex-wrap gap-2">
								<SecondaryButton
									onclick={() => copy(texts[i])}
									aria-label={`${t('Copy text')}: ${item.symbol}`}
								>
									<Copy class="h-4 w-4" aria-hidden="true" data-lucide="icon" />
									{t('Copy text')}
								</SecondaryButton>
								{@render shareButton(item.symbol, item.symbol, texts[i])}
							</div>
						</div>
					</div>
				</li>
			{/each}
		</ol>
	{/if}
{/if}

<style>
	button.segmented-link {
		border: 0;
		background: none;
		cursor: pointer;
	}
	button.segmented-link.segmented-link-active {
		background: var(--color-card-bg);
	}
</style>
