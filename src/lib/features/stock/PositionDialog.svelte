<script lang="ts" module>
	export type PositionActionKind = 'edit' | 'sell' | 'alert';
</script>

<script lang="ts">
	// The dialog of the holding's actions: the panels of the Holdings page
	// (GET /portfolio/positions/{id}/edit|sell|alert), by way of `run`. One dialog
	// is for one holding: the page makes a new one for the next.
	import { onDestroy } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import PositionActionPanel from '#lib/features/portfolio/holdings/PositionActionPanel.svelte';
	import {
		failureSentence,
		positionAction,
		positionActionURL,
		type Change
	} from '#lib/features/portfolio/holdings/client.js';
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
	/** What failed after its form was left: told once no form is open. */
	let missed = $state('');
	let open = $state(false);
	// The form on screen. Opening another one is the next visit, and so is closing: an
	// answer for a visit before touches nothing that is on screen now.
	let visit = 0;
	let gone = false;
	onDestroy(() => (gone = true));

	$effect(() => {
		if (open) return;
		visit++;
		if (missed) show(missed);
	});

	function show(message = '') {
		visit++;
		panel = null;
		error = message;
		missed = '';
		dialog.openDialog('position-action-dialog');
	}

	export async function run(kind: PositionActionKind) {
		show();
		const asked = visit;
		const url = `/portfolio/positions/${positionID}/${kind}`;
		const result = await positionAction(positionActionURL(url, '', portfolio));
		if (gone || asked !== visit) return;
		if (typeof result === 'string') error = "Couldn't load the form. Try again.";
		else await apply(result);
	}

	async function apply(result: PositionActionResult) {
		if ('redirect' in result) {
			// What an earlier form has to say comes first: Holdings could not say it.
			const stay = missed !== '';
			dialog.closeDialog('position-action-dialog');
			await (stay ? invalidateAll() : goto(result.redirect, { invalidateAll: true }));
		} else if (result.panel !== 'add') panel = result;
	}

	/** Sends a form of the panel. When that fails, it answers what the panel has to say. */
	async function submit(change: Change, ...request: Parameters<typeof positionAction>) {
		const sent = visit;
		const result = await positionAction(...request);
		if (gone) return '';
		const failed = failureSentence(change, result);
		if (sent === visit) {
			if (typeof result !== 'string') await apply(result);
			return failed;
		}
		// Its form was left: the reason waits, and what was saved is only loaded.
		const reason = typeof result !== 'string' && 'form' in result ? result.form.error : failed;
		if (reason) missed = reason;
		else await invalidateAll();
		return '';
	}
</script>

<dialog.Dialog id="position-action-dialog" bind:open>
	<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-2xl md:p-8">
		{#if error}
			<div class="pr-8"><FormErrorBanner message={error} /></div>
		{:else if panel}
			<PositionActionPanel
				result={panel}
				onsubmit={(change, form, method, url) => submit(change, url, method, form)}
				onrequest={(change, method, url) => submit(change, url, method)}
			/>
		{:else}
			<div id="position-action-panel"></div>
		{/if}
	</dialog.Content>
</dialog.Dialog>
