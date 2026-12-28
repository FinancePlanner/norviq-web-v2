<script lang="ts" module>
	/** Loads the quick-expense form on the first opening; tests swap `load`. */
	export const quickExpenseChunk = {
		load: async () => (await import('./overlay-chunks.js')).loadQuickExpense()
	};
</script>

<script lang="ts">
	// Mounts Quick Add once for the whole shell and is the only listener for
	// `openQuickExpense` / `closeQuickExpense` there. The first opening loads the
	// form; if that fails, the full page for recording a spend opens instead.
	import type { Component } from 'svelte';
	import { goto } from '$app/navigation';

	let open = $state(false);
	let Modal = $state.raw<Component<{ open?: boolean }, object, 'open'>>();
	let loading = false;

	async function show(e: Event) {
		// Synchronous, so the ⌘K palette knows the event was taken and stays on the page.
		e.preventDefault();
		open = true;
		if (Modal || loading) return;
		loading = true;
		try {
			Modal = (await quickExpenseChunk.load()).default;
		} catch {
			if (open) void goto('/expenses/record');
			open = false;
		}
		loading = false;
	}
</script>

<svelte:window onopenQuickExpense={show} oncloseQuickExpense={() => (open = false)} />

<Modal bind:open />
