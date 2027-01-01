<script lang="ts">
	// tax.ActionPlanPanel — swapped into #tax-workspace after POST /tax/action-plans or /tax/placement-plans.
	import { locale, t, tLabel } from '#lib/i18n/context.svelte.js';
	import { money } from '../helpers.js';
	import type { TaxActionPlanResponse } from '../types.js';

	let { plan }: { plan: TaxActionPlanResponse } = $props();
</script>

<section class="glass-card">
	<div class="flex items-start justify-between">
		<div>
			<h3 class="nq-panel-title">{t('Action plan')}</h3>
			<p class="mt-1 text-sm text-muted-foreground">
				{t('Accepted. Your next broker import marks the trades it can match.')}
			</p>
		</div>
		<span class="rounded-full border border-current/10 px-3 py-1 text-xs"
			>{tLabel(plan.status)}</span
		>
	</div>
	{#if plan.legs}
		<!-- Focusable so a keyboard can scroll it: a number is never broken to fit. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="mt-4 overflow-x-auto" tabindex="0" role="region" aria-label={t('Action plan')}>
			<table class="w-full text-left text-xs sm:text-sm [&_:is(td,th):not(:last-child)]:pr-2">
				<thead
					><tr class="border-b border-current/10"
						><th class="py-2">{t('Side')}</th><th>{t('Symbol')}</th><th>{t('Notional')}</th><th
							>{t('Lots')}</th
						><th>{t('Status')}</th></tr
					></thead
				>
				<tbody>
					{#each plan.legs as leg (leg.id)}
						<tr class="border-b border-current/5"
							><td class="py-3">{tLabel(leg.side)}</td><td>{leg.symbol}</td><td
								>{money(leg.notional, locale()).replace(/\s(?=\D+$)/, ' ')}</td
							><td>{leg.lotIds.length}</td><td>{tLabel(leg.status)}</td></tr
						>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
	{#if plan.rebalancingPlanIds && plan.rebalancingPlanIds.length > 0}
		<p class="mt-4 text-sm text-success">
			{t('Created %@ linked rebalancing draft(s).', plan.rebalancingPlanIds.length)}
		</p>
	{/if}
	<ol class="mt-4 space-y-3">
		{#each plan.steps as step (step.id)}
			<li class="rounded-lg border border-current/10 p-4">
				<p class="font-semibold">{step.order}. {tLabel(step.title)}</p>
				<p class="mt-1 text-sm text-muted-foreground">{tLabel(step.detail)}</p>
			</li>
		{/each}
	</ol>
	<p class="mt-4 text-sm text-muted-foreground">{tLabel(plan.disclaimer)}</p>
</section>
