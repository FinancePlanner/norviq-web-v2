// The Intelligence module and its parts:
// `import * as intelligence from '#lib/components/norviq/vigil/intelligence.js'`
// Not in ./index.js: nearly every page loads that one, and all of it in one chunk, so each of
// them would load the module as soon as one page shows it.
export {
	default as Module,
	type ModuleMetric,
	type ModuleProps,
	type ModuleState
} from './Module.svelte';
export { default as ModuleGrid } from './ModuleGrid.svelte';
export { default as RegimeBadge } from './RegimeBadge.svelte';
export { default as InsightLine } from './InsightLine.svelte';
export { default as SourceFooter } from './SourceFooter.svelte';
