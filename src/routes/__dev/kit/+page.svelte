<script lang="ts">
	// DEV ONLY: every Norviq kit component, for checking markup/CSS parity in
	// light and dark (use the Appearance toggle at the top).
	import Plus from '@lucide/svelte/icons/plus';
	import Share2 from '@lucide/svelte/icons/share-2';
	import Wallet from '@lucide/svelte/icons/wallet';
	import * as card from '#lib/components/norviq/tui/card/index.js';
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import * as table from '#lib/components/norviq/tui/table/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import * as intelligence from '#lib/components/norviq/vigil/intelligence.js';
	import {
		AIConsentCard,
		AuthBrandPanel,
		AuthMobileBrand,
		Badge,
		BrandLogo,
		BrandMark,
		buildSentimentBadge,
		buildShareLinks,
		CardHeader,
		ChartPlaceholder,
		CheckboxField,
		CollapsibleSection,
		CongressTrades,
		ConnectAgentPill,
		CopyButton,
		CSVImportFormatHint,
		EmptyState,
		EmptyStateInline,
		Field,
		FormErrorBanner,
		GhostButton,
		GoogleLogoIcon,
		Icon,
		IconButton,
		InsiderActivity,
		InstitutionalOwnership,
		ListSkeleton,
		MCPStateBadge,
		NativeButton,
		NativeSelect,
		NewsHeadlineList,
		PasswordField,
		PilotFollowingBanner,
		PinesModalShell,
		PinesSearchField,
		PrimaryButton,
		ProGatePage,
		ProGateWrap,
		SecondaryButton,
		SecondarySubmitButton,
		SectionCard,
		SegmentedControl,
		SelectField,
		SentimentBadge,
		ShareBar,
		SkeletonBlock,
		StatPill,
		StoreBadges,
		SubmitButton,
		SwitchField,
		TechnicalsStrip,
		TextareaField,
		ThemeToggle,
		ThemeToggleCompact,
		ToastBanner,
		VaultTextField,
		VigFull,
		VigMark,
		WatchlistCSVImportFormatHint,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import StreamedModule from './StreamedModule.svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import TodayHero from '#lib/features/dashboard/today/TodayHero.svelte';
	import TodayHeader from '#lib/features/dashboard/today/TodayHeader.svelte';
	import FocusPanel from '#lib/features/dashboard/today/FocusPanel.svelte';
	import SpendingTile from '#lib/features/dashboard/today/SpendingTile.svelte';
	import GoalsTile from '#lib/features/dashboard/today/GoalsTile.svelte';
	import type { HeroVM } from '#lib/features/dashboard/today/types.js';
	import { PORTFOLIO_RANGES, parseRange, type RangeKey } from '#lib/ranges.js';
	import type { DataMeta } from '#lib/data-meta.js';
	import { animateValue, flashOnChange, pageMotion, reveal, staggerOnMount } from '#lib/motion.js';

	let email = $state('');
	let pick = $state<string | undefined>();
	let agree = $state(true);
	let notify = $state(false);
	let notes = $state('');
	let dialogOpen = $state(false);
	let pinesOpen = $state(false);
	let loading = $state(false);
	let price = $state(1234.56);
	let searchQ = $state('');
	// Synthetic Today hero VMs, one per HeroVM.state (plus stale).
	const synthPoints = [
		{ date: '2026-11-03', value: 100000 },
		{ date: '2026-11-17', value: 104500 },
		{ date: '2026-12-01', value: 110000 }
	];
	const heroBase: HeroVM = {
		label: 'Portfolio value',
		state: 'ok',
		total: { value: 110000, currency: 'EUR' },
		subtotals: [],
		delta: { fraction: 0.1, amount: 10000, basis: 'over 1 month' },
		points: synthPoints,
		asOf: '2026-12-01',
		stale: false,
		chartSummary: 'Portfolio up 10.0% over 1 month',
		note: null
	};
	const heroStates: { name: string; vm: HeroVM }[] = [
		{ name: 'ok', vm: heroBase },
		{
			name: 'sparse',
			vm: { ...heroBase, state: 'sparse', delta: null, points: synthPoints.slice(0, 2) }
		},
		{
			name: 'stale',
			vm: { ...heroBase, delta: null, points: [], stale: true, asOf: '2026-12-02' }
		},
		{
			name: 'empty',
			vm: { ...heroBase, state: 'empty', delta: null, points: [], chartSummary: null }
		},
		{
			name: 'error',
			vm: { ...heroBase, state: 'error', total: null, delta: null, points: [], asOf: null }
		},
		{
			name: 'mixed',
			vm: {
				...heroBase,
				state: 'mixed',
				total: null,
				delta: null,
				points: [],
				subtotals: [
					{ value: 61210.4, currency: 'EUR' },
					{ value: 37630.22, currency: 'USD' }
				]
			}
		}
	];

	let heroEl = $state<HTMLParagraphElement | null>(null);

	// DS 2.0 RangeControl: the links really navigate, so the active range is read back from the URL.
	const ASSET_RANGES: readonly RangeKey[] = ['1W', '1M', '3M', 'YTD', '1Y', 'ALL'];
	const portfolioRange = $derived(
		parseRange(page.url.searchParams.get('range'), PORTFOLIO_RANGES, '1M')
	);
	const kitNow = new Date('2026-11-25T12:00:00Z');
	const asOfFresh = '2026-11-24';
	const assetRange = $derived(parseRange(page.url.searchParams.get('tf'), ASSET_RANGES, '1Y'));

	// Intelligence module: invented names and round figures only.
	const sampleMeta: DataMeta = {
		source: 'Sample source',
		asOf: '2026-09-30',
		updatedAt: '2026-10-01T06:00:00Z',
		cadence: 'quarterly',
		stale: false
	};
	const sampleMetrics: intelligence.ModuleMetric[] = [
		{ label: 'Sample holders', value: '1,000', delta: 0.02, basis: 'since last quarter' },
		{ label: 'Sample shares', value: '200 M', delta: -0.01, basis: 'since last quarter' },
		{ label: 'Largest ten', value: '30%', delta: 0, basis: 'since last quarter' },
		{ label: 'New holders', value: '50', caption: 'this quarter' }
	];
	const sampleHolders = [
		{ name: 'Sample Fund A', added: 0.04, reduced: -0.06 },
		{ name: 'Sample Fund B', added: 0.03, reduced: -0.05 },
		{ name: 'Sample Fund C', added: 0.02, reduced: -0.04 }
	];
	const sampleTabs = [
		{ label: 'Added', path: '/__dev/kit?kit_list=added' },
		{ label: 'Reduced', path: '/__dev/kit?kit_list=reduced' }
	];
	const sampleList = $derived(
		page.url.searchParams.get('kit_list') === 'reduced' ? 'reduced' : 'added'
	);
	let sampleFiltered = $state(true);
	// Fails again after a moment, to show the pending button.
	const sampleRetry = () =>
		new Promise((resolve) => {
			setTimeout(resolve, 1500);
		});

	// Streamed data. The second tab fails until Try again is pressed once.
	const streamTabs = [
		{ label: 'Added', path: '/__dev/kit?kit_stream=added' },
		{ label: 'Reduced', path: '/__dev/kit?kit_stream=reduced' }
	];
	const streamList = $derived(
		page.url.searchParams.get('kit_stream') === 'reduced' ? 'reduced' : 'added'
	);
	let streamTurn = $state(0);
	const loadSample = async (list: 'added' | 'reduced', turn: number) => {
		await sampleRetry();
		if (list === 'reduced' && turn === 0) throw new Error('sample failure');
		return sampleHolders.map((holder) => ({ name: holder.name, change: holder[list] }));
	};
	const streamed = $derived(loadSample(streamList, streamTurn));
	const reloadStream = () => {
		streamTurn += 1;
		return Promise.allSettled([streamed]);
	};

	const options = [
		{ value: 'house', label: 'Home' },
		{ value: 'growth', label: 'Growth', selected: true },
		{ value: 'future', label: 'Future you', disabled: true }
	];

	const links = buildShareLinks({
		canonical: 'https://norviq.org/brief/2026-10-28',
		title: 'Market brief',
		tickers: ['AAPL', 'MSFT'],
		bullets: ['Stocks up', 'Bonds flat'],
		disclaimer: 'Not advice.',
		captionCTA: 'Read on norviq.org'
	});
</script>

<svelte:head><title>Kit gallery (dev)</title></svelte:head>

<div class="app-page-content mx-auto max-w-5xl space-y-10 p-6" {@attach pageMotion()}>
	<vigil.ModernPageHeader
		title="Norviq kit"
		subtitle="Dev-only gallery of src/lib/components/norviq"
	>
		{#snippet actions()}
			<ThemeToggle />
			<ConnectAgentPill />
		{/snippet}
	</vigil.ModernPageHeader>

	<!-- Spacing: two cards side by side, and the title-to-content step -->
	<div class="card-row">
		<vigil.Panel titleID="g-row-short">
			<vigil.PanelHeader
				id="g-row-short"
				title="Card row"
				desc="Same height and top; one column below 1024px"
			/>
			<p class="text-sm">A short card.</p>
		</vigil.Panel>
		<vigil.Panel titleID="g-row-tall">
			<vigil.PanelHeader id="g-row-tall" title="Beside it" />
			<p class="text-sm">A card with more in it.</p>
			<p class="mt-2 text-sm">Lines are 8px apart.</p>
			<p class="mt-4 text-sm">Groups are 16px apart.</p>
		</vigil.Panel>
	</div>

	<!-- Fields -->
	<vigil.Panel titleID="g-fields">
		<vigil.PanelHeader id="g-fields" title="Fields" desc="field.templ" />
		<form
			method="POST"
			class="grid gap-4 md:grid-cols-2"
			use:enhance={withSpinner(
				() =>
					({ update }) =>
						update()
			)}
		>
			<Field
				name="email"
				label="Email"
				type="email"
				placeholder="you@example.com"
				autocomplete="email"
				bind:value={email}
			/>
			<Field
				name="amount"
				label="Amount"
				type="number"
				description="Helper text"
				error="Required"
			/>
			<PasswordField label="Password" name="password" autocomplete="current-password" />
			<VaultTextField label="Vault field" name="vault" placeholder="legacy" />
			<SelectField name="pillar" label="Pillar" {options} placeholder="Choose…" bind:value={pick} />
			<SelectField name="multi" label="Multiple" {options} multiple />
			<TextareaField name="notes" label="Notes" rows={3} autoResize bind:value={notes} />
			<NativeSelect name="kind" class="field-input" {options} />
			<CheckboxField
				name="agree"
				label="I agree"
				description="Checkbox description"
				bind:checked={agree}
			/>
			<SwitchField
				name="notify"
				label="Notify me"
				description="Switch description"
				bind:checked={notify}
			/>
			<div class="flex flex-wrap items-center gap-2 md:col-span-2">
				<SubmitButton {loading}>Save</SubmitButton>
				<SecondarySubmitButton>Save draft</SecondarySubmitButton>
				<PrimaryButton onclick={() => (loading = !loading)}>Toggle spinner</PrimaryButton>
				<SecondaryButton>Cancel</SecondaryButton>
				<GhostButton>Ghost</GhostButton>
				<GhostButton href="/__dev/kit">Ghost link</GhostButton>
				<IconButton aria-label="Add"><Plus /></IconButton>
				<NativeButton class="btn-secondary px-4">Native</NativeButton>
				<PrimaryButton fullWidth>Full width</PrimaryButton>
			</div>
			<p class="text-sm text-muted-foreground md:col-span-2">
				email={email} pick={pick} agree={agree} notify={notify} notes.length={notes.length}
			</p>
		</form>
		<FormErrorBanner message="Something went wrong." />
		<ToastBanner message="Saved." />
	</vigil.Panel>

	<!-- Kit -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">kit.templ</h2>
		<EmptyState
			title="No holdings yet"
			description="Add a position to get started."
			actionLabel="Add"
			actionHref="/portfolio"
		/>
		<EmptyStateInline
			title="Nothing here"
			description="Inline empty state"
			actionLabel="Do it"
			actionHref="#"
		/>
		<SkeletonBlock heightClass="h-8 rounded-lg" />
		<ListSkeleton rows={2} />
		<ChartPlaceholder label="Chart placeholder" />
		<div class="grid gap-3 sm:grid-cols-3">
			<StatPill label="Net worth" value="$12,345" positive />
			<StatPill label="Cash" value="$1,000" />
		</div>
		<SegmentedControl
			items={[
				{ label: 'Kit', path: '/__dev/kit' },
				{ label: 'Login', path: '/__dev/login' }
			]}
		/>
		<SectionCard title="Section card">Body content</SectionCard>
		<CollapsibleSection title="Collapsible" desc="Starts open" open>
			Collapsible body
		</CollapsibleSection>
		<CardHeader title="Card header" desc="Description" />
	</section>

	<!-- Vigil -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">vigil</h2>
		<vigil.Hero label="Net worth" value="$123,456.78">
			{#snippet delta()}<vigil.HeroDelta text="+2.4%" sentiment="positive" />{/snippet}
		</vigil.Hero>
		<vigil.MetricStrip>
			<vigil.Metric label="Gain" value="+$500" sentiment="positive" />
			<vigil.Metric label="Loss" value="-$20" sentiment="negative" />
			<vigil.Metric label="Flat" value="0" />
		</vigil.MetricStrip>
		<vigil.CommandSplit>
			<vigil.CommandSplitMain>
				<vigil.Panel>
					<vigil.PanelHeader title="Activity" desc="InsetList + ListRow">
						{#snippet trailing()}<a href="#top">See all</a>{/snippet}
					</vigil.PanelHeader>
					<vigil.InsetList>
						{#each ['Coffee', 'Salary', 'Rent'] as title, i (title)}
							<vigil.ListRow tone={i === 1 ? 'positive' : 'negative'} {title} subtitle="Today">
								{#snippet icon()}<Wallet class="h-5 w-5" />{/snippet}
								{#snippet trailing()}<vigil.RowTrailing
										value={i === 1 ? '+$3,000' : '-$4.50'}
										caption="Oct 28"
										sentiment={i === 1 ? 'positive' : 'negative'}
									/>{/snippet}
							</vigil.ListRow>
						{/each}
					</vigil.InsetList>
				</vigil.Panel>
			</vigil.CommandSplitMain>
			<vigil.CommandSplitAside>
				<vigil.Panel><vigil.TerminalLine text="$ norviq connect --agent" /></vigil.Panel>
			</vigil.CommandSplitAside>
		</vigil.CommandSplit>
		<vigil.CommandDeck>
			<vigil.Panel>Deck 1</vigil.Panel>
			<vigil.Panel>Deck 2</vigil.Panel>
		</vigil.CommandDeck>
		<vigil.DataTable>
			<thead><tr><th>Symbol</th><th>Shares</th></tr></thead>
			<tbody><tr><td>AAPL</td><td>10</td></tr><tr><td>MSFT</td><td>5</td></tr></tbody>
		</vigil.DataTable>
		<vigil.SettingsShell
			backHref="/settings"
			backLabel="← Settings"
			title="Settings shell"
			subtitle="Back link + header"
		>
			<p>Body</p>
		</vigil.SettingsShell>
	</section>

	<!-- DS 2.0 · Today hero (both themes: use the Appearance toggle at the top) -->
	<section class="space-y-6">
		<h2 class="text-lg font-semibold">DS 2.0 · Today hero</h2>
		<p class="text-sm text-muted-foreground">Every HeroVM state. All values are synthetic.</p>
		<TodayHeader greeting="Good morning" summary="Synthetic summary line" asOf="2026-12-01" />
		{#each heroStates as s (s.name)}
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">state: {s.name} (synthetic)</p>
				<TodayHero hero={s.vm} range="1M" url={page.url} />
			</div>
		{/each}
	</section>

	<!-- DS 2.0 · Today focus, spending and goals tiles (synthetic data; dismissals persist in this browser) -->
	<section class="space-y-6">
		<h2 class="text-lg font-semibold">DS 2.0 · Today focus, spending, goals</h2>
		<p class="text-sm text-muted-foreground">Every tile state. All values are synthetic.</p>
		<p class="text-caption text-muted-foreground">FocusPanel: three items</p>
		<FocusPanel
			currency="EUR"
			focusInput={{
				budget: { spent: 2100, planned: 2000 },
				goals: [{ id: 'kit-g1', title: 'House', driftState: 'behind' }],
				alerts: [
					{
						id: 'kit-a1',
						scopeName: 'Main',
						driftBasisPoints: 620,
						thresholdBasisPoints: 500,
						status: 'open'
					}
				],
				earnings: [],
				heldSymbols: [],
				setup: { cardVisible: false, done: ['add_holding', 'set_budget', 'set_goal'] }
			}}
		/>
		<p class="text-caption text-muted-foreground">SpendingTile: ok, over, no-budget, error</p>
		<div class="grid gap-6 md:grid-cols-2">
			{#each [{ state: 'ok', currency: 'EUR', spent: 1587, planned: 2000, remaining: 413, daysLeft: 11, dailyAllowance: 37.55, month: '2026-11' }, { state: 'ok', currency: 'EUR', spent: 2100, planned: 2000, remaining: -100, daysLeft: 11, dailyAllowance: null, month: '2026-11' }, { state: 'no-budget', currency: 'EUR', spent: 0, planned: 0, remaining: 0, daysLeft: 11, dailyAllowance: null, month: '2026-11' }, { state: 'error', currency: null, spent: 0, planned: 0, remaining: 0, daysLeft: 0, dailyAllowance: null, month: '2026-11' }] as const as vm, i (i)}
				<SpendingTile {vm} />
			{/each}
		</div>
		<p class="text-caption text-muted-foreground">GoalsTile: ok, empty, error</p>
		<div class="grid gap-6 md:grid-cols-2">
			<GoalsTile
				vm={{
					state: 'ok',
					active: 3,
					behind: 1,
					rows: [
						{ id: 'kit-g1', title: 'House', fraction: 0.4333, driftState: 'behind' },
						{ id: 'kit-g2', title: 'Car', fraction: 0.8, driftState: 'on_track' }
					]
				}}
			/>
			<GoalsTile vm={{ state: 'empty', active: 0, behind: 0, rows: [] }} />
			<GoalsTile vm={{ state: 'error', active: 0, behind: 0, rows: [] }} />
		</div>
	</section>

	<!-- DS 2.0 · RangeControl (both themes: use the Appearance toggle at the top;
	     dark tokens live on html.dark, so a nested .dark wrapper would not re-theme it) -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">DS 2.0 · RangeControl</h2>
		<p class="text-sm text-muted-foreground">
			vigil.RangeControl: links that keep every other query param. Segments are 44px tall below
			640px.
		</p>
		<div class="space-y-2">
			<p class="text-caption text-muted-foreground">PORTFOLIO_RANGES · ?range=</p>
			<vigil.RangeControl
				ranges={PORTFOLIO_RANGES}
				active={portfolioRange}
				url={page.url}
				label="Chart range"
			/>
		</div>
		<div class="space-y-2">
			<p class="text-caption text-muted-foreground">Asset (crypto coin) · ?tf=</p>
			<vigil.RangeControl
				ranges={ASSET_RANGES}
				active={assetRange}
				param="tf"
				url={page.url}
				label="Timeframe"
			/>
		</div>
	</section>

	<!-- DS 2.0 · Money (both themes via the Appearance toggle; the locale follows the app locale,
	     so pt-PT is seen by switching the language, not per block) -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">DS 2.0 · Money</h2>
		<p class="text-sm text-muted-foreground">
			vigil.MoneyText, DeltaText and AsOf. The currency comes from the data; direction is sign plus
			arrow, never colour alone.
		</p>
		<div class="grid gap-2 text-sm">
			<div><vigil.MoneyText value={124580.42} currency="EUR" /> · standard</div>
			<div><vigil.MoneyText value={-168.78} currency="USD" signed /> · signed</div>
			<div><vigil.MoneyText value={1240000} currency="EUR" compact /> · compact</div>
			<div><vigil.MoneyText value={10} currency={null} /> · missing currency</div>
			<div><vigil.MoneyText value={null} currency="EUR" /> · null</div>
			<div><vigil.DeltaText fraction={0.0321} basis="1 month" /> · positive</div>
			<div>
				<vigil.DeltaText
					fraction={-0.032}
					basis="1 month"
					amount={{ value: -1250.5, currency: 'EUR' }}
				/> · negative with amount
			</div>
			<div><vigil.DeltaText fraction={0} basis="1 week" /> · flat</div>
			<div><vigil.DeltaText fraction={null} basis="1 month" /> · null (renders nothing)</div>
			<div><vigil.AsOf date={asOfFresh} now={kitNow} /> · fresh</div>
			<div><vigil.AsOf date="2026-11-18" now={kitNow} /> · stale</div>
		</div>
	</section>

	<!-- DS 2.0 · Structure and states (both themes via the Appearance toggle) -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">DS 2.0 · Structure and states</h2>
		<p class="text-sm text-muted-foreground">
			vigil.Section is a hairline rule, not a card. The six states: loading, first-time empty,
			filtered empty, error, stale, Pro-gated.
		</p>
		<vigil.Section title="Holdings">
			{#snippet action()}<a href="#structure" class="text-sm">View all</a>{/snippet}
			<p class="text-sm">Section content sits below the rule.</p>
		</vigil.Section>
		<div class="grid gap-4 sm:grid-cols-2">
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">Loading</p>
				<SkeletonBlock heightClass="h-8 rounded-lg" />
			</div>
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">First-time empty</p>
				<EmptyState title="No holdings yet" description="Add a position to get started." />
			</div>
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">Filtered empty</p>
				<EmptyStateInline title="No matches" description="Try a different filter." />
			</div>
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">Error</p>
				<vigil.ErrorRetry message="Could not load activity" onRetry={() => {}} />
			</div>
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">Stale</p>
				<vigil.AsOf date="2026-11-18" now={kitNow} />
			</div>
			<div class="space-y-2">
				<p class="text-caption text-muted-foreground">Pro-gated</p>
				<ProGateWrap isPro={false} featureName="Tax strategy">
					<div class="p-6">Locked preview content</div>
				</ProGateWrap>
			</div>
		</div>
	</section>

	<!-- templUI -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">templUI primitives</h2>
		<div class="flex flex-wrap items-center gap-2">
			<Badge>Default</Badge><Badge variant="outline">$AAPL</Badge><Badge variant="secondary">
				Secondary
			</Badge>
			<Badge variant="destructive">Destructive</Badge>
			<MCPStateBadge state="live">Live</MCPStateBadge><MCPStateBadge state="ready">
				Ready
			</MCPStateBadge>
			<MCPStateBadge state="off">Off</MCPStateBadge>
		</div>
		<div class="flex flex-wrap items-center gap-3">
			{#each ['circle-alert', 'trash-2', 'pencil', 'layers', 'house', 'ticket', 'history'] as n (n)}
				<Icon name={n} class="h-5 w-5" />
			{/each}
			{#each ['claude', 'openai', 'cursor', 'anthropic', 'hermes'] as b (b)}
				<BrandMark name={b} class="h-5 w-5" />
			{/each}
			<GoogleLogoIcon />
		</div>
		<div class="flex items-center gap-2">
			<code id="copy-src" class="mcp-code-block rounded-xl p-3 text-sm">nq_token_123</code>
			<span class="mcp-snippet-copy"><CopyButton targetId="copy-src" /></span>
		</div>
		<card.Card>
			<card.Header>
				<card.Title>Card title</card.Title><card.Description>Card description</card.Description>
			</card.Header>
			<card.Content>Card content</card.Content>
		</card.Card>
		<table.Table class="csv-preview-table w-full text-sm">
			<table.Header>
				<table.Row><table.Head>A</table.Head><table.Head>B</table.Head></table.Row>
			</table.Header>
			<table.Body>
				<table.Row><table.Cell>1</table.Cell><table.Cell>2</table.Cell></table.Row>
			</table.Body>
		</table.Table>
		<dialog.Trigger for="g-dialog">
			<NativeButton class="btn-secondary px-5">Open dialog (Trigger for=)</NativeButton>
		</dialog.Trigger>
		<PrimaryButton onclick={() => (dialogOpen = true)}>Open dialog (bind:open)</PrimaryButton>
		<dialog.Dialog id="g-dialog" bind:open={dialogOpen}>
			<dialog.Content class="glass-card vigil-modal-panel border-0 p-6 sm:max-w-lg md:p-8">
				<dialog.Header>
					<dialog.Title>Delete account?</dialog.Title>
					<dialog.Description>This cannot be undone.</dialog.Description>
				</dialog.Header>
				<dialog.Close for="g-dialog">
					<NativeButton class="btn-secondary px-5">Cancel</NativeButton>
				</dialog.Close>
			</dialog.Content>
		</dialog.Dialog>
		<PrimaryButton onclick={() => window.dispatchEvent(new CustomEvent('openQuickExpense'))}>
			Open Pines modal
		</PrimaryButton>
		<PinesModalShell
			modalID="quick-expense-modal"
			openEvent="openQuickExpense"
			title="Add expense"
			bind:open={pinesOpen}
		>
			<p>Pines modal body</p>
		</PinesModalShell>
		<PinesSearchField
			resultsId="asset-search-results"
			bind:query={searchQ}
			onsearch={(q) => console.log('search', q)}
		>
			{#snippet results(q)}<p class="p-3 text-sm">Results for "{q}"</p>{/snippet}
		</PinesSearchField>
	</section>

	<!-- Content components -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">Content components</h2>
		<NewsHeadlineList
			items={[
				{ title: 'Fed holds rates', url: 'https://example.com', source: 'Reuters', timeAgo: '2h' },
				{ title: 'No source', url: 'https://example.com', timeAgo: '5h' }
			]}
		/>
		<div class="flex gap-2">
			<SentimentBadge vm={buildSentimentBadge('bullish', 0.42, 0.05, 12)} />
			<SentimentBadge vm={buildSentimentBadge('bearish', -0.3, -0.2, 1)} />
			<SentimentBadge vm={buildSentimentBadge('', null, null, 0)} />
		</div>
		<TechnicalsStrip
			vm={{
				present: true,
				trendLabel: 'Uptrend',
				crossLabel: 'Golden cross',
				crossTone: 'positive',
				hasRSI: true,
				rsi: '64',
				rsiHint: 'warm',
				hasMACD: true,
				macdLabel: 'bullish',
				has52Week: true,
				low52: '$120',
				high52: '$200',
				position52Label: '70% of range',
				position52Pct: 70,
				asOf: 'Oct 27'
			}}
		/>
		<InsiderActivity
			vm={{
				present: true,
				windowLabel: 'Last 90 days',
				buys: 1,
				sells: 3,
				netShares: '-12,000',
				netSharesTone: 'negative',
				clusterBuy: 'Cluster buy',
				trades: [
					{
						date: 'Oct 1',
						name: 'Jane Doe',
						title: 'CFO',
						kind: 'Sell',
						shares: '4,000',
						value: '$800K'
					}
				]
			}}
		/>
		<InstitutionalOwnership
			vm={{
				present: true,
				asOfQuarter: 'Q3 2026',
				ownershipPct: '62%',
				holdersCount: '1,204',
				holders: [{ name: 'Vanguard', shares: '1.2B', change: '+1.1%', changeTone: 'positive' }]
			}}
		/>
		<CongressTrades
			vm={{
				present: true,
				trades: [
					{
						politician: 'J. Smith',
						chamber: 'House',
						type: 'Purchase',
						amountRange: '$1K–$15K',
						transactionDate: 'Oct 2'
					}
				]
			}}
		/>
		<PilotFollowingBanner
			vm={{ pilotName: 'Buffett', followHref: '/pilots/follow/1', paused: true }}
		/>
		<CSVImportFormatHint />
		<WatchlistCSVImportFormatHint />
		<ShareBar
			{links}
			cardImageURL="/static/images/og.png"
			native
			nativeURL="https://norviq.org"
			nativeTitle="Norviq"
			event="brief_shared"
			eventProps={'{"date":"2026-10-28"}'}
			text={{
				group: 'Share',
				x: 'X',
				linkedIn: 'LinkedIn',
				reddit: 'Reddit',
				whatsApp: 'WhatsApp',
				discord: 'Discord',
				instagram: 'Instagram',
				copy: 'Copy link',
				copied: 'Copied',
				native: 'Share…'
			}}
		/>
		<StoreBadges appStoreURL="https://testflight.apple.com/join/x" googlePlayURL="" />
		<AIConsentCard next="/assistant" dismissible />
		<ProGateWrap isPro={false} featureName="Tax strategy">
			<div class="glass-card p-6">Locked preview content</div>
		</ProGateWrap>
	</section>

	<!-- Motion -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">Motion</h2>
		<p class="nq-hero-value" data-format="$" bind:this={heroEl}>$98,765.43</p>
		<PrimaryButton onclick={() => heroEl && animateValue(heroEl, '$0.00', '$98,765.43', 800)}>
			Replay count
		</PrimaryButton>
		<p>
			Price: <span class="portfolio-row-value" {@attach flashOnChange(() => price)}>
				${price.toFixed(2)}
			</span>
			<SecondaryButton onclick={() => (price = +(price + (Math.random() - 0.5) * 50).toFixed(2))}>
				Change
			</SecondaryButton>
		</p>
		<ul class="space-y-2" {@attach staggerOnMount(':scope > li', 60)}>
			<li class="glass-card p-3">One</li>
			<li class="glass-card p-3">Two</li>
			<li class="glass-card p-3">Three</li>
		</ul>
		<div data-motion-reveal class="glass-card p-6" {@attach reveal()}>Scroll reveal</div>
	</section>

	<!-- Brand / theme / pages -->
	<section class="space-y-4">
		<h2 class="text-lg font-semibold">Brand and theme</h2>
		<ThemeToggleCompact />
		<BrandLogo variant="icon" />
		<BrandLogo variant="full" />
		<VigMark />
		<VigFull class="mx-auto h-40 w-auto" />
		<AuthMobileBrand />
		<AuthBrandPanel />
	</section>

	<ProGatePage featureName="Research" />
</div>

<!-- DS 2.0 · Intelligence module. Wider than the rest of the page: the grid has its twelve
     columns from 1100px. -->
<section class="mx-auto max-w-7xl space-y-6 p-4 sm:p-6" id="intelligence-module">
	<div class="space-y-2">
		<h2 class="text-lg font-semibold">Intelligence module</h2>
		<p class="text-sm text-muted-foreground">
			intelligence.Module, ModuleGrid, RegimeBadge, InsightLine and SourceFooter. Every name and
			figure here is an invented sample.
		</p>
	</div>

	<p class="text-caption text-muted-foreground">With everything, and with no code or actions</p>
	<intelligence.ModuleGrid>
		<intelligence.Module
			title="Sample ownership"
			code="SMPL"
			badge={{ text: 'Sample stance', tone: 'info' }}
			insight="Sample sentence: more funds added shares than sold them."
			metrics={sampleMetrics}
			meta={sampleMeta}
			expandHref="/__dev/kit"
		>
			{#snippet actions()}
				<IconButton aria-label="Share Sample ownership"><Share2 aria-hidden="true" /></IconButton>
			{/snippet}
			{#snippet tabs()}
				<SegmentedControl
					items={sampleTabs}
					activePath="/__dev/kit?kit_list={sampleList}"
					label="Biggest sample changes"
				/>
			{/snippet}
			<vigil.DataTable>
				<thead><tr><th>Holder</th><th>Change</th></tr></thead>
				<tbody>
					{#each sampleHolders as holder (holder.name)}
						<tr>
							<td>{holder.name}</td>
							<td><vigil.DeltaText fraction={holder[sampleList]} basis="since last quarter" /></td>
						</tr>
					{/each}
				</tbody>
			</vigil.DataTable>
		</intelligence.Module>
		<intelligence.Module title="How to read this sample">
			<p class="text-sm">
				A module needs a title and a body. This one has no code, actions, figures or source, and
				leaves no gap for them.
			</p>
		</intelligence.Module>
	</intelligence.ModuleGrid>

	<p class="text-caption text-muted-foreground">The six states, at one height</p>
	<intelligence.ModuleGrid>
		<intelligence.Module
			title="Loading sample"
			code="SMPL"
			span="small"
			minHeight="20rem"
			state={{ kind: 'loading' }}
			expandHref="/__dev/kit"
		/>
		<intelligence.Module
			title="Empty sample"
			code="SMPL"
			span="small"
			minHeight="20rem"
			state={{
				kind: 'empty',
				message: 'No sample fund holds this yet.',
				actionLabel: 'Find another sample',
				actionHref: '/__dev/kit'
			}}
			meta={sampleMeta}
			expandHref="/__dev/kit"
		/>
		<intelligence.Module
			title="Filtered sample"
			code="SMPL"
			span="small"
			minHeight="20rem"
			state={sampleFiltered
				? { kind: 'filtered', onClear: () => (sampleFiltered = false) }
				: { kind: 'ready' }}
			meta={sampleMeta}
			expandHref="/__dev/kit"
		>
			<p class="text-sm">Every sample row again.</p>
		</intelligence.Module>
		<intelligence.Module
			title="Error sample"
			code="SMPL"
			span="small"
			minHeight="20rem"
			state={{
				kind: 'error',
				message: 'This sample could not be loaded.',
				onRetry: sampleRetry
			}}
			expandHref="/__dev/kit"
		/>
		<intelligence.Module
			title="Out of date sample"
			code="SMPL"
			span="small"
			minHeight="20rem"
			badge={{ text: 'Sample stance', tone: 'warning' }}
			insight="Not shown: the data is old."
			metrics={sampleMetrics}
			meta={{ ...sampleMeta, stale: true }}
			expandHref="/__dev/kit"
		/>
		<intelligence.Module
			title="Pro sample"
			span="small"
			minHeight="20rem"
			state={{ kind: 'pro', benefit: 'See every sample fund, not only the largest ten.' }}
		/>
	</intelligence.ModuleGrid>

	<p class="text-caption text-muted-foreground">Three widths, three badges, source lines</p>
	<intelligence.ModuleGrid>
		<intelligence.Module
			title="Small sample"
			code="SMPL"
			span="small"
			badge={{ text: 'Flat', tone: 'flat' }}
			metrics={sampleMetrics.slice(0, 2)}
			meta={{ ...sampleMeta, cadence: 'daily' }}
		/>
		<intelligence.Module
			title="Medium sample"
			code="SMPL"
			span="medium"
			badge={{ text: 'Info', tone: 'info' }}
			metrics={sampleMetrics}
			meta={{
				...sampleMeta,
				sourceUrl: 'https://example.com/',
				cadence: 'monthly',
				notice: 'A sample notice from the source.'
			}}
		/>
		<intelligence.Module
			title="Large sample"
			code="SMPL"
			span="large"
			badge={{ text: 'Warning', tone: 'warning' }}
			metrics={sampleMetrics}
			meta={{ ...sampleMeta, cadence: 'a word this app does not know' }}
		/>
	</intelligence.ModuleGrid>

	<p class="text-caption text-muted-foreground">
		Streamed data: one module that stays. The second tab fails first, then Try again works.
	</p>
	<intelligence.ModuleGrid>
		<StreamedModule rows={streamed} onRetry={reloadStream}>
			{#snippet tabs()}
				<SegmentedControl
					items={streamTabs}
					activePath="/__dev/kit?kit_stream={streamList}"
					label="Streamed sample list"
				/>
			{/snippet}
		</StreamedModule>
	</intelligence.ModuleGrid>

	<p class="text-caption text-muted-foreground">SourceFooter without a module</p>
	<intelligence.SourceFooter meta={sampleMeta} />
</section>
