<script lang="ts">
	// One line of names per pillar. The person's own categories can be deleted here.
	import { enhance } from '$app/forms';
	import { Icon } from '#lib/components/norviq/index.js';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { categoriesByPillar, type CategoryRowVM } from './vm.js';

	let { categories }: { categories: CategoryRowVM[] } = $props();

	const lines = $derived(categoriesByPillar(categories));
</script>

<dl class="category-lines text-subhead">
	{#each lines as line (line.pillar)}
		{@const colorVar = line.rows[0].colorVar}
		<div class={['min-w-0', colorVar === '' && 'category-all']}>
			<dt class="flex items-baseline gap-2 font-semibold">
				{#if colorVar}
					<span class="category-square" style={`background: var(${colorVar})`} aria-hidden="true"
					></span>
				{/if}
				<span class="category-name">{tLabel(line.pillar)}</span>
			</dt>
			<dd class="category-name mt-1 text-muted-foreground">
				{#each line.rows as item, i (item.id)}
					{#if i > 0},{' '}{/if}{#if item.canDelete}<span class="text-foreground">{item.name}</span>
						<form
							method="POST"
							action="?/deleteCategory"
							class="category-delete"
							use:enhance={withSpinner()}
							onsubmit={(e) => {
								if (!confirm(t('Delete this category?'))) e.preventDefault();
							}}
						>
							<input type="hidden" name="id" value={item.id} />
							<button type="submit" aria-label={t('Delete %@', item.name)}
								><Icon name="x" class="size-3.5" /></button
							>
						</form>{:else}{item.isDefault ? tLabel(item.name) : item.name}{/if}
				{/each}
			</dd>
		</div>
	{/each}
</dl>

<style>
	.category-lines {
		display: grid;
		gap: var(--space-4) var(--space-8);
		grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
	}
	.category-all {
		grid-column: 1 / -1;
	}
	.category-name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.category-square {
		width: 0.625rem;
		height: 0.625rem;
		flex: none;
		border-radius: 0.1875rem;
	}
	.category-delete {
		display: inline;
	}
	/* 24px wide with room around it on a phone, without making the line taller. */
	.category-delete button {
		display: inline-flex;
		width: 1.75rem;
		height: 1.75rem;
		align-items: center;
		justify-content: center;
		margin-block: -0.375rem;
		border-radius: var(--radius-sm);
		vertical-align: middle;
		cursor: pointer;
	}
	.category-delete button:hover {
		background: var(--accent);
		color: var(--foreground);
	}
	@media (max-width: 767px) {
		.category-delete button {
			width: 2.25rem;
			height: 2.25rem;
			margin-block: -0.5rem;
		}
	}
</style>
