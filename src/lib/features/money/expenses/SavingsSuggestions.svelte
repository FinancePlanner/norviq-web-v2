<script lang="ts">
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import RowAction from './RowAction.svelte';
	import type { PlannerViewModel } from './vm.js';

	let { vm }: { vm: PlannerViewModel } = $props();

	// A dismissed suggestion drops out at once; the next load leaves it out as well.
	let dismissed = $state<string[]>([]);
</script>

<section>
	<vigil.PanelHeader title={t('Suggestions')} />
	{#if vm.suggestionsError}
		<p class="text-subhead text-[var(--color-danger)]">{tLabel(vm.suggestionsError)}</p>
	{:else if vm.suggestionsRefused}
		<p class="text-subhead text-muted-foreground">{t('There are none without a report.')}</p>
	{:else if vm.suggestions.length === 0}
		<p class="text-subhead text-muted-foreground">
			{t('Suggestions appear once you record expenses.')}
		</p>
	{:else}
		<ul>
			{#each vm.suggestions.filter((s) => !dismissed.includes(s.id)) as item (item.id)}
				<li
					id={'suggestion-' + item.id}
					class="flex items-start justify-between gap-3 border-t border-border py-3 text-subhead"
				>
					<div class="min-w-0 flex-1">
						<p class="font-semibold">{item.title}</p>
						<p class="text-muted-foreground">{tLabel(item.message)}</p>
						{#if Math.abs(item.savingsValue) >= 0.005}
							<p class="mt-1 text-footnote font-semibold text-muted-foreground tabular-nums">
								{t('Potential savings: %@', item.savings)}
							</p>
						{/if}
					</div>
					<form
						method="POST"
						action="?/dismissSuggestion"
						class="contents"
						use:enhance={() =>
							async ({ result }) => {
								if (result.type === 'success') dismissed = [...dismissed, item.id];
							}}
					>
						<input type="hidden" name="id" value={item.id} />
						<RowAction type="submit" aria-label={t('Dismiss suggestion')}>{t('Dismiss')}</RowAction>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>
