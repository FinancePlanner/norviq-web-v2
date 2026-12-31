<script lang="ts" module>
	export type PositionActionKind = 'edit' | 'sell' | 'alert';
</script>

<script lang="ts">
	// The dialog of the holding's actions: the panels of the Holdings page
	// (GET /portfolio/positions/{id}/edit|sell|alert), by way of `run`.
	import { goto } from '$app/navigation';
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

	async function apply(result: PositionActionResult | null) {
		if (!result) return;
		if ('redirect' in result) {
			dialog.closeDialog('position-action-dialog');
			await goto(result.redirect, { invalidateAll: true });
			return;
		}
		if (result.panel !== 'add') panel = result;
	}

	export async function run(kind: PositionActionKind) {
		dialog.openDialog('position-action-dialog');
		const url = `/portfolio/positions/${positionID}/${kind}`;
		await apply(await positionAction(positionActionURL(url, '', portfolio)));
	}
</script>

<dialog.Dialog id="position-action-dialog">
	<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
		{#if panel}
			<PositionActionPanel
				result={panel}
				onsubmit={async (form, method, url) => apply(await positionAction(url, method, form))}
				onrequest={async (method, url) => apply(await positionAction(url, method))}
			/>
		{:else}
			<div id="position-action-panel"></div>
		{/if}
	</dialog.Content>
</dialog.Dialog>
