<script lang="ts">
	// scenarios.Management(workspace): saved scenarios, the goals link, and
	// holding risk profiles. Its forms hx-post'ed into #scenario-management-error
	// (the snapshot review or a FormError); deletes were hx-delete + hx-confirm
	// answered by HX-Redirect /scenarios.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		Field,
		FormErrorBanner,
		NativeButton,
		SecondarySubmitButton,
		SelectField,
		CheckboxField
	} from '#lib/components/norviq/index.js';
	import type { Option } from '#lib/components/norviq/types.js';
	import { deleteRequest, postForm } from './client.js';
	import SnapshotReview from './SnapshotReview.svelte';
	import type { ScenarioWorkspace, SnapshotReviewResponse } from './types.js';
	import { resultJSON, uid } from './view.js';

	let {
		workspace,
		onformerror,
		onredirect
	}: {
		workspace: ScenarioWorkspace;
		onformerror: (message: string) => void;
		onredirect: (to: string) => void;
	} = $props();

	type Slot =
		{ kind: 'review'; review: SnapshotReviewResponse } | { kind: 'error'; message: string } | null;
	let slot = $state<Slot>(null);

	const assetClassOptions: Option[] = [
		{ value: 'stock', label: t('Stock') },
		{ value: 'etf', label: 'ETF' },
		{ value: 'mutual_fund', label: t('Mutual fund') },
		{ value: 'crypto', label: t('Crypto') },
		{ value: 'cash', label: t('Cash') },
		{ value: 'bond', label: t('Bond') },
		{ value: 'real_estate', label: t('Real estate / REIT') },
		{ value: 'commodity', label: t('Commodity') }
	];

	// holdingOptions
	const holdingOptions = $derived<Option[]>([
		{ value: '', label: t('Choose holding') },
		...workspace.holdings.map((h) => ({ value: uid(h.id), label: `${h.symbol} (${h.category})` }))
	]);

	async function submitTo(url: string, event: SubmitEvent) {
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;
		form.classList.add('htmx-request');
		const result = await postForm<SnapshotReviewResponse>(url, new FormData(form));
		form.classList.remove('htmx-request');
		if (result?.kind === 'ok') slot = { kind: 'review', review: result.data };
		else if (result?.kind === 'formError') slot = { kind: 'error', message: result.message };
		else if (result?.kind === 'redirect') onredirect(result.to);
	}

	async function remove(url: string, question: string) {
		if (!confirm(question)) return;
		const result = await deleteRequest(url);
		if (result?.kind === 'redirect') onredirect(result.to);
	}
</script>

<div class="mt-8 grid gap-6 xl:grid-cols-2">
	<section class="glass-card p-6">
		<p class="text-footnote font-semibold text-muted-foreground">{t('Reusable inputs')}</p>
		<h2 class="mt-2 text-xl font-semibold">{t('Saved scenarios')}</h2>
		<div class="mt-5 space-y-3">
			{#each workspace.scenarios as scenario (scenario.id)}
				{#if scenario.isSaved}
					<details class="rounded-lg border p-4">
						<summary class="cursor-pointer"
							><span class="font-medium">{scenario.name}</span><span
								class="ml-2 text-footnote text-muted-foreground">{tLabel(scenario.kind)}</span
							></summary
						>
						<pre class="mt-3 max-h-44 overflow-auto rounded-xl bg-black/5 p-3 text-xs">{resultJSON(
								scenario.configuration
							)}</pre>
						<form
							class="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]"
							onsubmit={(e) => submitTo('/scenarios/snapshot-review', e)}
						>
							<input type="hidden" name="savedScenarioId" value={uid(scenario.id)} /><input
								type="hidden"
								name="portfolioId"
								value={uid(scenario.portfolioListId)}
							/>
							<Field
								name="baseCurrency"
								label={t('Snapshot currency')}
								value="USD"
								required
								class="mt-2 w-full"
								wrapperClass="text-sm font-medium"
								maxlength={3}
							/>
							{#if workspace.cryptoHoldings.length > 0}
								<fieldset class="rounded-xl border p-3 sm:col-span-2">
									<legend class="px-1 text-xs font-medium">{t('Include crypto holdings')}</legend>
									{#each workspace.cryptoHoldings as holding (holding.id)}
										<label class="mr-4 inline-flex items-center gap-2 text-sm">
											<CheckboxField name="cryptoHoldingId" value={uid(holding.id)} />
											<span>{holding.symbol}</span>
										</label>
									{/each}
								</fieldset>
							{/if}
							<Field
								name="seed"
								type="number"
								placeholder={t('Random seed (optional)')}
								aria-label={t('Random seed')}
							/><SecondarySubmitButton>{t('Review and run')}</SecondarySubmitButton>
						</form>
						<NativeButton
							class="mt-3 text-sm text-danger"
							onclick={() =>
								remove(
									'/scenarios/configurations/' + uid(scenario.id),
									t('Delete this saved scenario and its runs?')
								)}>{t('Delete configuration')}</NativeButton
						>
					</details>
				{/if}
			{/each}
			{#if workspace.scenarios.length === 0}
				<p class="text-sm text-muted-foreground">
					{t('Save a run configuration to reuse it here.')}
				</p>
			{/if}
		</div>
	</section>
	<section class="glass-card p-6">
		<p class="text-footnote font-semibold text-muted-foreground">{t('Reusable inputs')}</p>
		<h2 class="mt-2 text-xl font-semibold">{t('Financial goals')}</h2>
		<p class="mt-2 text-sm text-muted-foreground">
			{t(
				'Goals are managed in the dedicated planning workspace and remain available here as scenario inputs.'
			)}
		</p>
		<a class="btn-secondary mt-5 inline-flex" href="/goals">{t('Open financial goals')}</a>
	</section>
	<section class="glass-card p-6">
		<p class="text-footnote font-semibold text-muted-foreground">{t('Snapshot classification')}</p>
		<h2 class="mt-2 text-xl font-semibold">{t('Holding risk profiles')}</h2>
		<form
			class="mt-5 grid gap-4 sm:grid-cols-2"
			onsubmit={(e) => submitTo('/scenarios/risk-profiles', e)}
		>
			<SelectField
				name="holdingId"
				label={t('Holding')}
				required
				class="mt-2"
				wrapperClass="block text-sm font-medium sm:col-span-2"
				options={holdingOptions}
			/>
			<SelectField
				name="assetCategory"
				label={t('Asset class')}
				required
				options={assetClassOptions}
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
			/>
			<Field
				name="benchmarkProxy"
				label={t('Benchmark proxy')}
				placeholder="SPY"
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
			/>
			<Field
				name="sector"
				label={t('Sector')}
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
			/>
			<Field
				name="region"
				label={t('Region')}
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
			/>
			<Field
				name="manualValue"
				label={t('Manual value')}
				type="number"
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
				min="0.01"
				step="0.01"
			/>
			<Field
				name="duration"
				label={t('Duration')}
				type="number"
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
				min="0"
				step="0.01"
			/>
			<Field
				name="convexity"
				label={t('Convexity')}
				type="number"
				class="mt-2 w-full"
				wrapperClass="block text-sm font-medium"
				min="0"
				step="0.01"
			/>
			<SecondarySubmitButton class="sm:col-span-2">{t('Save risk profile')}</SecondarySubmitButton>
		</form>
		<div class="mt-5 space-y-2">
			{#each workspace.riskProfiles as profile (profile.id)}
				<div class="flex items-center justify-between rounded-lg border p-3">
					<div>
						<p class="text-sm font-medium">{tLabel(profile.assetCategory)}</p>
						<p class="text-xs text-muted-foreground">{t('Holding %@', uid(profile.holdingId))}</p>
					</div>
					<NativeButton
						class="text-sm text-danger"
						onclick={() =>
							remove('/scenarios/risk-profiles/' + uid(profile.id), t('Delete this risk profile?'))}
						>{t('Delete')}</NativeButton
					>
				</div>
			{/each}
		</div>
	</section>
</div>
<div id="scenario-management-error" class="mt-4">
	{#if slot?.kind === 'review'}
		<SnapshotReview
			snapshot={slot.review.snapshot}
			values={slot.review.values}
			{onformerror}
			{onredirect}
		/>
	{:else if slot?.kind === 'error'}
		<FormErrorBanner message={tLabel(slot.message)} />
	{/if}
</div>
