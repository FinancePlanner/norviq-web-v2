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
		<div class="mt-4 overflow-x-auto">
			<!-- On a phone each leg is a small grid whose cells carry their column's name. -->
			<table
				class="w-full text-left text-sm max-sm:block sm:[&_:is(td,th):not(:last-child)]:pr-2 max-sm:[&_tbody]:block max-sm:[&_td]:p-0 max-sm:[&_td]:before:block max-sm:[&_td]:before:text-xs max-sm:[&_td]:before:text-muted-foreground max-sm:[&_td]:before:content-[attr(data-label)]"
			>
				<thead class="max-sm:sr-only"
					><tr class="border-b border-current/10"
						><th class="py-2">{t('Side')}</th><th>{t('Symbol')}</th><th>{t('Notional')}</th><th
							>{t('Lots')}</th
						><th>{t('Status')}</th></tr
					></thead
				>
				<tbody>
					{#each plan.legs as leg (leg.id)}
						<tr
							class="border-b border-current/5 max-sm:grid max-sm:grid-cols-2 max-sm:gap-2 max-sm:py-3"
							><td class="py-3" data-label={t('Side')}>{tLabel(leg.side)}</td><td
								data-label={t('Symbol')}>{leg.symbol}</td
							><td data-label={t('Notional')}>{money(leg.notional, locale())}</td><td
								data-label={t('Lots')}>{leg.lotIds.length}</td
							><td data-label={t('Status')}>{tLabel(leg.status)}</td></tr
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
