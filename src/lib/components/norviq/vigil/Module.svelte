<script lang="ts" module>
	import type { ComponentProps, Snippet } from 'svelte';
	import type { DataMeta } from '#lib/data-meta.js';
	import RegimeBadge from './RegimeBadge.svelte';

	/** What a module shows. Old data is `ready` with `meta.stale`. */
	export type ModuleState =
		| { kind: 'ready' }
		| { kind: 'loading' }
		| { kind: 'empty'; message: string; actionLabel?: string; actionHref?: string }
		| { kind: 'filtered'; onClear: () => void }
		| { kind: 'error'; message: string; onRetry?: () => void | Promise<void> }
		| { kind: 'pro'; benefit: string };

	/** A change is a fraction, and `basis` says what it is compared with. */
	export type ModuleMetric = { label: string; value: string; caption?: string } & (
		{ delta?: undefined } | { delta: number | null; basis: string }
	);

	export type ModuleProps = {
		title: string;
		/** 3 or 4 capital letters: never translated, never read aloud. */
		code?: string;
		state?: ModuleState;
		meta?: DataMeta;
		metrics?: ModuleMetric[];
		badge?: ComponentProps<typeof RegimeBadge>;
		insight?: string;
		/** The page that shows this module full screen. */
		expandHref?: string;
		/** Its share of a ModuleGrid row. */
		span?: 'small' | 'medium' | 'large';
		/** A CSS length: the final height, so that no state moves the page. */
		minHeight?: string;
		actions?: Snippet;
		tabs?: Snippet;
		children?: Snippet;
	};
</script>

<script lang="ts">
	// vigil.Module: one question about market data, with its source (DESIGN.md, Intelligence
	// register). The body (`children`) is one chart, table or list, never a card.
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import { t } from '#lib/i18n/context.svelte.js';
	import EmptyStateInline from '../EmptyStateInline.svelte';
	import IconButton from '../IconButton.svelte';
	import SecondaryButton from '../SecondaryButton.svelte';
	import SkeletonBlock from '../SkeletonBlock.svelte';
	import ErrorRetry from './ErrorRetry.svelte';
	import InsightLine from './InsightLine.svelte';
	import Metric from './Metric.svelte';
	import MetricStrip from './MetricStrip.svelte';
	import Panel from './Panel.svelte';
	import SourceFooter from './SourceFooter.svelte';

	let {
		title,
		code,
		state: view = { kind: 'ready' },
		meta,
		metrics = [],
		badge,
		insight,
		expandHref,
		span = 'medium',
		minHeight,
		actions,
		tabs,
		children
	}: ModuleProps = $props();

	const uid = $props.id();

	// A change measured on old data says nothing about today, so only the values stay.
	const figures = $derived<ModuleMetric[]>(
		meta?.stale ? metrics.map(({ label, value, caption }) => ({ label, value, caption })) : metrics
	);
</script>

<Panel
	class="nq-module is-{span}"
	titleID={uid}
	aria-busy={view.kind === 'loading' ? 'true' : undefined}
	style={minHeight ? `min-height: ${minHeight}` : undefined}
>
	<div class="nq-module-header">
		{#if code}<span class="nq-module-code" aria-hidden="true">{code}</span>{/if}
		<h2 class="nq-module-title" id={uid}>{title}</h2>
		{#if actions || expandHref}
			<div class="nq-module-actions">
				{@render actions?.()}
				{#if expandHref}
					<IconButton href={expandHref} aria-label={t('Open %@ full screen', title)}>
						<Maximize2 aria-hidden="true" />
					</IconButton>
				{/if}
			</div>
		{/if}
	</div>

	{#if tabs && view.kind !== 'pro'}<div class="nq-module-tabs">{@render tabs()}</div>{/if}

	{#if view.kind === 'ready'}
		{#if badge || insight}
			<div class="nq-module-summary">
				{#if badge}<RegimeBadge {...badge} />{/if}
				{#if insight}<InsightLine text={insight} />{/if}
			</div>
		{/if}
		{#if figures.length}
			<MetricStrip variant="module">
				{#each figures as figure, i (i)}<Metric {...figure} />{/each}
			</MetricStrip>
		{/if}
		{#if children}<div class="nq-module-body">{@render children()}</div>{/if}
	{:else if view.kind === 'loading'}
		<SkeletonBlock heightClass="nq-module-skeleton" />
	{:else}
		<div class="nq-module-state">
			{#if view.kind === 'empty'}
				<EmptyStateInline
					title={view.message}
					actionLabel={view.actionLabel}
					actionHref={view.actionHref}
				/>
			{:else if view.kind === 'filtered'}
				<EmptyStateInline title={t('Nothing matches')} />
				<SecondaryButton onclick={view.onClear}>{t('Clear filters')}</SecondaryButton>
			{:else if view.kind === 'error'}
				<ErrorRetry message={view.message} onRetry={view.onRetry} />
			{:else}
				<p>{view.benefit}</p>
				<SecondaryButton href="/settings/subscription">{t('See plans')}</SecondaryButton>
			{/if}
		</div>
	{/if}

	{#if meta}<div class="nq-module-source"><SourceFooter {meta} /></div>{/if}
</Panel>

<style>
	/* The section is Panel's own element, so its rules are global. The selector is long
	 * because pages restyle .glass-card and .dash-panel, and a module looks the same on all. */
	:global(html .glass-card.dash-panel.nq-module) {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--color-card-bg);
		box-shadow: none;
	}
	@media (min-width: 600px) {
		:global(html .glass-card.dash-panel.nq-module) {
			padding: 1rem;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		:global(html .glass-card.dash-panel.nq-module) {
			animation: nq-module-in var(--motion-med) var(--ease-standard);
		}
	}
	@keyframes -global-nq-module-in {
		from {
			opacity: 0;
		}
	}

	/* Wraps only when the title would get less than 9rem: large text on a phone. */
	.nq-module-header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.5rem;
	}
	.nq-module-code {
		flex-shrink: 0;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: normal;
		color: var(--muted-foreground);
	}
	.nq-module-title {
		flex: 1 1 min(100%, 9rem);
		min-width: 0;
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.25rem;
		font-weight: 600;
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	/* Taller than the title's line: the margins keep that from pushing the header apart. */
	.nq-module-actions {
		--action: 2.25rem;
		display: flex;
		flex-shrink: 0;
		align-self: flex-start;
		align-items: center;
		margin-block: calc((1.25rem - var(--action)) / 2);
		margin-inline: auto -0.5rem;
	}
	.nq-module-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 0.75rem;
	}
	.nq-module-tabs :global(.segmented-control) {
		flex-wrap: wrap;
	}
	.nq-module-summary {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	/* The body takes the spare height of a row, so the source lines end level. */
	.nq-module-body {
		flex: 1 0 auto;
		min-width: 0;
	}
	.nq-module-source {
		margin-top: auto;
	}
	:global(.nq-module > .nq-module-skeleton) {
		flex: 1 0 auto;
		min-height: 8rem;
		border-radius: var(--radius-sm);
	}

	.nq-module-state {
		display: grid;
		justify-items: start;
		gap: 0.75rem;
		font-size: 0.9375rem; /* no message is larger than the title */
	}
	.nq-module-state p {
		margin: 0;
	}
	.nq-module-state :global(:is(.empty-state-inline, .vigil-error-retry)) {
		padding: 0;
	}

	/* Easy to touch on a phone, as in RangeControl. */
	@media (max-width: 639.98px) {
		.nq-module-actions {
			--action: 2.75rem;
		}
		.nq-module-actions :global(:is(a, button)),
		.nq-module-tabs :global(.segmented-link),
		.nq-module-state :global(:is(a, button)) {
			min-width: 2.75rem;
			min-height: 2.75rem;
		}
		.nq-module-state :global(a) {
			align-items: center;
		}
	}
</style>
