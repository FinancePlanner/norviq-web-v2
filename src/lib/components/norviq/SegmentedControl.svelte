<script lang="ts">
	// components.SegmentedControl(items, activePath, label): tabs that are links, so no
	// tablist role. activePath defaults to the current URL path, without its query. It is
	// compared with each item's path as text (one slash at the very end is ignored), so a query
	// string must match exactly: for query tabs, pass the active item's own path. The label comes
	// already translated; two controls on one page need two names.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { page } from '$app/state';
	import { isActivePath } from '#lib/nav.js';
	import type { SegmentItem } from './types.js';

	let { items, activePath, label }: { items: SegmentItem[]; activePath?: string; label?: string } =
		$props();
	const current = $derived(activePath ?? page.url.pathname);
</script>

<nav class="segmented-control" aria-label={label ?? t('Section tabs')}>
	{#each items as item (item.path)}
		{@const active = isActivePath(current, item.path)}
		<a
			href={item.path}
			class={active ? 'segmented-link segmented-link-active' : 'segmented-link'}
			aria-current={active ? 'page' : undefined}
		>
			{tLabel(item.label)}
		</a>
	{/each}
</nav>
