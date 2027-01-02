<script lang="ts">
	// The receipt buttons of Record spend and Quick Add, with the camera and what
	// went wrong. Fills in the fields of the form it is given. Loaded with Quick
	// Add, and by Record spend as its own chunk.
	import { untrack } from 'svelte';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import { canCompare, type ExpenseFields } from './expenses/expense-fields.svelte.js';
	import BudgetCurrencyQuestion from './BudgetCurrencyQuestion.svelte';
	import { lookUpMonthBudget } from './month-budget.js';
	import {
		compareAgain,
		fillFromReceipt,
		receiptMonth,
		withdrawAmount,
		type ReceiptContext
	} from './receipt-fill.js';
	import { qrDetector } from './receipt-photo.js';
	import { ReceiptScan } from './receipt-scan.svelte.js';

	interface Props {
		fields: ExpenseFields;
		/** The categories the form offers, when it has a picker. */
		categories?: ReceiptContext['categories'];
		/** The form's amount field. */
		amountID: string;
	}

	let { fields, categories, amountID }: Props = $props();
	let saving = $state(false);

	const scan = new ReceiptScan({
		onDraft: async (draft, suggestion, isCurrent) => {
			const month = receiptMonth(fields, draft);
			const budget = canCompare(draft, month) ? await lookUpMonthBudget(month) : undefined;
			if (!isCurrent()) return;
			fields.comparedMonth = month;
			fillFromReceipt(fields, draft, suggestion, { budget, categories, said });
			said = false;
		}
	});

	const reading = $derived(scan.busy || fields.comparing);

	/** How long a date has to stay the same before its month is looked up. */
	const TYPING_MS = 400;
	let said = false;

	// The date decides whose budget the expense is saved in. Reads the scan too: the date
	// can change while its lookup runs. Waits for a "yes" that is being saved.
	$effect(() => {
		const { receipt, month } = fields;
		if (saving || !receipt?.currency) return;
		return untrack(() => {
			if (month === fields.comparedMonth) return;
			fields.comparedMonth = null;
			said = withdrawAmount(fields) || said;
			if (!fields.comparing) return;
			let current = true;
			const compare = async () => {
				const budget = await lookUpMonthBudget(month);
				if (!current) return;
				compareAgain(fields, receipt, budget, said);
				fields.comparedMonth = month;
				said = false;
			};
			const timer = setTimeout(() => void compare(), TYPING_MS);
			return () => {
				current = false;
				clearTimeout(timer);
			};
		});
	});
	$effect(() => () => scan.stop());
</script>

<SecondaryButton fullWidth disabled={scan.busy || saving} onclick={() => scan.start()}
	>{t('Scan receipt QR')}</SecondaryButton
>
<NativeInput
	type="file"
	class="hidden"
	accept="image/*"
	capture="environment"
	bind:ref={scan.photoInput}
	onchange={(e: Event) => scan.submitPhoto(e)}
/>
<SecondaryButton
	class="mt-2"
	fullWidth
	disabled={scan.busy || saving}
	onclick={() => scan.photoInput?.click()}>{t('Scan receipt photo')}</SecondaryButton
>
{#if scan.open}
	<div class="mt-3">
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={scan.video} class="w-full rounded-lg bg-black" playsinline muted></video>
		<SecondaryButton class="mt-2" fullWidth onclick={() => scan.stop()}
			>{t('Cancel scan')}</SecondaryButton
		>
	</div>
{/if}
<p class="text-sm text-muted-foreground" class:mt-2={reading} role="status">
	{reading ? t('Reading…') : ''}
</p>
{#if scan.needsPro}
	<p class="mt-2 text-sm" role="alert">
		{qrDetector()
			? t('Reading photos is a Pro feature. QR codes are free.')
			: t('Reading photos is a Pro feature.')}
		<a href="/settings/subscription" class="font-semibold underline">{t('See plans')}</a>
	</p>
{:else if scan.error}
	<p class="mt-2 text-sm text-danger" role="alert">{tLabel(scan.error)}</p>
{/if}
{#if fields.budgetQuestion}
	{#key fields.budgetQuestion}
		<BudgetCurrencyQuestion
			{fields}
			question={fields.budgetQuestion}
			disabled={scan.busy || scan.open}
			bind:saving
			{amountID}
		/>
	{/key}
{/if}
