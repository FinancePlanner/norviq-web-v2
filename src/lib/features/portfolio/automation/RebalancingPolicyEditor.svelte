<script lang="ts">
	// pages/portfolio/rebalancing.templ rebalancingPolicyEditor + allocationBucketEditor,
	// with Alpine rebalancingEditor() (assets/scripts.js) as component state:
	// "Add group" appends the #rebalance-group-template markup, "+ Add holding"
	// the #rebalance-leaf-template markup, "×" removes a holding row. Group
	// indices never renumber, exactly like Alpine's nextGroup counter.
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import Field from '#lib/components/norviq/Field.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import NativeSelect from '#lib/components/norviq/NativeSelect.svelte';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import NativeButton from '#lib/components/norviq/NativeButton.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import CheckboxField from '#lib/components/norviq/CheckboxField.svelte';
	import PanelHeader from '#lib/components/norviq/vigil/PanelHeader.svelte';
	import { withSpinner } from '#lib/components/norviq/form-loading.js';
	import {
		editorAssetThreshold,
		editorBuckets,
		editorFlatFee,
		editorFractional,
		editorGrouping,
		editorMinimumTrade,
		editorName,
		editorTotalThreshold,
		fixed,
		groupingOptionList
	} from './format.js';
	import type {
		AllocationTargetBucket,
		AllocationTargetLeaf,
		RebalancingViewModel
	} from './types.js';

	let { vm }: { vm: RebalancingViewModel } = $props();

	type LeafRow = {
		key: number;
		variant: 'existing' | 'added' | 'template-first';
		leaf?: AllocationTargetLeaf;
	};
	type GroupRow = {
		key: number;
		variant: 'existing' | 'template';
		bucket?: AllocationTargetBucket;
		leaves: LeafRow[];
	};

	let seq = 0;
	// The editor is keyed on the view model by the page, so this seeds once per render of the server state.
	// svelte-ignore state_referenced_locally
	let groups: GroupRow[] = $state(
		editorBuckets(vm).map((bucket) => ({
			key: seq++,
			variant: 'existing',
			bucket,
			leaves: (bucket.leaves ?? []).map((leaf) => ({ key: seq++, variant: 'existing', leaf }))
		}))
	);

	function addGroup() {
		groups.push({
			key: seq++,
			variant: 'template',
			leaves: [{ key: seq++, variant: 'template-first' }]
		});
	}
	function addLeaf(group: number) {
		groups[group].leaves.push({ key: seq++, variant: 'added' });
	}
	function removeLeaf(group: number, key: number) {
		groups[group].leaves = groups[group].leaves.filter((l) => l.key !== key);
	}

	// The catalogue's "Security" is the settings link about safety; the holding kind is an asset.
	const securityKind = () => (locale() === 'pt-PT' ? 'T\u00edtulo' : t('Security'));
	const kindOptions = (kind?: string) => [
		{ value: 'security', label: securityKind(), selected: kind === 'security' },
		{ value: 'cash', label: t('Cash'), selected: kind === 'cash' }
	];
	const action = $derived(
		`/portfolio/rebalancing?portfolio=${encodeURIComponent(vm.selected!.id)}&/model`
	);
</script>

<section class="glass-card" aria-labelledby="policy-title">
	<PanelHeader
		id="policy-title"
		title={t('Allocation policy')}
		desc={t('Set a target for each group and for the holdings inside it.')}
	/>
	<form method="POST" {action} use:enhance={withSpinner()} class="space-y-4">
		{#if vm.overview.model}
			<input type="hidden" name="modelId" value={vm.overview.model.id} />
			<input type="hidden" name="revision" value={String(vm.overview.model.revision)} />
		{/if}
		<Field
			name="name"
			label={t('Model name')}
			value={editorName(vm)}
			required
			class="w-full"
			wrapperClass="block text-sm"
		/>
		<div class="grid grid-cols-2 gap-3">
			<SelectField
				name="groupingMode"
				label={t('Grouping')}
				wrapperClass="col-span-full text-sm"
				class="w-full"
				options={groupingOptionList(editorGrouping(vm))}
			/>
			<Field
				name="minimumTradeAmount"
				label={t('Min. trade')}
				type="number"
				value={fixed(editorMinimumTrade(vm), 2)}
				class="w-full"
				wrapperClass="col-span-full text-sm"
				step="0.01"
			/>
		</div>
		<div class="grid grid-cols-2 gap-3">
			<Field
				name="assetThreshold"
				label={t('Asset alert %')}
				type="number"
				value={fixed(editorAssetThreshold(vm), 2)}
				class="w-full"
				wrapperClass="text-sm"
				step="0.01"
			/>
			<Field
				name="totalThreshold"
				label={t('Total alert %')}
				type="number"
				value={fixed(editorTotalThreshold(vm), 2)}
				class="w-full"
				wrapperClass="text-sm"
				step="0.01"
			/>
		</div>
		<div id="rebalance-groups" class="space-y-3">
			{#each groups as group, index (group.key)}
				{#if group.variant === 'existing' && group.bucket}
					<div class="rounded-lg bg-current/5 p-3" data-rebalance-group={String(index)}>
						<div class="grid grid-cols-[1fr_6rem] gap-2">
							<input type="hidden" name="bucketId[]" value={group.bucket.id} /><NativeInput
								data-nq-control="input"
								class="w-full min-w-0"
								name="bucketName[]"
								value={group.bucket.name}
								required
								aria-label={t('Group name')}
							/><NativeInput
								data-nq-control="input"
								name="bucketTarget[]"
								type="number"
								value={fixed(group.bucket.targetBasisPoints / 100, 2)}
								class="w-full min-w-0 px-2! text-right text-sm!"
								step="0.01"
								required
								aria-label={t('Group target percent')}
							/>
						</div>
						<div class="mt-2 space-y-2" data-rebalance-leaves={String(index)}>
							{#each group.leaves as row (row.key)}
								{@render leafRow(index, row)}
							{/each}
						</div>
						<NativeButton
							class="mt-2 text-sm font-medium text-muted-foreground hover:opacity-100"
							onclick={() => addLeaf(index)}
						>
							{t('+ Add holding')}
						</NativeButton>
					</div>
				{:else}
					<!-- #rebalance-group-template -->
					<div class="rounded-lg bg-current/5 p-3" data-rebalance-group={String(index)}>
						<div class="grid grid-cols-[1fr_6rem] gap-2">
							<NativeInput
								data-nq-control="input"
								class="w-full min-w-0"
								name="bucketName[]"
								placeholder={t('Group name')}
								required
								aria-label={t('Group name')}
							/><NativeInput
								data-nq-control="input"
								name="bucketTarget[]"
								type="number"
								class="w-full min-w-0 px-2! text-right text-sm!"
								step="0.01"
								placeholder={t('Target %')}
								required
								aria-label={t('Group target percent')}
							/><input type="hidden" name="bucketId[]" />
						</div>
						<div class="mt-2 space-y-2" data-rebalance-leaves={String(index)}>
							{#each group.leaves as row (row.key)}
								{@render leafRow(index, row)}
							{/each}
						</div>
					</div>
				{/if}
			{/each}
		</div>
		<div class="flex gap-2">
			<NativeButton class="btn-secondary flex-1" onclick={addGroup}>{t('Add group')}</NativeButton
			><SubmitButton class="h-auto flex-1">{t('Save policy')}</SubmitButton>
		</div>
		<div class="grid grid-cols-2 gap-3">
			<CheckboxField
				name="fractionalSharesEnabled"
				label={t('Fractional shares')}
				checked={editorFractional(vm)}
				wrapperClass="flex items-center gap-2 text-sm"
			/><Field
				name="flatFee"
				label={t('Flat fee')}
				type="number"
				value={fixed(editorFlatFee(vm), 2)}
				placeholder={t('Fee per trade')}
				class="w-full"
				wrapperClass="text-sm"
				step="0.01"
			/>
		</div>
	</form>
</section>

{#snippet leafRow(group: number, row: LeafRow)}
	{#if row.variant === 'existing' && row.leaf}
		<div class="grid grid-cols-[1fr_5rem_auto] gap-2">
			<input type="hidden" name="leafGroup[]" value={String(group)} /><input
				type="hidden"
				name="leafId[]"
				value={row.leaf.id}
			/><NativeSelect
				class="col-span-full w-full min-w-0"
				name="leafKind[]"
				aria-label={t('Holding kind')}
				options={kindOptions(row.leaf.kind)}
			/><NativeInput
				data-nq-control="input"
				name="leafSymbol[]"
				value={row.leaf.symbol ?? ''}
				class="w-full min-w-0 tabular-nums"
				placeholder={t('Ticker')}
				aria-label={t('Ticker')}
			/><NativeInput
				data-nq-control="input"
				name="leafTarget[]"
				type="number"
				value={fixed(row.leaf.targetBasisPoints / 100, 2)}
				class="w-full min-w-0 px-2! text-right text-sm!"
				step="0.01"
				required
				aria-label={t('Target percent')}
			/><NativeInput
				data-nq-control="input"
				name="leafName[]"
				value={row.leaf.name}
				class="col-span-2 w-full min-w-0"
				placeholder={t('Target name')}
				required
				aria-label={t('Holding name')}
			/><NativeButton
				class="text-sm text-muted-foreground hover:opacity-100"
				aria-label={t('Remove holding')}
				onclick={() => removeLeaf(group, row.key)}>×</NativeButton
			>
		</div>
	{:else if row.variant === 'added'}
		<!-- #rebalance-leaf-template -->
		<div class="grid grid-cols-[1fr_5rem_auto] gap-2">
			<input type="hidden" name="leafGroup[]" value={String(group)} /><input
				type="hidden"
				name="leafId[]"
			/><SelectField
				wrapperClass="col-span-full min-w-0"
				class="w-full"
				name="leafKind[]"
				aria-label={t('Holding kind')}
				options={[
					{ value: 'security', label: securityKind() },
					{ value: 'cash', label: t('Cash') }
				]}
			/><NativeInput
				data-nq-control="input"
				name="leafSymbol[]"
				class="w-full min-w-0 tabular-nums"
				placeholder={t('Ticker')}
				aria-label={t('Ticker')}
			/><NativeInput
				data-nq-control="input"
				name="leafTarget[]"
				type="number"
				class="w-full min-w-0 px-2! text-right text-sm!"
				step="0.01"
				placeholder="%"
				required
				aria-label={t('Target percent')}
			/><NativeInput
				data-nq-control="input"
				name="leafName[]"
				class="col-span-2 w-full min-w-0"
				placeholder={t('Target name')}
				required
				aria-label={t('Holding name')}
			/><NativeButton
				class="text-sm text-muted-foreground hover:opacity-100"
				aria-label={t('Remove holding')}
				onclick={() => removeLeaf(group, row.key)}>×</NativeButton
			>
		</div>
	{:else}
		<!-- first holding of #rebalance-group-template: a saved row without "×" -->
		<div class="grid grid-cols-[1fr_5rem_auto] gap-2">
			<input type="hidden" name="leafGroup[]" value={String(group)} /><input
				type="hidden"
				name="leafId[]"
			/><input type="hidden" name="leafKind[]" value="security" /><NativeInput
				data-nq-control="input"
				name="leafSymbol[]"
				class="w-full min-w-0 tabular-nums"
				placeholder={t('Ticker')}
				required
				aria-label={t('Ticker')}
			/><NativeInput
				data-nq-control="input"
				name="leafTarget[]"
				type="number"
				class="w-full min-w-0 px-2! text-right text-sm!"
				step="0.01"
				placeholder="%"
				required
				aria-label={t('Target percent')}
			/><NativeInput
				data-nq-control="input"
				class="col-span-2 w-full min-w-0"
				name="leafName[]"
				placeholder={t('Holding name')}
				required
				aria-label={t('Holding name')}
			/><span class="invisible text-sm" aria-hidden="true">×</span>
		</div>
	{/if}
{/snippet}
