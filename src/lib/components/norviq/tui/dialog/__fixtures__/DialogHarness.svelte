<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as dialog from '../index.js';

	let { children, hideCloseButton = false }: { children: Snippet; hideCloseButton?: boolean } =
		$props();
</script>

<dialog.Dialog open>
	<dialog.Content {hideCloseButton}>{@render children()}</dialog.Content>
</dialog.Dialog>
