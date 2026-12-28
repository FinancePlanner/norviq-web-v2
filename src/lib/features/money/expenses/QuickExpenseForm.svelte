<script lang="ts">
	// Quick Add's form, mounted on each opening so it starts empty. Posts to
	// /dashboard/quick-expense: 204 closes the modal and reloads the page's data;
	// an error answers with { error }.
	import { refreshAll } from '$app/navigation';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import Field from '#lib/components/norviq/Field.svelte';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import GhostButton from '#lib/components/norviq/GhostButton.svelte';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import SelectField from '#lib/components/norviq/SelectField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import TextareaField from '#lib/components/norviq/TextareaField.svelte';
	import { resolvePillars } from '../pillars.js';
	import ReceiptScanControls from '../ReceiptScanControls.svelte';
	import { localToday } from '../local-today.js';
	import { amountNoteClass, ExpenseFields } from './expense-fields.svelte.js';
	import ReceiptHiddenFields from './ReceiptHiddenFields.svelte';
	import type { MonthBudget } from './types.js';

	let { onclose }: { onclose: () => void } = $props();

	const options = resolvePillars().map((p) => ({ value: p.key, label: p.label }));
	const fields = new ExpenseFields({ pillar: options[0].value, date: localToday() });
	let titleInput = $state<HTMLInputElement | null>(null);
	let error = $state('');
	let busy = $state(false);

	$effect(() => titleInput?.focus());

	/** This month's budget; null when the lookup failed or took over 5 seconds. */
	async function monthBudget(): Promise<MonthBudget | null> {
		try {
			const res = await fetch('/dashboard/quick-expense', {
				headers: { accept: 'application/json' },
				signal: AbortSignal.timeout(5000)
			});
			return res.ok ? await res.json<MonthBudget | null>() : null;
		} catch {
			return null;
		}
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		const form = e.currentTarget as HTMLFormElement;
		busy = true;
		error = '';
		try {
			const res = await fetch('/dashboard/quick-expense', {
				method: 'POST',
				body: new FormData(form),
				headers: { accept: 'application/json' }
			});
			if (res.status === 204) {
				onclose();
				void refreshAll();
				return;
			}
			error =
				((await res.json().catch(() => null)) as { error?: string } | null)?.error ??
				t('Could not save expense. Try again.');
		} catch {
			error = t('Could not save expense. Try again.');
		} finally {
			busy = false;
		}
	}
</script>

<ReceiptScanControls
	{fields}
	context={async () => ({ budget: await monthBudget() })}
	amountID="quick-expense-amount"
/>
<form
	id="quick-expense-form"
	class={['quick-expense-form mt-4 space-y-4', busy && 'htmx-request']}
	method="POST"
	action="/dashboard/quick-expense"
	onsubmit={submit}
>
	<div id="quick-expense-feedback"><FormErrorBanner message={tLabel(error)} /></div>
	<Field
		id="quick-expense-title"
		name="title"
		label={t('Title')}
		placeholder={t('Groceries')}
		required
		wrapperClass="space-y-2"
		bind:ref={titleInput}
		bind:value={fields.title}
	/>
	<Field
		id="quick-expense-amount"
		name="amount"
		label={t('Amount')}
		placeholder="42.50"
		inputmode="decimal"
		required
		wrapperClass="space-y-2"
		aria-describedby={fields.amountNote ? 'quick-expense-amount-note' : undefined}
		bind:value={fields.amount}
	/>
	{#if fields.amountNote}
		<p id="quick-expense-amount-note" class={amountNoteClass(fields)} role="alert">
			{fields.amountNote}
		</p>
	{/if}
	<SelectField
		id="quick-expense-pillar"
		name="pillar"
		label={t('Pillar')}
		required
		wrapperClass="space-y-2"
		{options}
		bind:value={fields.pillar}
	/>
	{#if fields.category}
		<input type="hidden" name="category_id" value={fields.category} />
		<div class="flex items-center justify-between gap-3 text-sm">
			<span>{t('Category')}: {tLabel(fields.categoryName)}</span>
			<GhostButton aria-label={t('Remove category')} onclick={() => (fields.category = '')}
				>{t('Remove')}</GhostButton
			>
		</div>
	{/if}
	<Field
		id="quick-expense-date"
		name="occurred_on"
		label={t('Date')}
		type="date"
		required
		wrapperClass="space-y-2"
		bind:value={fields.date}
	/>
	<TextareaField
		id="quick-expense-notes"
		name="notes"
		label={t('Notes')}
		rows={3}
		wrapperClass="space-y-2"
		bind:value={fields.notes}
	/>
	<ReceiptHiddenFields receipt={fields.receipt} />
	<div class="flex flex-wrap gap-3 pt-2">
		<SubmitButton class="w-auto px-6">{t('Save expense')}</SubmitButton>
		<SecondaryButton class="px-6" onclick={onclose}>{t('Cancel')}</SecondaryButton>
	</div>
</form>
