<script lang="ts">
	// Example of a module whose data is streamed. One Module stays mounted and its `state`
	// follows the promise. A Module in each branch of {#await} would be a new card for every
	// promise: it loses the focus, says nothing to a screen reader and fades in again.
	// `error` is for a module that has nothing to show. When a refresh fails while data is on
	// screen, keep the data and set `meta.stale` instead.
	import { untrack, type Snippet } from 'svelte';
	import * as intelligence from '#lib/components/norviq/vigil/intelligence.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';

	type Row = { name: string; change: number };
	let {
		rows,
		onRetry,
		tabs
	}: { rows: Promise<Row[]>; onRetry: () => Promise<unknown>; tabs?: Snippet } = $props();

	let view = $state<intelligence.ModuleState>({ kind: 'loading' });
	let shown = $state<Row[]>([]);

	// The effect below does not run on the server, where a rejection that nobody handles ends
	// the process. {#await} has this guard built in, and SvelteKit guards the promises of a
	// server `load`. The promises of a universal `load` or, as here, of the page itself have no
	// guard. In a universal `load`, add it there: the promise can fail before this renders.
	untrack(() => rows).catch(() => {});

	$effect(() => {
		let outdated = false;
		view = { kind: 'loading' };
		rows.then(
			(next) => {
				if (outdated) return;
				shown = next;
				view = { kind: 'ready' };
			},
			() => {
				if (outdated) return;
				view = { kind: 'error', message: 'This sample could not be loaded.', onRetry };
			}
		);
		return () => {
			outdated = true;
		};
	});
</script>

<intelligence.Module
	title="Streamed sample"
	code="SMPL"
	span="large"
	minHeight="18rem"
	state={view}
	{tabs}
	meta={view.kind === 'ready'
		? {
				source: 'Sample source',
				asOf: '2026-09-30',
				updatedAt: '2026-10-01T06:00:00Z',
				cadence: 'quarterly',
				stale: false
			}
		: undefined}
>
	<vigil.DataTable>
		<thead><tr><th>Holder</th><th>Change</th></tr></thead>
		<tbody>
			{#each shown as row (row.name)}
				<tr>
					<td>{row.name}</td>
					<td><vigil.DeltaText fraction={row.change} basis="since last quarter" /></td>
				</tr>
			{/each}
		</tbody>
	</vigil.DataTable>
</intelligence.Module>
