<script lang="ts">
	// The plan as a spreadsheet: a download, or a mail to the address of the account. A <details>,
	// so it works without JavaScript too.
	import { enhance } from '$app/forms';
	import { buttonClass } from '#lib/components/norviq/tui/Button.svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { createSender } from '../sender.svelte.js';

	interface Props {
		/** A file was asked for: what the page said before is over. */
		onstart: () => void;
		/** An answer that may be shown here. */
		onanswer: (answer: object) => void;
	}
	let { onstart, onanswer }: Props = $props();

	let menu: HTMLDetailsElement | undefined;
	let summary: HTMLElement | undefined;
	const sender = createSender(
		(answer) => onanswer(answer),
		'Could not check that the file is sent. Look at your email before you try again.'
	);

	function close() {
		if (!menu?.open) return;
		// A hidden element cannot keep the focus.
		if (menu.contains(document.activeElement)) summary?.focus();
		menu.open = false;
	}
	const send = sender.submit({
		settled() {
			// SvelteKit just took the focus away. It stays where the reader has moved it since.
			if (document.activeElement === document.body) summary?.focus();
			close();
		}
	});
	// The menu may be closed by now, and the page leaves it to the menu to say this.
	$effect(() => {
		if (sender.problem && menu) menu.open = true;
	});
</script>

<svelte:document
	onkeydown={({ key }) => key === 'Escape' && close()}
	onclick={({ target }) => {
		if (menu?.open && !menu.contains(target as Node)) menu.open = false;
	}}
/>

<details
	bind:this={menu}
	ontoggle={() => {
		if (!menu?.open && !sender.busy) sender.clear();
	}}
>
	<summary
		bind:this={summary}
		class={buttonClass('secondary', 'default', false, 'min-h-11')}
		data-nq-btn="secondary">{t('Get it in Excel')}</summary
	>
	<div class="panel">
		<a
			href="/goals/workbook.xlsx"
			data-sveltekit-reload
			data-sveltekit-preload-data="off"
			onclick={() => {
				onstart();
				close();
			}}>{t('Download')}</a
		>
		<form method="POST" action="?/emailWorkbook" onsubmit={onstart} use:enhance={send}>
			<button type="submit" aria-disabled={sender.busy}
				>{sender.busy ? t('Sending…') : t('Email it to me')}</button
			>
		</form>
		{#if sender.problem}<p role="alert">{tLabel(sender.problem)}</p>{/if}
	</div>
</details>

<style>
	details {
		position: relative;
	}
	summary {
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	.panel {
		position: absolute;
		z-index: 20;
		/* On a phone the buttons stand at the start of the page, else at its end. */
		inset-inline-start: 0;
		display: grid;
		width: max-content;
		min-width: 100%;
		max-width: min(18rem, calc(100vw - 2rem));
		margin-top: var(--space-1);
		padding: var(--space-1);
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
		background: var(--color-elevated-card);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.16);
		font-size: var(--text-subhead);
	}
	@media (width >= 40rem) {
		.panel {
			inset-inline: auto 0;
		}
	}
	a,
	button {
		display: flex;
		align-items: center;
		width: 100%;
		min-height: 2.75rem;
		padding-inline: var(--space-3);
		border-radius: var(--radius-sm);
		text-align: start;
		cursor: pointer;
	}
	a:hover,
	button:hover {
		background: var(--color-tint-soft);
	}
	button[aria-disabled='true'] {
		color: var(--muted-foreground);
		cursor: default;
	}
	p {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		color: var(--color-loss);
		font-size: var(--text-footnote);
	}
</style>
