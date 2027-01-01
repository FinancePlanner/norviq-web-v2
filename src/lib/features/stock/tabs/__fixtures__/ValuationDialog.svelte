<script lang="ts">
	// The dialog as the stock page has it.
	import * as dialog from '#lib/components/norviq/tui/dialog/index.js';
	import { panels } from '../../panels.svelte.js';
	import ValuationPanel from '../ValuationPanel.svelte';
</script>

<dialog.Dialog id="valuation-action-dialog">
	<dialog.Content><ValuationPanel result={panels.valuation} /></dialog.Content>
</dialog.Dialog>
