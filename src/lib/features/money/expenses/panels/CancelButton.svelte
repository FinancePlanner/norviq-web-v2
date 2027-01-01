<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import type { Snippet } from 'svelte';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';

	/** `backURL`: where it leads when the form is a page of its own, not in the dialog. */
	let { backURL, children }: { backURL?: string; children?: Snippet } = $props();
</script>

{#snippet label()}
	{#if children}{@render children()}{:else}{t('Cancel')}{/if}
{/snippet}

{#if backURL}
	<a href={backURL} class="portfolio-form-cancel">{@render label()}</a>
{:else}
	<NativeButton
		class="portfolio-form-cancel"
		data-tui-dialog-close=""
		data-tui-dialog-target="expense-action-dialog"
		onclick={() => closeDialog('expense-action-dialog')}
	>
		{@render label()}
	</NativeButton>
{/if}
