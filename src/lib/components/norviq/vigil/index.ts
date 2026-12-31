// internal/components/vigil: `import * as vigil from '#lib/components/norviq/vigil/index.js'`
// then <vigil.Panel>, <vigil.ModernPageHeader>, … (same names as the Go package).
export { default as Panel } from './Panel.svelte';
export { default as PanelHeader } from './PanelHeader.svelte';
export { default as MetricStrip } from './MetricStrip.svelte';
export { default as Metric } from './Metric.svelte';
export { default as Hero, heroFormat } from './Hero.svelte';
export { default as HeroDelta } from './HeroDelta.svelte';
export { default as InsetList } from './InsetList.svelte';
export { default as ListRow } from './ListRow.svelte';
export { default as RowTrailing } from './RowTrailing.svelte';
export { default as DataTable } from './DataTable.svelte';
export { default as TerminalLine } from './TerminalLine.svelte';
export { default as ModernPageHeader } from './ModernPageHeader.svelte';
export { default as ModernPage } from './ModernPage.svelte';
export { default as CanvasPage } from './CanvasPage.svelte';
export { default as DeckPage } from './DeckPage.svelte';
export { default as DocumentPage } from './DocumentPage.svelte';
export { default as CommandDeck } from './CommandDeck.svelte';
export { default as CommandSplit } from './CommandSplit.svelte';
export { default as CommandSplitMain } from './CommandSplitMain.svelte';
export { default as CommandSplitAside } from './CommandSplitAside.svelte';
export { default as SettingsShell, backLinkText } from './SettingsShell.svelte';
export { default as AuthShell } from './AuthShell.svelte';
export { default as AuthBrandColumn } from './AuthBrandColumn.svelte';
export { default as AuthFormColumn } from './AuthFormColumn.svelte';
export { default as RangeControl } from './RangeControl.svelte';
export { default as MoneyText } from './MoneyText.svelte';
export { default as DeltaText } from './DeltaText.svelte';
export { default as AsOf } from './AsOf.svelte';
export { default as Section } from './Section.svelte';
export { default as ErrorRetry } from './ErrorRetry.svelte';
export { default as SourceFooter } from './SourceFooter.svelte';
export { default as RegimeBadge } from './RegimeBadge.svelte';
export { default as InsightLine } from './InsightLine.svelte';
export {
	default as Module,
	type ModuleMetric,
	type ModuleProps,
	type ModuleState
} from './Module.svelte';
export { default as ModuleGrid } from './ModuleGrid.svelte';
