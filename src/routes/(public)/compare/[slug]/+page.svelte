<script lang="ts">
	import ComparisonPage from '#lib/features/public/comparison/ComparisonPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ComparisonPage vm={data} />
