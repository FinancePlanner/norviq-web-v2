<script lang="ts">
	// The receipt buttons of Record spend and Quick Add, with the camera and what
	// went wrong. Fills in the fields of the form it is given. Loaded with Quick
	// Add, and by Record spend as its own chunk.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import NativeInput from '#lib/components/norviq/NativeInput.svelte';
	import SecondaryButton from '#lib/components/norviq/SecondaryButton.svelte';
	import type { ExpenseFields } from './expenses/expense-fields.svelte.js';
	import { fillFromReceipt, type ReceiptContext } from './receipt-fill.js';
	import { ReceiptScan } from './receipt-scan.svelte.js';

	interface Props {
		fields: ExpenseFields;
		/** Asked when a receipt has been read. */
		context: () => ReceiptContext | Promise<ReceiptContext>;
	}

	let { fields, context }: Props = $props();

	const scan = new ReceiptScan({
		onDraft: async (draft, suggestion) =>
			fillFromReceipt(fields, draft, suggestion, await context())
	});
	$effect(() => () => scan.stop());
</script>

<SecondaryButton fullWidth disabled={scan.busy} onclick={() => scan.start()}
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
	disabled={scan.busy}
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
		{t('Reading photos is a Pro feature. QR codes are free.')}
		<a href="/settings/subscription" class="font-semibold underline">{t('See plans')}</a>
	</p>
{:else if scan.error}
	<p class="mt-2 text-sm text-danger" role="alert">{tLabel(scan.error)}</p>
{/if}
