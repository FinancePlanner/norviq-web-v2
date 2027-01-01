<script lang="ts">
	// The costs that come once a year: a list that can be changed in place. It works on any page
	// that has the actions saveCost and deleteCost.
	import { tick } from 'svelte';
	import { enhance } from '$app/forms';
	import { NorviqButton } from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { MAX_NAME } from '../goal-form.js';
	import { costsFrom } from '../plan-state.js';
	import { amount, exactAmount, problemText, yearMonth } from '../plan-text.js';
	import type { YearlyCost } from '../plan-types.js';
	import { createSender } from '../sender.svelte.js';

	interface Props {
		costs: YearlyCost[];
		/** For a new cost. */
		currency: string;
		/** 'YYYY-MM': the list starts after it. */
		month: string;
		/** What a year costs beyond the ones in the list, when that is known. */
		notFound?: number;
		/** The list is from before: it could not be loaded again. */
		old?: boolean;
		/** An answer that is shown here. */
		onanswer: (answer: object) => void;
	}
	let { costs, currency, month, notFound = 0, old = false, onanswer }: Props = $props();

	const id = $props.id();
	const sender = createSender((answer) => onanswer(answer));
	/** The one form that is open: a cost's id, or 'new'. */
	let open = $state.raw<{ what: 'edit' | 'remove'; id: string } | null>(null);
	let done = $state('');

	const list = $derived(costsFrom(costs, month));
	const isOpen = (what: 'edit' | 'remove', cost: string) => open?.what === what && open.id === cost;

	async function focus(what: string) {
		await tick();
		document.getElementById(`${id}-${what}`)?.focus();
	}

	function show(what: 'edit' | 'remove', cost: string) {
		if (sender.busy) return;
		sender.clear();
		done = '';
		open = { what, id: cost };
		void focus(what === 'edit' ? 'name' : 'keep');
	}

	/** Back to the button that opened the form. */
	function close() {
		if (sender.busy || !open) return;
		const from = `${open.what}-${open.id}`;
		sender.clear();
		open = null;
		void focus(from);
	}

	function saved(what: string) {
		done = what;
		close();
	}
	const save = sender.submit({ settled: () => saved('The yearly cost is saved.') });
	function removed() {
		sender.clear();
		done = 'The yearly cost is removed.';
		open = null;
		void focus('edit-new');
	}
	const remove = sender.submit({
		settled: removed,
		// Without an answer the new list tells.
		refused: () => {
			if (!costs.some((cost) => cost.id === open?.id)) removed();
		}
	});
</script>

{#snippet problem()}
	{#if sender.problem}<p class="problem" role="alert">
			{problemText(sender.problem, !old)}
		</p>{/if}
{/snippet}

{#snippet fields(cost?: YearlyCost)}
	{@const inCurrency = cost?.currency ?? currency}
	<form method="POST" action="?/saveCost" novalidate use:enhance={save}>
		{#if cost}<input type="hidden" name="id" value={cost.id} />{/if}
		<input type="hidden" name="currency" value={inCurrency} />
		<div class="fields">
			<div class="wide">
				<label class="field-label" for="{id}-name">{t('Name')}</label>
				<input
					id="{id}-name"
					class="form-input"
					name="name"
					maxlength={MAX_NAME}
					autocomplete="off"
					value={cost?.name ?? ''}
				/>
			</div>
			<div>
				<label class="field-label" for="{id}-amount">{t('Amount in %@', inCurrency)}</label>
				<input
					id="{id}-amount"
					class="form-input"
					type="number"
					name="amount"
					min="0"
					step="0.01"
					inputmode="decimal"
					value={cost?.amount ?? ''}
				/>
			</div>
			<div>
				<label class="field-label" for="{id}-month">{t('Month')}</label>
				<select id="{id}-month" class="form-select" name="month">
					{#if !cost}<option value="">{t('Choose a month')}</option>{/if}
					{#each { length: 12 }, i}
						<option value={i + 1} selected={cost?.month === i + 1}>{yearMonth(i + 1)}</option>
					{/each}
				</select>
			</div>
		</div>
		{@render problem()}
		<div class="choices">
			<NorviqButton kind="secondary" submit class="min-h-11" aria-disabled={sender.busy}
				>{t('Save')}</NorviqButton
			>
			<button type="button" onclick={close}>{t('Cancel')}</button>
		</div>
	</form>
{/snippet}

<vigil.Section title={t('Costs that come once a year')}>
	{#if list.length === 0}
		<p class="none">
			{t("Add the costs that don't come every month, such as insurance or gifts.")}
		</p>
	{/if}
	<ul class="costs">
		{#each list as cost (cost.id)}
			<li>
				{#if isOpen('edit', cost.id)}
					{@render fields(cost)}
				{:else if isOpen('remove', cost.id)}
					<form
						method="POST"
						action="?/deleteCost"
						role="group"
						aria-labelledby="{id}-question"
						use:enhance={remove}
					>
						<p id="{id}-question">{t('Remove %@?', cost.name)}</p>
						<input type="hidden" name="id" value={cost.id} />
						{@render problem()}
						<div class="choices">
							<NorviqButton kind="secondary" submit class="min-h-11" aria-disabled={sender.busy}
								>{t('Remove')}</NorviqButton
							>
							<button type="button" id="{id}-keep" onclick={close}>{t('Keep it')}</button>
						</div>
					</form>
				{:else}
					<div class="cost">
						<span>{cost.name}, {yearMonth(cost.month)}</span>
						<strong>{exactAmount(cost.amount, cost.currency)}</strong>
						<div>
							<button
								type="button"
								id="{id}-edit-{cost.id}"
								aria-label="{t('Edit')}: {cost.name}"
								onclick={() => show('edit', cost.id)}>{t('Edit')}</button
							>
							<button
								type="button"
								id="{id}-remove-{cost.id}"
								aria-label="{t('Remove')}: {cost.name}"
								onclick={() => show('remove', cost.id)}>{t('Remove')}</button
							>
						</div>
					</div>
				{/if}
			</li>
		{/each}
		{#if notFound > 0}
			<li class="missing">{t('%@ a year not found yet', amount(notFound, currency))}</li>
		{/if}
	</ul>
	<div class="done" aria-live="polite">
		{#if done}<p>{tLabel(done)}</p>{/if}
		{#if old}<p>{t('This list is from before. It may lack your last change.')}</p>{/if}
	</div>
	{#if isOpen('edit', 'new')}
		{@render fields()}
	{:else}
		<button type="button" class="add" id="{id}-edit-new" onclick={() => show('edit', 'new')}
			>{t('Add a yearly cost')}</button
		>
	{/if}
</vigil.Section>

<style>
	.none {
		margin: var(--space-1) 0 0;
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.costs,
	form {
		max-width: 36rem;
		font-size: var(--text-subhead);
	}
	.costs {
		container-type: inline-size;
		margin: var(--space-2) 0 0;
		padding: 0;
		/* Not none: Safari would no longer announce a list. */
		list-style-type: '';
	}
	li {
		border-bottom: 1px solid var(--hairline);
	}
	.cost {
		display: flex;
		align-items: center;
		gap: 0 var(--space-4);
		min-height: 2.75rem;
	}
	.cost span {
		flex: 1;
		min-width: 0;
		padding-block: var(--space-2);
		overflow-wrap: anywhere;
	}
	.cost strong {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.cost div {
		display: flex;
		flex-shrink: 0;
	}
	/* The buttons go under the name when there is no room beside it. */
	@container (max-width: 28rem) {
		.cost {
			flex-wrap: wrap;
		}
		.cost div {
			flex-basis: 100%;
			margin-inline-start: calc(-1 * var(--space-2));
		}
	}
	.missing {
		padding-block: var(--space-3);
		color: var(--color-warning);
	}
	.done p {
		margin: var(--space-3) 0 0;
		font-size: var(--text-subhead);
	}
	form {
		padding-block: var(--space-4);
	}
	form p {
		margin: 0;
		overflow-wrap: anywhere;
	}
	.fields {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
		gap: var(--space-3) var(--space-4);
	}
	.fields > div {
		display: grid;
		gap: var(--space-1);
		min-width: 0;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.fields input,
	.fields select {
		min-height: 2.75rem;
	}
	form .problem {
		margin-top: var(--space-3);
		color: var(--color-loss);
	}
	.choices {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		margin-top: var(--space-3);
	}
	button[type='button'] {
		min-width: 2.75rem;
		min-height: 2.75rem;
		padding-inline: var(--space-2);
		font-size: var(--text-subhead);
		font-weight: 600;
	}
	button[type='button']:hover {
		text-decoration: underline;
	}
	button.add {
		color: var(--color-tint);
		margin-top: var(--space-1);
		margin-inline-start: calc(-1 * var(--space-2));
	}
</style>
