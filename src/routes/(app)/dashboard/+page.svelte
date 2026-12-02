<script lang="ts">
	// DS 2.0 P4.1 Today: one value hero, what needs you, spending, goals, the
	// market brief and the recent record. Tools, inbox, search and duplicate
	// links are gone (⌘K reaches them). The h1 is TodayHeader's greeting.
	import EmptyStateInline from '#lib/components/norviq/EmptyStateInline.svelte';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t } from '#lib/i18n/context.svelte.js';
	import GuidedStartCard from '#lib/features/auth-onboarding/guided-start/GuidedStartCard.svelte';
	import MarketBriefShell from '#lib/features/dashboard/market-brief/MarketBriefShell.svelte';
	import QuickExpenseModal from '#lib/features/dashboard/command-center/QuickExpenseModal.svelte';
	import FocusPanel from '#lib/features/dashboard/today/FocusPanel.svelte';
	import GoalsTile from '#lib/features/dashboard/today/GoalsTile.svelte';
	import SpendingTile from '#lib/features/dashboard/today/SpendingTile.svelte';
	import TodayHeader from '#lib/features/dashboard/today/TodayHeader.svelte';
	import TodayHero from '#lib/features/dashboard/today/TodayHero.svelte';

	let { data } = $props();
	const vm = $derived(data.vm);
</script>

<svelte:head>
	<title>Dashboard - Norviq</title>
	<meta name="keywords" content="Norviq dashboard" />
	<meta name="description" content="Your Norviq financial dashboard." />
</svelte:head>

<div class="app-page-content today-page">
	<GuidedStartCard vm={data.guidedStart} />
	<TodayHeader greeting={vm.greeting} summary={vm.summary} asOf={vm.hero.asOf} />

	<div class="today-grid">
		<div class="today-hero"><TodayHero hero={vm.hero} range={vm.range} /></div>
		<div class="today-focus">
			<FocusPanel focusInput={vm.focusInput} currency={vm.spending.currency} />
		</div>
		<div class="today-tiles">
			<SpendingTile vm={vm.spending} />
			<GoalsTile vm={vm.goals} />
			<MarketBriefShell src="/dashboard/market-brief" />
		</div>
		<div class="today-activity">
			<vigil.Section title={t('Recent activity')}>
				{#snippet action()}
					<a class="today-all-link" href="/dashboard/activity">{t('All activity →')}</a>
				{/snippet}
				{#if vm.activity.length === 0}
					<EmptyStateInline title={t('No activity yet')} />
				{:else}
					<ul class="today-activity-list">
						{#each vm.activity as item, i (i)}
							<li class="today-activity-row">
								<time class="today-activity-date">{item.timestamp}</time>
								<span class="today-activity-title">{item.title}</span>
								{#if item.hasAmount}
									<span class="today-activity-amount">{item.amount}</span>
								{/if}
								{#if item.badgeLabel}
									<span class="today-activity-domain">{item.badgeLabel}</span>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</vigil.Section>
		</div>
	</div>
	<QuickExpenseModal />
</div>

<style>
	/* Width (audit #24): the page drops the legacy overview-modern-page class,
	   whose 92rem rule Pulse still needs, and sets its own measure. */
	.today-page {
		max-width: 92rem;
		margin-inline: auto;
	}
	@media (min-width: 1800px) {
		.today-page {
			max-width: 104rem;
		}
	}
	.today-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
		margin-top: var(--space-6);
	}
	.today-tiles {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6);
	}
	@media (min-width: 1280px) {
		.today-grid {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		}
		/* Row 2: the tiles span both columns as a three-up sub-grid. */
		.today-tiles,
		.today-activity {
			grid-column: 1 / -1;
		}
		.today-tiles {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.today-activity-list {
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}
	.today-activity-row {
		display: grid;
		grid-template-columns: 7.5rem minmax(0, 1fr) auto auto;
		align-items: baseline;
		gap: var(--space-3);
		min-height: 2.75rem;
		border-top: 1px solid var(--hairline);
	}
	.today-activity-row:first-child {
		border-top: 0;
	}
	.today-activity-date,
	.today-activity-domain {
		color: var(--muted-foreground);
		font-size: 0.8125rem;
	}
	.today-activity-amount {
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.today-all-link {
		font-size: 0.875rem;
		font-weight: 600;
	}
	@media (max-width: 639px) {
		.today-activity-row {
			grid-template-columns: minmax(0, 1fr) auto;
		}
		.today-activity-date {
			grid-column: 1 / -1;
		}
	}
</style>
