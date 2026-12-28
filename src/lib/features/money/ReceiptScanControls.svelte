<script lang="ts">
	// The receipt buttons of Record spend and Quick Add, with the camera and what
	// went wrong. Fills in the fields of the form it is given. Loaded with Quick
	// Add, and by Record spend as its own chunk.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import type { ExpenseFields } from './expenses/expense-fields.svelte.js';
	import BudgetCurrencyQuestion from './BudgetCurrencyQuestion.svelte';
	import { fillFromReceipt, type ReceiptContext } from './receipt-fill.js';
	import { qrDetector } from './receipt-photo.js';
	import { ReceiptScan } from './receipt-scan.svelte.js';

	interface Props {
		fields: ExpenseFields;
		/** Asked when a receipt has been read. */
		context: () => ReceiptContext | Promise<ReceiptContext>;
		/** Told the new currency when the user changes the budget's. */
		onbudget?: (currency: string) => void;
		/** The form's amount field. */
		amountID: string;
	}

	let { fields, context, onbudget, amountID }: Props = $props();
	let saving = $state(false);

	const scan = new ReceiptScan({
		onDraft: async (draft, suggestion, isCurrent) => {
			const known = await context();
			if (isCurrent()) fillFromReceipt(fields, draft, suggestion, known);
		}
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
<p class="text-sm text-muted-foreground" class:mt-2={scan.busy} role="status">
	{scan.busy ? t('Reading…') : ''}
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
			{onbudget}
			{amountID}
		/>
	{/key}
{/if}
