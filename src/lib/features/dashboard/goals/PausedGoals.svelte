<script lang="ts">
	// Paused goals: out of the totals and the plan, kept here so they can come back.
	import { enhance } from '$app/forms';
	import { CheckboxField, NativeButton, withSpinner } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { GoalPlan } from './types.js';
	import { money } from './view.js';

	let { goals }: { goals: GoalPlan[] } = $props();
</script>

<form class="mt-8" method="POST" action="?/bulk" use:enhance={withSpinner()}>
	<div class="mb-3 flex items-center justify-between">
		<h2 class="text-lg font-semibold">{t('Paused goals')}</h2>
		<NativeButton type="submit" class="btn-secondary text-sm" name="status" value="active"
			>{t('Activate selected')}</NativeButton
		>
	</div>
	<div class="grid gap-4 lg:grid-cols-2">
		{#each goals as goal (goal.id)}
			<label class="glass-card flex items-start gap-4 p-5">
				<CheckboxField
					id={'paused-goal-' + goal.id}
					name="goalId"
					value={goal.id}
					aria-label={t('Select %@', goal.name)}
				/>
				<span class="min-w-0 flex-1">
					<span class="block font-semibold">{goal.name}</span>
					<span class="mt-1 flex justify-between gap-4 text-sm text-muted-foreground">
						<span>{money(goal.targetAmount, goal.baseCurrency)}</span>
						<span>{t('Target %@', goal.targetDate)}</span>
					</span>
				</span>
			</label>
		{/each}
	</div>
</form>
