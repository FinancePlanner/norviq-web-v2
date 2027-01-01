<script lang="ts">
	// The dialog of a holding's actions, on Holdings and on the stock page: `load`
	// opens it with the panel a request answers (GET /portfolio/positions/{id}/…).
	// The changes of the page go through it, because their answers can come late: with
	// their form closed, or another one open. Such an answer touches nothing on screen.
	// Once no form is open, what failed is told here and what was saved is loaded.
	import { onDestroy, untrack } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import { cn } from '#lib/utils.js';
	import { failureSentence, positionAction, type Change } from './client.js';
	import PositionActionPanel from './PositionActionPanel.svelte';
	import type { PositionActionResult } from './types.js';

	type Request = Parameters<typeof positionAction>;

	let {
		open = $bindable(false),
		blocked = false,
		holding = '',
		class: className = ''
	}: {
		open?: boolean;
		/** Another form of the page is open. */
		blocked?: boolean;
		/** The page's one holding: its forms go with it, what they have to tell stays. */
		holding?: string;
		class?: string;
	} = $props();

	let panel = $state<Exclude<PositionActionResult, { redirect: string } | { panel: 'add' }> | null>(
		null
	);
	/** New each time: what a panel remembers is of one opening. */
	let opening = $state.raw({});
	/** The dialog then holds this instead of a panel. */
	let error = $state('');

	/** That is why a change failed, which is to be read before it goes. */
	let telling = false;

	/** Why changes failed whose form was left, each to be told once. */
	let missed = $state.raw<string[]>([]);
	/** One of those was saved: the page does not show it yet. */
	let outdated = $state(false);
	// Opening the dialog is a new visit, and so is closing it: a form sent in another
	// visit was left.
	let visit = 0;
	let gone = false;
	onDestroy(() => (gone = true));

	$effect(() => {
		if (!open) visit++;
	});
	$effect(() => {
		if (open || blocked) return;
		if (outdated) {
			outdated = false;
			void invalidateAll();
		}
		if (missed.length > 0) {
			const [first, ...rest] = missed;
			missed = rest;
			show(first);
		}
	});

	$effect.pre(() => {
		void holding;
		untrack(() => {
			if (open && telling) return;
			panel = null;
			dialog.closeDialog('position-action-dialog');
		});
	});

	function show(message = '') {
		visit++;
		opening = {};
		panel = null;
		error = message;
		telling = message !== '';
		dialog.openDialog('position-action-dialog');
	}

	export async function load(url: string) {
		show();
		const asked = visit;
		const result = await positionAction(url);
		if (gone || asked !== visit) return;
		if (typeof result === 'string') error = "Couldn't load the form. Try again.";
		else await apply(result);
	}

	async function apply(result: PositionActionResult) {
		if ('redirect' in result) {
			dialog.closeDialog('position-action-dialog');
			// The next page could not tell what is still to be told.
			await (missed.length > 0 ? invalidateAll() : goto(result.redirect, { invalidateAll: true }));
		} else if (result.panel !== 'add') panel = result;
	}

	/**
	 * Sends a change and applies its answer, unless its form was `left` by then. It
	 * answers what the form has to say: why the change failed, else ''.
	 */
	export async function send(
		change: Change,
		request: Request,
		left: () => boolean,
		applyTo: (result: PositionActionResult) => Promise<void> | void = apply
	): Promise<string> {
		const result = await positionAction(...request);
		if (gone) return '';
		const failed = failureSentence(change, result);
		if (!left()) {
			// It loads the page itself: a second load would stop the way to the next one.
			if (typeof result !== 'string' && 'redirect' in result) outdated = false;
			if (typeof result !== 'string') await applyTo(result);
			return failed;
		}
		const reason = typeof result !== 'string' && 'form' in result ? result.form.error : failed;
		if (reason) missed = [...missed, reason];
		else outdated = true;
		return '';
	}

	/** Deletes a holding from its row, without a form of its own. */
	export async function remove(url: string) {
		const failed = await send(
			'delete',
			[url, 'DELETE'],
			() => open || blocked,
			(result) => {
				// Refused: the edit form, with the reason.
				if (!('redirect' in result)) show();
				return apply(result);
			}
		);
		if (failed) show(failed);
	}

	function submit(change: Change, ...request: Request) {
		const sent = visit;
		return send(change, request, () => sent !== visit);
	}
</script>

<dialog.Dialog id="position-action-dialog" bind:open>
	<dialog.Content class={cn('glass-card vigil-modal-panel border-0 sm:max-w-2xl', className)}>
		{#if error}
			<div class="pr-8"><FormErrorBanner message={error} /></div>
		{:else if panel}
			{#key opening}
				<PositionActionPanel
					result={panel}
					onsubmit={(change, form, method, url) => submit(change, url, method, form)}
					onrequest={(change, method, url) => submit(change, url, method)}
				/>
			{/key}
		{:else}
			<div id="position-action-panel"></div>
		{/if}
	</dialog.Content>
</dialog.Dialog>
