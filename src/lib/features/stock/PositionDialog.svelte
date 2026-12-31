<script lang="ts" module>
	export type PositionActionKind = 'edit' | 'sell' | 'alert';
</script>

<script lang="ts">
	// The dialog of the holding's actions: the panels of the Holdings page
	// (GET /portfolio/positions/{id}/edit|sell|alert), by way of `run`. One dialog
	// is for one holding: the page makes a new one for the next.
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import PositionActionPanel from '#lib/features/portfolio/holdings/PositionActionPanel.svelte';
	import { positionAction, positionActionURL } from '#lib/features/portfolio/holdings/client.js';
	import type { PositionActionResult } from '#lib/features/portfolio/holdings/types.js';

	let {
		positionID,
		portfolio
	}: {
		positionID: string;
		/** The portfolio to go back to afterwards; '' when the address names none. */
		portfolio: string;
	} = $props();

	let panel = $state<Exclude<PositionActionResult, { redirect: string } | { panel: 'add' }> | null>(
		null
	);

	/** The dialog then holds this error instead of a panel. */
	let error = $state('');
	// The latest request: a form that answers an earlier one is dropped, and all of
	// them once another holding is on screen.
	let latest = 0;
	let gone = false;
	onDestroy(() => (gone = true));

	/** False when the request failed and is still the one that counts. */
	async function send(...request: Parameters<typeof positionAction>) {
		const number = ++latest;
		const result = await positionAction(...request);
		if (gone || !result) return gone || number !== latest;
		if ('redirect' in result) {
			dialog.closeDialog('position-action-dialog');
			await goto(result.redirect, { invalidateAll: true });
		} else if (number === latest && result.panel !== 'add') panel = result;
		return true;
	}

	export async function run(kind: PositionActionKind) {
		panel = null;
		error = '';
		dialog.openDialog('position-action-dialog');
		const url = `/portfolio/positions/${positionID}/${kind}`;
		const answered = await send(positionActionURL(url, '', portfolio));
		if (!answered) error = "Couldn't load the form. Try again.";
	}
</script>

<dialog.Dialog id="position-action-dialog">
	<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
		{#if error}
			<div class="pr-8"><FormErrorBanner message={error} /></div>
		{:else if panel}
			<PositionActionPanel
				result={panel}
				onsubmit={(form, method, url) => send(url, method, form)}
				onrequest={(method, url) => send(url, method)}
			/>
		{:else}
			<div id="position-action-panel"></div>
		{/if}
	</dialog.Content>
</dialog.Dialog>
