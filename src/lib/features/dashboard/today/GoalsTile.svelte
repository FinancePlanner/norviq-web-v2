<script lang="ts">
	// DS 2.0 P4.1: financial goals at a glance. The warning colour marks only a
	// goal that is behind plan (§7.11); everything else stays neutral.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { percent } from '../goals/view.js';
	import type { GoalsTileVM } from './types.js';

	let { vm }: { vm: GoalsTileVM } = $props();
</script>

<vigil.Section title={t('Goals')}>
	{#if vm.state === 'error'}
		<vigil.ErrorRetry message={t('Goals are unavailable right now.')} />
	{:else if vm.state === 'empty'}
		<p class="goals-empty">
			{t('No goals yet')} ·
			<a class="goals-link" href="/goals">{t('Set a goal')}</a>
		</p>
	{:else}
		<p class="goals-summary">{t('%d active, %d behind', vm.active, vm.behind)}</p>
		<ul class="goals-list">
			{#each vm.rows as row (row.id)}
				{@const behind = row.driftState === 'behind'}
				<li class={['goals-row', behind && 'goal-behind']}>
					<a class="goals-link" href="/goals/{row.id}">{row.title}</a>
					<span class="goals-percent">
						{#if behind}<span class="goals-flag">{t('Behind')}</span>{/if}
						{percent(row.fraction)}
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</vigil.Section>

<style>
	.goals-empty,
	.goals-summary {
		margin: var(--space-3) 0 0;
	}
	.goals-summary {
		font-weight: 600;
	}
	.goals-list {
		margin: var(--space-2) 0 0;
		padding: 0;
		list-style: none;
	}
	.goals-row {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: 2rem;
	}
	.goals-link {
		color: var(--foreground);
		text-decoration: none;
	}
	.goals-link:hover {
		text-decoration: underline;
	}
	.goals-empty .goals-link {
		color: var(--color-tint);
		text-decoration: underline;
	}
	.goals-percent {
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}
	.goal-behind .goals-percent,
	.goals-flag {
		color: var(--color-warning);
	}
	.goals-flag {
		margin-inline-end: var(--space-2);
		font-size: 0.8125rem;
	}
</style>
