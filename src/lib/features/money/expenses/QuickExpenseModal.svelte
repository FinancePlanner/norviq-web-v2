<script lang="ts">
	// Quick Add: records a spend, or scans a receipt, over any page.
	// QuickExpenseHost mounts it and owns `open`.
	import { beforeNavigate } from '$app/navigation';
	import { t } from '#lib/i18n/context.svelte.js';
	import PinesModalShell from '#lib/components/norviq/PinesModalShell.svelte';
	import QuickExpenseForm from './QuickExpenseForm.svelte';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	// The shell outlives the page, so leaving the page closes the form.
	beforeNavigate(() => {
		open = false;
	});

	// Focus goes back to what opened the form. `pre`: before the form takes it.
	$effect.pre(() => {
		if (!open) return;
		const opener = document.activeElement;
		return () => {
			if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
		};
	});
</script>

<PinesModalShell modalID="quick-expense-modal" title={t('Add expense')} bind:open>
	{#if open}
		<!-- With a receipt's notes the form is taller than a phone: it scrolls inside the panel. -->
		<div class="-mx-6 -my-5 max-h-[calc(100dvh-8.5rem)] overflow-y-auto px-6 py-5">
			<QuickExpenseForm onclose={() => (open = false)} />
		</div>
	{/if}
</PinesModalShell>
