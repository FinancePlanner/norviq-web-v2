<script lang="ts">
	// Real shells that sit between a page's blocks without taking room.
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import ToastBanner from '#lib/components/norviq/ToastBanner.svelte';
	import PinesModalShell from '#lib/components/norviq/PinesModalShell.svelte';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';

	let { document = false, message = '' }: { document?: boolean; message?: string } = $props();
</script>

{#snippet shells(id: string, said = '')}
	<PinesModalShell modalID="{id}-modal" title="Edit"><p>Body</p></PinesModalShell>
	<dialog.Dialog id="{id}-dialog">
		<dialog.Content><p>Body</p></dialog.Content>
	</dialog.Dialog>
	<div id="{id}-feedback"></div>
	<!-- As the settings pages write it: banners, mostly with nothing to say. -->
	<div id="{id}-banners" class="contents">
		<ToastBanner message={said} />
		<FormErrorBanner message="" />
	</div>
	<div class="portfolio-modal fixed inset-0" style="display: none">Body</div>
{/snippet}

{#snippet blocks()}
	{@render shells('top')}
	<div data-block class="mt-4">One</div>
	{@render shells('between', message)}
	<div data-block class="mt-20 mb-8">Two</div>
	<vigil.CommandDeck class="is-2col mt-6" />
	<div data-block>Three</div>
	<div class="fixed inset-0" data-overlay></div>
{/snippet}

{#if document}
	<vigil.DocumentPage title="Profile" backHref="/settings" backLabel="Settings">
		{@render blocks()}
	</vigil.DocumentPage>
{:else}
	<vigil.ModernPage title="Holdings">
		{@render blocks()}
	</vigil.ModernPage>
{/if}
