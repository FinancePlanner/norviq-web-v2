<script lang="ts">
	// The ⋯ menus of Holdings, on the native popover: the browser gives Escape, a
	// click outside and the focus order, and the top layer keeps it clear of the
	// table. The shared dropdown would add 7 kB to this route's first load.
	import type { Snippet } from 'svelte';
	import { Icon } from '#lib/components/norviq/index.js';

	let {
		label,
		class: className = '',
		children
	}: {
		/** The trigger's accessible name. */
		label: string;
		class?: string;
		/** The items: `.holdings-menu-item` buttons or links. Call `close` on choosing. */
		children: Snippet<[close: () => void]>;
	} = $props();

	const id = $props.id();
	let trigger = $state<HTMLButtonElement>();
	let menu = $state<HTMLDivElement>();

	/** Under the trigger, right edges level; above it when there is no room below. */
	function place(event: ToggleEvent) {
		if (event.newState !== 'open' || !trigger || !menu) return;
		const at = trigger.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = menu;
		const below = at.bottom + 4;
		menu.style.top = (below + height > innerHeight ? at.top - height - 4 : below) + 'px';
		menu.style.left = Math.max(8, at.right - width) + 'px';
	}

	const close = () => menu?.hidePopover();
</script>

<button
	bind:this={trigger}
	type="button"
	class={['inline-flex shrink-0 cursor-pointer items-center justify-center', className]}
	aria-label={label}
	popovertarget={id}
>
	<Icon name="ellipsis" class="size-5" />
</button>
<div
	bind:this={menu}
	{id}
	popover="auto"
	class="holdings-menu rounded-lg p-1 shadow-lg"
	ontoggle={place}
>
	{@render children(close)}
</div>

<style>
	.holdings-menu {
		position: fixed;
		inset: auto;
		margin: 0;
		width: 14rem;
		border: 1px solid var(--border);
		background: var(--popover);
		color: var(--popover-foreground);
	}
	.holdings-menu :global(.holdings-menu-item) {
		display: flex;
		width: 100%;
		min-height: 2.75rem;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-1) var(--space-3);
		border-radius: var(--radius-sm);
		font-size: var(--text-subhead);
		text-align: left;
		cursor: pointer;
	}
	.holdings-menu :global(.holdings-menu-item:hover),
	.holdings-menu :global(.holdings-menu-item:focus-visible) {
		background: var(--accent);
	}
	@media (min-width: 768px) {
		.holdings-menu :global(.holdings-menu-item) {
			min-height: 2rem;
		}
	}
</style>
