<script lang="ts">
	// An action at the end of a row, quiet so that the row's figures lead.
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let { children, type = 'button', ...rest }: HTMLButtonAttributes = $props();
</script>

<button
	{type}
	class="-my-2 inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-lg px-2 text-footnote font-semibold text-muted-foreground hover:bg-accent hover:text-foreground md:min-h-8"
	{...rest}>{@render children?.()}</button
>
