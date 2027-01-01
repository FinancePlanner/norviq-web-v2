<script lang="ts" module>
	export type PositionActionKind = 'edit' | 'sell' | 'alert';
</script>

<script lang="ts">
	// What can be done with the holding. On a phone the trigger is three dots.
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ActionMenu from '#lib/features/portfolio/holdings/ActionMenu.svelte';
	import { NativeButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';

	let { isPro, onaction }: { isPro: boolean; onaction: (kind: PositionActionKind) => void } =
		$props();

	const items: { kind: PositionActionKind; label: string }[] = [
		{ kind: 'edit', label: 'Edit' },
		{ kind: 'sell', label: 'Sell' },
		{ kind: 'alert', label: 'Price alert' }
	];
</script>

<ActionMenu label={t('Manage position')} class="stock-manage">
	{#snippet trigger()}
		<Ellipsis class="size-5 sm:hidden" aria-hidden="true" data-lucide="icon" />
		<span class="hidden sm:inline">{t('Manage position')}</span>
	{/snippet}
	{#snippet children(close)}
		{#each items as { kind, label } (kind)}
			<NativeButton
				class="holdings-menu-item"
				onclick={() => {
					close();
					onaction(kind);
				}}
			>
				{t(label)}
				{#if kind === 'alert' && !isPro}<span class="stock-pro-badge">{t('Pro')}</span>{/if}
			</NativeButton>
		{/each}
	{/snippet}
</ActionMenu>
