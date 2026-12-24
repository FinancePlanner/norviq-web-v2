<script lang="ts">
	// DS 2.0 P4.1: "Your focus today". Rendered on the client only, because the
	// dismissals live in this device's storage; the server would otherwise paint
	// an item that then vanishes. Until mount a skeleton holds the space.
	import { onMount } from 'svelte';
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { dismissFocus, readDismissed } from './focus-dismissals.js';
	import { focusText } from './focus-copy.js';
	import { focusItems, type FocusInput, type FocusItem } from './focus.js';

	/** currency: the spending tile's (budget) currency, used for the budget item's amounts. */
	let { focusInput, currency = null }: { focusInput: FocusInput; currency?: string | null } =
		$props();

	let mounted = $state(false);
	// Bumped on dismiss so the derived list re-reads storage.
	let dismissals = $state(0);

	// The browser's local calendar date, not the server's UTC one.
	function localToday(): string {
		const d = new Date();
		const pad = (n: number) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
	}

	onMount(() => {
		mounted = true;
	});

	// Null until mount (skeleton); then follows focusInput and the dismissals.
	const items = $derived.by((): FocusItem[] | null => {
		if (!mounted) return null;
		void dismissals;
		return focusItems(focusInput, localToday(), readDismissed());
	});

	function dismiss(key: string) {
		dismissFocus(key);
		dismissals++;
	}
</script>

{#if items === null}
	<div class="focus-skeleton" data-focus-skeleton aria-hidden="true"></div>
{:else if items.length > 0}
	<section class="focus-panel" aria-labelledby="focus-heading">
		<h2 id="focus-heading" class="focus-title">
			{t('Your focus today')}
			<span class="focus-count" data-testid="focus-count">{items.length}</span>
		</h2>
		<ul class="focus-list">
			{#each items as item (item.key)}
				{@const copy = focusText(item, t, locale(), currency)}
				<li class="focus-row">
					<a class="focus-link" href={copy.href}>{tLabel(copy.text)}</a>
					<button
						type="button"
						class="focus-dismiss"
						aria-label={t('Dismiss: %s', copy.text)}
						onclick={() => dismiss(item.key)}
					>
						<span aria-hidden="true">×</span>
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.focus-skeleton {
		min-height: 9rem;
		border-radius: var(--radius-lg, 0.75rem);
		background: var(--color-surface);
		opacity: 0.5;
	}
	.focus-panel {
		border-top: 1px solid var(--hairline);
		padding-top: var(--space-6);
	}
	.focus-title {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
	}
	.focus-count {
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--muted-foreground);
	}
	.focus-list {
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.focus-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: 2.75rem;
		border-top: 1px solid var(--hairline);
	}
	.focus-row:first-child {
		border-top: 0;
	}
	.focus-link {
		flex: 1;
		padding-block: var(--space-2);
		color: var(--foreground);
		text-decoration: none;
	}
	.focus-link:hover {
		text-decoration: underline;
	}
	.focus-dismiss {
		display: inline-grid;
		place-items: center;
		min-width: 1.5rem;
		min-height: 1.5rem;
		border: 0;
		border-radius: 0.375rem;
		background: transparent;
		color: var(--muted-foreground);
		font-size: 1.25rem;
		line-height: 1;
		cursor: pointer;
	}
	.focus-dismiss:hover {
		color: var(--foreground);
	}
</style>
