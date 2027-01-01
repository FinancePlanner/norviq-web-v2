<script lang="ts">
	// What the first step came to, in the user's own numbers, and the way out.
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import { NEXT_PATHS, type NextThing } from '#lib/features/auth-onboarding/onboarding/flow.js';
	import { countScreens } from '#lib/features/auth-onboarding/onboarding/count-screens.svelte.js';
	import StepFrame from '#lib/features/auth-onboarding/onboarding/StepFrame.svelte';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { exactMoney } from '#lib/money.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	countScreens(() => 'result');

	const title = $derived(
		data.kind === 'budget'
			? data.budget
				? t('Your budget is set.')
				: t('You already have a budget for this month.')
			: data.kind === ''
				? t("You're ready")
				: data.holdings
					? t('Your portfolio is started.')
					: t('Your holdings are saved.')
	);
	const nextText: Record<NextThing, { label: string; hint: string }> = {
		goal: { label: t('Set a goal'), hint: t('Say what you are saving for') },
		budget: { label: t('Set a budget'), hint: t('Enter your monthly take-home pay') },
		holding: { label: t('Add a holding'), hint: t('One stock or ETF you own') }
	};
</script>

<svelte:head><title>{title} - Norviq</title></svelte:head>

{#snippet figure(label: string, amount: string, rest: string, note: string)}
	<div class="figure">
		{#if label}<p>{label}</p>{/if}
		<p class="amount"><strong>{amount}</strong> <span>{rest}</span></p>
		<p>{note}</p>
	</div>
{/snippet}

<StepFrame
	{title}
	lead={data.kind ? '' : t('Open the dashboard to see your portfolio, spending and goals.')}
	part={4}
>
	{#if data.holdings}
		{@const { paid, count } = data.holdings}
		{#if paid}
			{@render figure(
				t('You put in'),
				exactMoney(paid.cost, paid.currency, locale()),
				count === 1 ? t('across 1 holding') : t('across %@ holdings', count),
				t('That is what you paid. Today’s value appears once prices have loaded.')
			)}
		{:else if count === 1}
			{@render figure('', t('1 holding'), '', t('It is in your portfolio.'))}
		{:else}
			{@render figure('', t('%d holdings', count), '', t('They are in your portfolio.'))}
		{/if}
	{:else if data.budget}
		{@const { pay, fun, fundamentals, futureYou, others, currency } = data.budget}
		{@const cash = (value: number) => exactMoney(value, currency, locale())}
		{@render figure(
			fun > 0 ? t('For fun this month') : t('Take-home pay, a month'),
			cash(fun > 0 ? fun : pay),
			fun > 0 ? t('of %@', cash(pay)) : '',
			others
				? t('Record a spend and Norviq counts it against your budget.')
				: t(
						'Fundamentals get %@ and Future you gets %@. Record a spend and Norviq counts it against these.',
						cash(fundamentals),
						cash(futureYou)
					)
		)}
	{/if}
	<form method="POST" action="/onboarding/complete">
		<SubmitButton class="min-h-12">{data.waits ? t('Continue') : t('Go to Today')}</SubmitButton>
		{#if !data.waits}
			<section>
				<h2>{t('Next, if you like')}</h2>
				<ul>
					{#each data.next as thing (thing)}
						<li>
							<button name="to" value={NEXT_PATHS[thing]}>
								<span>
									<span>{nextText[thing].label}</span>
									<small>{nextText[thing].hint}</small>
								</span>
								<ChevronRight class="size-5" aria-hidden="true" />
							</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</form>
</StepFrame>

<style>
	p {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
	}
	.amount {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-2);
		margin-block: var(--space-1) var(--space-2);
		color: var(--foreground);
		font-size: var(--text-body);
		font-variant-numeric: tabular-nums;
	}
	strong {
		font-size: 2.5rem;
		font-weight: 600;
		line-height: 2.75rem;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	form {
		display: grid;
		gap: 1.25rem;
	}
	h2 {
		margin: 0 0 var(--space-3);
		font-size: var(--text-body);
		font-weight: 600;
	}
	ul {
		margin: 0;
		padding: 0;
		border: 1px solid var(--border);
		border-radius: var(--radius-control);
		background: var(--color-card-bg);
		overflow: hidden;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li + li::before {
		display: block;
		margin-inline: var(--space-4);
		border-top: 1px solid var(--border);
		content: '';
	}
	button[name] {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		width: 100%;
		min-height: 3.75rem;
		padding: var(--space-3) var(--space-4);
		font-size: var(--text-body);
		font-weight: 600;
		text-align: start;
	}
	button[name]:hover {
		background: color-mix(in srgb, var(--foreground) 4%, transparent);
	}
	button[name]:focus-visible {
		outline-offset: -2px;
	}
	button[name] > :global(svg) {
		flex: none;
		color: var(--color-tint);
	}
	small {
		display: block;
		margin-top: 0.125rem;
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
		font-weight: 400;
	}
</style>
