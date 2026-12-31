<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import { submitPlan } from '../plan-form.js';
	import type { MoneyPlanParkedGoal } from '../plan-types.js';

	let { goals, submit = submitPlan }: { goals: MoneyPlanParkedGoal[]; submit?: SubmitFunction } =
		$props();

	const id = $props.id();
</script>

<div class="parked">
	<h3 {id}>{t('Parked')}</h3>
	<p>{t('Parked goals cost nothing until you make them active.')}</p>
	<ul aria-labelledby={id}>
		{#each goals as goal (goal.id)}
			<li>
				<a href="/goals/{goal.id}">{goal.name}</a>
				<form method="POST" action="?/status" use:enhance={submit}>
					<input type="hidden" name="goalId" value={goal.id} />
					<input type="hidden" name="status" value="active" />
					<NorviqButton
						kind="secondary"
						submit
						class="min-h-11"
						aria-label="{t('Make active')}: {goal.name}">{t('Make active')}</NorviqButton
					>
				</form>
			</li>
		{/each}
	</ul>
</div>

<style>
	.parked {
		padding-top: var(--space-4);
	}
	h3 {
		margin: 0;
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	p {
		margin: 0.125rem 0 var(--space-2);
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
		column-gap: var(--space-8);
		margin: 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		padding-block: var(--space-1);
		border-bottom: 1px solid var(--hairline);
	}
	a {
		display: inline-flex;
		align-items: center;
		min-width: 0;
		min-height: 2.75rem;
		overflow-wrap: anywhere;
		font-size: var(--text-subhead);
	}
	a:hover {
		text-decoration: underline;
	}
	form {
		flex-shrink: 0;
	}
</style>
