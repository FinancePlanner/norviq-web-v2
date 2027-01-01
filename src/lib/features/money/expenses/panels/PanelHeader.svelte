<script lang="ts">
	// The shared header of every planner modal panel (modals.templ): title plus
	// the × that closes #expense-action-dialog. With a `backURL` the form is a page
	// of its own: the title is the page's, and there is nothing to close.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';

	let { title, backURL }: { title: string; backURL?: string } = $props();
</script>

{#if backURL}
	<h1 class="text-xl font-semibold">{tLabel(title)}</h1>
{:else}
	<div class="portfolio-form-header">
		<h2 id="expense-action-title" class="text-xl font-semibold">{tLabel(title)}</h2>
		<NativeButton
			class="portfolio-form-close"
			data-tui-dialog-close=""
			data-tui-dialog-target="expense-action-dialog"
			aria-label={t('Close')}
			onclick={() => closeDialog('expense-action-dialog')}
		>
			<span aria-hidden="true">×</span>
		</NativeButton>
	</div>
{/if}
