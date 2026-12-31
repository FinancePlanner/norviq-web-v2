<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import { FormErrorBanner } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import GoalForm from '#lib/features/dashboard/goals/components/GoalForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	/** The answers that the form shows itself. Each is added before it becomes `form`. */
	const beside = new WeakSet<object>();
	const isDebt = $derived(data.kind === 'debt');
	const start = $derived.by(() => {
		if (data.kind === 'debt') return { kind: 'debt' as const };
		if (data.kind === 'goal') return {};
		return {
			name: t('Emergency fund'),
			goalType: 'emergency_fund',
			price: data.emergencyPrice,
			priceHint: data.emergencyPrice === null ? '' : t('Three months of what you spend.')
		};
	});
</script>

<svelte:head>
	<title>{isDebt ? t('Add a debt - Norviq') : t('New goal - Norviq')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

{#snippet addDebt()}
	<a class="debt" href="/goals/new?kind=debt">{t('Add a debt')}</a>
{/snippet}

<vigil.DocumentPage
	pageClass="new-goal"
	backHref="/goals"
	backLabel={t('Goals')}
	title={isDebt ? t('Add a debt') : t('New goal')}
>
	{#if form && !beside.has(form)}<FormErrorBanner message={form.problem} />{/if}
	<vigil.Section
		title={isDebt ? t('What do you owe?') : t('What will it cost, and when?')}
		action={data.kind === 'goal' ? addDebt : undefined}
	>
		<p>
			{isDebt
				? t('Norviq adds the interest, so the date is realistic.')
				: t('A guess is fine. You can change it any time.')}
		</p>
		{#key data.kind}
			<GoalForm
				{start}
				currency={data.currency}
				currencies={data.currencies}
				portfolios={data.portfolios}
				today={data.today}
				parkedLimit={data.parkedLimit}
				action="?/create"
				submitLabel={isDebt ? t('Add this debt') : t('Add this goal')}
				onanswer={(answer) => beside.add(answer)}
			/>
		{/key}
	</vigil.Section>
</vigil.DocumentPage>

<style>
	p {
		margin: var(--space-1) 0 var(--space-6);
		color: var(--muted-foreground);
		font-size: var(--text-subhead);
	}
	:global(.new-goal .vigil-settings-back) {
		min-height: 2.75rem;
	}
	.debt {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		font-size: var(--text-subhead);
		font-weight: 600;
		text-decoration: underline;
	}
</style>
