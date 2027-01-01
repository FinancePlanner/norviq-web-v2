<script lang="ts">
	// The user's own targets and valuation against the price of today.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { NativeButton } from '#lib/components/norviq/index.js';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { signedPercent } from '#lib/money.js';
	import type { DetailViewModel, QuoteVM } from '../detail.js';
	import FigureRows from './FigureRows.svelte';
	import { targetScale } from './target-scale.js';

	let {
		vm,
		quote,
		isPro,
		onvaluation
	}: {
		vm: DetailViewModel;
		quote: QuoteVM;
		isPro: boolean;
		/** Opens the form of the user's own cases. */
		onvaluation: () => void;
	} = $props();

	const scale = $derived(targetScale(vm.targets, quote.price));
	const targets = $derived(
		(scale?.points ?? []).map(({ target, change }) => ({
			label: [tLabel(target.scenario), tLabel(target.targetDate)].filter(Boolean).join(', '),
			value:
				change === null
					? target.targetPrice
					: t('%@, %@ from now', target.targetPrice, signedPercent(change, locale()))
		}))
	);
	const valuation = $derived([
		{ label: t('Bear case'), value: vm.bearRange },
		{ label: t('Base case'), value: vm.baseRange },
		{ label: t('Bull case'), value: vm.bullRange },
		...(vm.valuationTargetDate
			? [{ label: t('Target date'), value: tLabel(vm.valuationTargetDate) }]
			: [])
	]);
	/** Which way the text of the mark runs, so that it stays inside the card. */
	const side = (at: number) => (at > 50 ? 'left' : 'right');
</script>

<vigil.Panel class="stock-card" titleID="stock-targets-title">
	<vigil.PanelHeader id="stock-targets-title" title={t('Targets and value')}>
		{#snippet trailing()}
			{#if isPro}
				<NativeButton class="font-semibold text-foreground hover:underline" onclick={onvaluation}
					>{vm.hasValuation ? t('Edit valuation') : t('Add valuation')}</NativeButton
				>
			{/if}
		{/snippet}
	</vigil.PanelHeader>
	{#if scale}
		{#if scale.drawn}
			<!-- The rows below say the same in words. -->
			<div class="scale" aria-hidden="true">
				<div class="line"></div>
				{#each scale.points as point, i (i)}
					<span class="target" style:left="{point.at}%" data-testid="scale-target"></span>
				{/each}
				{#if scale.now !== null}
					<span class={['now', side(scale.now)]} style:left="{scale.now}%" data-testid="scale-now"
						><span>{t('Now %@', quote.currentPrice)}</span></span
					>
				{/if}
			</div>
		{/if}
		<h3>{t('Your price targets')}</h3>
		<FigureRows rows={targets} />
	{:else}
		<p class="text-subhead text-muted-foreground">
			{t('No price targets for %@ yet.', vm.symbol)}
		</p>
	{/if}
	{#if vm.hasValuation}
		<h3 class="mt-4">{t('Your valuation')}</h3>
		<FigureRows rows={valuation} />
		{#if vm.valuationRationale !== ''}
			<p class="mt-3 text-subhead whitespace-pre-line">{vm.valuationRationale}</p>
		{/if}
	{:else if isPro}
		<p class="mt-3 text-subhead text-muted-foreground">
			{t('Add bear, base, and bull price ranges for your thesis.')}
		</p>
	{/if}
</vigil.Panel>

<style>
	h3 {
		font-size: var(--text-footnote);
		line-height: var(--text-footnote--line-height);
		color: var(--muted-foreground);
	}
	/* The inset leaves room for the dots at both ends. */
	.scale {
		position: relative;
		height: 2.75rem;
		margin: 0 5px var(--space-2);
	}
	.line {
		position: absolute;
		inset: auto 0 9px;
		height: 2px;
		border-radius: 2px;
		background: var(--input);
	}
	.target {
		position: absolute;
		bottom: 5px;
		width: 10px;
		height: 10px;
		margin-left: -5px;
		border-radius: 50%;
		background: var(--foreground);
	}
	.now {
		position: absolute;
		inset-block: 0;
		border-left: 1px dashed var(--foreground);
		font-size: var(--text-footnote);
		line-height: var(--text-footnote--line-height);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.now span {
		position: absolute;
		top: 0;
	}
	.now.right span {
		left: var(--space-2);
	}
	.now.left span {
		right: var(--space-2);
	}
</style>
