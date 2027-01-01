<script lang="ts">
	// Names on the left, figures on the right, a hairline between.
	import Lock from '@lucide/svelte/icons/lock';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { FigureRow } from '../key-figures.js';

	let { rows }: { rows: (FigureRow & { href?: string })[] } = $props();
</script>

<dl class="figure-rows">
	{#each rows as row, i (i)}
		<div class:has-lock={row.locked}>
			<dt>{row.label}</dt>
			{#if row.locked}
				<dd>
					<a href="/settings/subscription" class="locked">
						<Lock class="size-3.5" aria-hidden="true" data-lucide="icon" />
						{t('Pro')}
					</a>
				</dd>
			{:else if row.href}
				<dd>
					<a href={row.href} class="link-tint" target="_blank" rel="noopener noreferrer"
						>{row.value}</a
					>
				</dd>
			{:else}
				<dd data-tone={row.tone}>{row.value}</dd>
			{/if}
		</div>
	{/each}
</dl>

<style>
	.figure-rows {
		margin: 0;
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
	}
	.figure-rows > div {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-2);
	}
	.figure-rows > div + div {
		border-top: 1px solid var(--border);
	}
	.figure-rows > div:last-child {
		padding-bottom: 0;
	}
	.figure-rows > .has-lock {
		align-items: center;
	}
	dt {
		color: var(--muted-foreground);
	}
	dd {
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	dd[data-tone='up'] {
		color: var(--color-gain);
	}
	dd[data-tone='down'] {
		color: var(--color-loss);
	}
	.locked {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		color: var(--color-tint);
	}
</style>
