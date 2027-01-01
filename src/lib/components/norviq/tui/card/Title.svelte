<script lang="ts">
	// templUI card.Title.
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';

	let {
		class: className,
		children,
		level = 3,
		...rest
	}: HTMLAttributes<HTMLHeadingElement> & { children?: Snippet; level?: 2 | 3 } = $props();
</script>

<svelte:element
	this={`h${level}`}
	class={cn('text-lg leading-none font-semibold tracking-tight', className)}
	{...rest}
>
	{@render children?.()}
</svelte:element>
