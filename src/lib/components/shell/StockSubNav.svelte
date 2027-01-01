<script lang="ts">
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { page } from '$app/state';
	import { isActivePath, type StockTab } from '#lib/nav.js';
	import { positionActionURL } from '#lib/features/portfolio/holdings/client.js';

	// activePath: Go's StockDetail passed "/portfolio/<lower symbol>[/tab]", so
	// /portfolio/AAPL still marks its tab; defaults to the current path.
	let {
		symbol,
		tabs,
		activePath,
		portfolio = ''
	}: {
		symbol: string;
		tabs: StockTab[];
		activePath?: string;
		/** The portfolio in the address, which the links keep; '' for none. */
		portfolio?: string;
	} = $props();
	const current = $derived(activePath ?? page.url.pathname);

	let row = $state<HTMLElement>();
	// The row scrolls inside itself; the open tab is brought to its middle. Not
	// scrollIntoView, which would move the page as well.
	$effect(() => {
		void current;
		const active = row?.querySelector<HTMLElement>('[aria-current="page"]');
		if (!row || !active) return;
		row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
	});
</script>

<nav bind:this={row} aria-label={t('%@ sections', symbol)}>
	{#each tabs as item (item.path)}
		<a
			href={positionActionURL(item.path, '', portfolio)}
			aria-current={isActivePath(current, item.path) ? 'page' : undefined}
		>
			{tLabel(item.label)}
			{#if item.showProBadge}<span class="stock-pro-badge">{t('Pro')}</span>{/if}
		</a>
	{/each}
</nav>

<style>
	nav {
		position: relative;
		display: flex;
		justify-content: space-between;
		gap: var(--space-1);
		overflow-x: auto;
		padding-inline: var(--space-2);
		scrollbar-width: none;
	}
	nav::-webkit-scrollbar {
		display: none;
	}
	a {
		flex: none;
		padding: var(--space-3) var(--space-2);
		border-bottom: 2px solid transparent;
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
		font-weight: 500;
		white-space: nowrap;
		color: var(--muted-foreground);
	}
	a:hover {
		color: var(--foreground);
	}
	a[aria-current='page'] {
		border-color: var(--color-tint);
		color: var(--color-tint);
	}
	/* The row clips a ring outside its links. */
	a:focus-visible {
		outline-offset: -2px;
	}
</style>
