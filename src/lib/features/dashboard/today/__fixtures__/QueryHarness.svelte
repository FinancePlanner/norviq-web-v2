<script lang="ts">
	// Test harness: the root layout's QueryClientProvider, for pages that mount
	// MarketBriefShell (createQuery needs a client in context).
	import type { Component } from 'svelte';
	import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query';

	let { Page, props }: { Page: Component<any>; props: Record<string, unknown> } = $props();
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
</script>

<QueryClientProvider {client}>
	<Page {...props} />
</QueryClientProvider>
