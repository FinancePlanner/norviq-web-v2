<script lang="ts">
	// The ⋯ menus of Holdings, on a modal <dialog>: the top layer, so nothing
	// clips it, and Escape and focus come with it. Unlike the popover API it is
	// there on every browser the app supports, and the shared dropdown would add
	// 7 kB to this route's first load.
	import type { Snippet } from 'svelte';
	import { Icon } from '#lib/components/norviq/index.js';

	let {
		label,
		class: className = '',
		trigger: face,
		children
	}: {
		/** The trigger's accessible name, and so the menu's. */
		label: string;
		class?: string;
		/** What the trigger shows; three dots by default. */
		trigger?: Snippet;
		/** The items: `.holdings-menu-item` buttons or links. Call `close` on choosing. */
		children: Snippet<[close: () => void]>;
	} = $props();

	const id = $props.id();
	let trigger = $state<HTMLButtonElement>();
	let menu = $state<HTMLDialogElement>();
	let open = $state(false);

	/** Under the trigger, right edges level, above it without room below; always on screen. */
	function place() {
		if (!trigger || !menu) return;
		const at = trigger.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = menu;
		const edge = 8;
		const within = (value: number, size: number, screen: number) =>
			Math.max(edge, Math.min(value, screen - size - edge));
		const below = at.bottom + 4;
		const top = below + height > innerHeight - edge ? at.top - height - 4 : below;
		menu.style.top = within(top, height, innerHeight) + 'px';
		menu.style.left = within(at.right - width, width, document.documentElement.clientWidth) + 'px';
	}

	function show() {
		if (!menu) return;
		// Safari does not focus a clicked button, and a dialog hands focus back to
		// whatever had it when it opened.
		trigger?.focus({ preventScroll: true });
		menu.showModal();
		open = true;
		place();
		menu.querySelector<HTMLElement>('.holdings-menu-item')?.focus({ preventScroll: true });
	}

	/** Gives focus back to the trigger at once, before the chosen action runs. */
	function close() {
		menu?.close();
	}

	// The menu does not follow its trigger, so it goes when the page moves.
	$effect(() => {
		if (!open) return;
		const moved = (event: Event) => {
			if (!(event.target instanceof Node && menu?.contains(event.target))) close();
		};
		window.addEventListener('scroll', moved, true);
		window.addEventListener('resize', moved);
		return () => {
			window.removeEventListener('scroll', moved, true);
			window.removeEventListener('resize', moved);
		};
	});

	/** A click on the backdrop reaches the dialog itself, outside its box. */
	function onclick(event: MouseEvent) {
		if (!menu || event.target !== menu) return;
		const box = menu.getBoundingClientRect();
		const { clientX: x, clientY: y } = event;
		if (x < box.left || x > box.right || y < box.top || y > box.bottom) close();
	}
</script>

<button
	bind:this={trigger}
	type="button"
	id={id + '-trigger'}
	class={['inline-flex shrink-0 cursor-pointer items-center justify-center', className]}
	aria-label={label}
	aria-haspopup="dialog"
	aria-expanded={open}
	onclick={show}
>
	{#if face}{@render face()}{:else}<Icon name="ellipsis" class="size-5" />{/if}
</button>
<!-- Escape is the keyboard's way out; the click handler is the backdrop's. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
	bind:this={menu}
	aria-labelledby={id + '-trigger'}
	class="holdings-menu rounded-lg p-1 shadow-lg"
	{onclick}
	onclose={() => (open = false)}
>
	{@render children(close)}
</dialog>

<style>
	.holdings-menu {
		position: fixed;
		inset: auto;
		top: 0;
		left: 0;
		margin: 0;
		width: 14rem;
		max-width: calc(100vw - 1rem);
		max-height: calc(100dvh - 1rem);
		overflow-y: auto;
		border: 1px solid var(--border);
		background: var(--popover);
		color: var(--popover-foreground);
		/* It sits in a table cell or a list row, and must not take their type. */
		font-size: var(--text-subhead);
		font-weight: 400;
		text-align: left;
		white-space: normal;
	}
	.holdings-menu::backdrop {
		background: transparent;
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
