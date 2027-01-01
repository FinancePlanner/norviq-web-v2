<script lang="ts">
	// A printed change with its arrow and what it is measured from: direction by
	// sign, arrow and words, never by colour alone. An unknown one is a dash alone.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { ChangeVM } from '../figures.js';

	let { change, basis = '' }: { change: ChangeVM | null; basis?: string } = $props();

	const unsigned = $derived((change?.text ?? '').replace(/[+−]/g, ''));
	const spoken = $derived(
		change?.direction === 'up'
			? t('up %@', unsigned)
			: change?.direction === 'down'
				? t('down %@', unsigned)
				: t('unchanged')
	);
</script>

{#if change}
	<span class="change tabular-nums" data-direction={change.direction}>
		{#if change.direction !== 'flat'}
			<span class="arrow" aria-hidden="true">{change.direction === 'up' ? '▲' : '▼'}</span>
		{/if}
		<span class="sr-only">{spoken}</span>
		<span aria-hidden="true">{change.text}</span>
	</span>
	{#if basis}<span class="text-muted-foreground">{basis}</span>{/if}
{:else}
	<vigil.MoneyText value={null} currency={null} />
{/if}

<style>
	.change {
		font-weight: 500;
		white-space: nowrap;
	}
	.change[data-direction='up'] {
		color: var(--color-gain);
	}
	.change[data-direction='down'] {
		color: var(--color-loss);
	}
</style>
