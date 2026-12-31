<script lang="ts" module>
	import type { ComponentProps, Snippet } from 'svelte';
	import type { DataMeta } from '#lib/data-meta.js';
	import RegimeBadge from './RegimeBadge.svelte';

	/** What a module shows. Old data is `ready` with `meta.stale`. */
	export type ModuleState =
		| { kind: 'ready' }
		| { kind: 'loading' }
		| { kind: 'empty'; message: string; actionLabel?: string; actionHref?: string }
		| {
				kind: 'filtered';
				/**
				 * With `goto`, pass `{ reset: false }`: otherwise the router moves the focus to the
				 * top of the page before the module can keep it.
				 */
				onClear: () => void;
		  }
		| {
				kind: 'error';
				message: string;
				/**
				 * Without it, Try again reloads the data of the whole page. Resolves when the work
				 * has ended: only then is the outcome said, and a second press listened to.
				 */
				onRetry?: () => Promise<unknown>;
		  }
		| { kind: 'pro'; benefit: string };

	/** A change is a fraction, and `basis` says what it is compared with. */
	export type ModuleMetric = { label: string; value: string; caption?: string } & (
		{ delta?: undefined } | { delta: number | null; basis: string }
	);

	export type ModuleProps = {
		title: string;
		/** 3 or 4 capital letters: never translated, never read aloud. */
		code?: string;
		/**
		 * Keep one Module mounted and change this. With streamed data, a Module in each branch
		 * of `{#await}` is a new card for every promise: it loses the focus and the status, and
		 * fades in again.
		 */
		state?: ModuleState;
		/**
		 * Required as soon as data is on screen. With `stale`, the module leaves out the changes
		 * and the insight.
		 */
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
		/**
		 * A SegmentedControl with `label`, because two modules on one page need two names, and
		 * with `activePath`, because its default leaves out the query that these tabs live in.
		 */
		tabs?: Snippet;
		/**
		 * The body. The module cannot see inside it, so when `meta.stale` is true the caller
		 * keeps changes (arrows, percentages, "up since") out of it.
		 */
		children?: Snippet;
	};
</script>

<script lang="ts">
	// intelligence.Module: one question about market data, with its source (DESIGN.md, Intelligence
	// register). The body (`children`) is one chart, table or list, never a card.
	import { tick, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import Lock from '@lucide/svelte/icons/lock';
	import Maximize2 from '@lucide/svelte/icons/maximize-2';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { reportClientError } from '#lib/analytics/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import EmptyStateInline from '../EmptyStateInline.svelte';
	import IconButton from '../IconButton.svelte';
	import SecondaryButton from '../SecondaryButton.svelte';
	import SkeletonBlock from '../SkeletonBlock.svelte';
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
	const finding = $derived(meta?.stale ? undefined : insight);

	let heading = $state<HTMLElement>();

	// The control in here that has the focus. A change can remove it, such as the button that
	// was just pressed. The focus then goes to the title, not to the top of the page.
	let focused: Element | null = null;
	function onfocusin({ target }: FocusEvent) {
		focused = target as Element;
	}
	// Not every focusout means that the reader left: Chromium sends one for a control that is
	// about to be removed, and every browser when another window comes to the front.
	function onfocusout({ target }: FocusEvent) {
		queueMicrotask(() => {
			const left = focused?.isConnected && focused !== document.activeElement;
			if (focused === target && left) focused = null;
		});
	}
	// Watches the elements and not the state, because only they say when a control is gone.
	$effect(() => {
		const section = heading?.closest('section');
		if (!section) return;
		// Focused before this page was hydrated.
		if (section.contains(document.activeElement)) focused = document.activeElement;
		const observer = new MutationObserver(() => {
			if (!focused || focused.isConnected) return;
			focused = null;
			if (document.activeElement === document.body) heading?.focus();
		});
		observer.observe(section, { childList: true, subtree: true });
		return () => observer.disconnect();
	});

	// What the status says. `turn` makes each message a new element, so that the same words
	// are read out again.
	let status = $state({ text: '', turn: 0 });
	const say = (text: string) => {
		status = { text, turn: status.turn + 1 };
	};
	// Emptied once it was read out: someone browsing would meet the words a second time.
	// Taking words away says nothing.
	const SPOKEN_AFTER = 8000;
	$effect(() => {
		if (!status.text) return;
		const timer = setTimeout(() => (status.text = ''), SPOKEN_AFTER);
		return () => clearTimeout(timer);
	});
	const summary = () => {
		switch (view.kind) {
			case 'loading':
				return t('Loading…');
			case 'filtered':
				return t('Nothing matches');
			case 'pro':
				return view.benefit;
			case 'ready':
				return meta?.stale ? t('Out of date') : t('Loaded');
			default:
				return view.message;
		}
	};

	// Not the first state: a page of modules would talk over itself. For the same reason a
	// first load that works is silent.
	const shown = $derived(`${view.kind} ${'message' in view ? view.message : ''}`);
	let previous = untrack(() => shown);
	let firstLoad = untrack(() => view.kind === 'loading');
	$effect(() => {
		if (shown === previous) return;
		previous = shown;
		untrack(() => {
			const silent = firstLoad && view.kind !== 'error';
			firstLoad = false;
			// A retry has said "Loading…" already.
			if (!silent && !(retrying && view.kind === 'loading')) say(summary());
		});
	});

	let retrying = $state(false);
	async function retry(onRetry: () => Promise<unknown> = invalidateAll) {
		if (retrying) return;
		retrying = true;
		say(t('Loading…'));
		const { turn } = status;
		try {
			await onRetry();
		} catch (error) {
			reportClientError(error);
		}
		await tick();
		retrying = false;
		// Failed again, and no other state came between to say so.
		if (view.kind === 'error' && status.turn === turn) say(summary());
	}
</script>

<Panel
	class="nq-module is-{span}"
	titleID={uid}
	style={minHeight ? `min-height: ${minHeight}` : undefined}
	{onfocusin}
	{onfocusout}
>
	<div class="nq-module-header">
		{#if code}<span class="nq-module-code" aria-hidden="true">{code}</span>{/if}
		<h2 class="nq-module-title" id={uid} tabindex="-1" bind:this={heading}>{title}</h2>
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

	{#if tabs && view.kind !== 'pro'}
		<!-- Tabs are links to this page: pressing one keeps the scroll position and the focus. -->
		<div class="nq-module-tabs" data-sveltekit-reset="false">{@render tabs()}</div>
	{/if}

	{#if view.kind === 'ready'}
		{#if badge || finding}
			<div class="nq-module-summary">
				{#if badge}<RegimeBadge {...badge} />{/if}
				{#if finding}<InsightLine text={finding} />{/if}
			</div>
		{/if}
		{#if figures.length}
			<MetricStrip variant="module">
				{#each figures as figure, i (i)}<Metric {...figure} />{/each}
			</MetricStrip>
		{/if}
		{#if children}<div class="nq-module-body">{@render children()}</div>{/if}
	{:else if view.kind === 'loading'}
		<!-- Busy here and not on the section, so that the status below is still read out. -->
		<div class="nq-module-loading" aria-busy="true">
			<SkeletonBlock heightClass="nq-module-skeleton" />
		</div>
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
				<!-- Not ErrorRetry: it disables its button, which drops the focus, and it is an
				     alert, which would say the message a second time. -->
				{@const { message, onRetry } = view}
				<TriangleAlert class="nq-module-icon" aria-hidden="true" />
				<p class="nq-module-problem">{t('Something went wrong')}</p>
				<p class="nq-module-reason">{message}</p>
				<SecondaryButton
					onclick={() => retry(onRetry)}
					loading={retrying}
					aria-disabled={retrying ? 'true' : undefined}
				>
					{t('Try again')}
				</SecondaryButton>
			{:else}
				<Lock class="nq-module-icon" aria-hidden="true" />
				<p>{view.benefit}</p>
				<SecondaryButton href="/settings/subscription">{t('See plans')}</SecondaryButton>
			{/if}
		</div>
	{/if}

	{#if meta}<div class="nq-module-source"><SourceFooter {meta} /></div>{/if}
	<p class="sr-only" role="status">
		{#if status.text}{#key status.turn}<span>{status.text}</span>{/key}{/if}
	</p>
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
		padding-top: 0.625rem;
		border-top: 1px solid var(--border);
	}
	.nq-module-loading {
		display: grid;
		flex: 1 0 auto;
	}
	.nq-module-loading > :global(.nq-module-skeleton) {
		min-height: 8rem;
		border-radius: var(--radius-sm);
	}

	/* In the middle of what the header and the source line leave free. */
	.nq-module-state {
		display: grid;
		flex: 1 0 auto;
		place-content: center;
		justify-items: center;
		gap: 0.75rem;
		text-align: center;
		overflow-wrap: anywhere;
		font-size: 0.9375rem; /* no message is larger than the title */
	}
	.nq-module-state p {
		margin: 0;
	}
	.nq-module-state :global(.nq-module-icon) {
		width: 1.625rem;
		height: 1.625rem;
		color: var(--muted-foreground);
	}
	.nq-module-problem {
		font-weight: 600;
	}
	.nq-module-reason {
		color: var(--muted-foreground);
	}
	.nq-module-state :global(.empty-state-inline) {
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
