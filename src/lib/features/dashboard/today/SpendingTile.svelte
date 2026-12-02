<script lang="ts">
	// DS 2.0 P4.1: this month's spending against the budget. Spending has no
	// good or bad direction, so the bar uses the neutral series colour (§5.5.5).
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { money } from '#lib/money.js';
	import { monthName } from './focus-copy.js';
	import type { SpendingVM } from './types.js';

	let { vm }: { vm: SpendingVM } = $props();

	const over = $derived(vm.remaining < 0);
	const pct = $derived(
		vm.planned > 0 ? Math.min(100, Math.max(0, Math.round((vm.spent / vm.planned) * 100))) : 0
	);
	const m = (v: number) => money(v, vm.currency, locale());
</script>

<vigil.Section title={t('Spending this month')}>
	{#if vm.state === 'error'}
		<vigil.ErrorRetry message={t('Spending is unavailable right now.')} />
	{:else if vm.state === 'no-budget'}
		<p class="mt-3">
			<a class="spending-link" href="/expenses">
				{t('Set your %s budget', monthName(vm.month, locale()))}
			</a>
		</p>
	{:else}
		<p class="spending-figures">{t('%s of %s', m(vm.spent), m(vm.planned))}</p>
		<div
			class="spending-bar"
			role="progressbar"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={pct}
			aria-label={t('Spent this month')}
		>
			<span class="spending-fill" style:width={`${pct}%`}></span>
		</div>
		<p class="spending-left">
			{#if over}{t('%s over', m(-vm.remaining))}{:else}{t('%s left', m(vm.remaining))}{/if}
		</p>
		{#if !over && vm.dailyAllowance !== null}
			<p class="spending-pace">
				{vm.daysLeft === 1 ? t('1 day') : t('%d days', vm.daysLeft)} · {t(
					'%s/day',
					m(vm.dailyAllowance)
				)}
			</p>
		{/if}
	{/if}
</vigil.Section>

<style>
	.spending-figures {
		margin: var(--space-3) 0 var(--space-2);
		font-size: 1.125rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.spending-bar {
		height: 0.5rem;
		border-radius: 999px;
		background: var(--color-surface);
		overflow: hidden;
	}
	.spending-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		/* viz.series.primary: Platinum on dark, Navy on light */
		background: var(--foreground);
	}
	.spending-left,
	.spending-pace {
		margin: var(--space-2) 0 0;
		font-variant-numeric: tabular-nums;
	}
	.spending-pace {
		color: var(--muted-foreground);
		font-size: 0.875rem;
	}
	.spending-link {
		color: var(--color-tint);
		text-decoration: underline;
	}
</style>
