<script lang="ts">
	// What a scanned receipt says that the form does not show: seller, tax ID,
	// currency, totals and date. The server saves them with the expense
	// (receiptMetadataFromForm), so the VAT trail is kept.
	import type { ReceiptDraft } from './types.js';

	let { receipt }: { receipt: ReceiptDraft | null } = $props();
</script>

{#if receipt}
	<input type="hidden" name="receipt_source" value={receipt.source} />
	<input type="hidden" name="receipt_merchant" value={receipt.merchant ?? ''} />
	<input type="hidden" name="receipt_tax_id" value={receipt.taxId ?? ''} />
	<input type="hidden" name="receipt_currency" value={receipt.currency ?? ''} />
	<input type="hidden" name="receipt_total" value={receipt.total ?? ''} />
	<input type="hidden" name="receipt_vat_total" value={receipt.taxTotal ?? ''} />
	<input type="hidden" name="receipt_issued_on" value={receipt.date ?? ''} />
{/if}
