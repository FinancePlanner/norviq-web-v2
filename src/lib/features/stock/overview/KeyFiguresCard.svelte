<script lang="ts">
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import type { DetailViewModel } from '../detail.js';
	import { keyFigures } from '../key-figures.js';
	import FigureRows from './FigureRows.svelte';

	let { vm, isPro }: { vm: DetailViewModel; isPro: boolean } = $props();
</script>

<vigil.Panel class="stock-card" titleID="stock-figures-title">
	<vigil.PanelHeader id="stock-figures-title" title={t('Key figures')} />
	<FigureRows rows={keyFigures(vm, isPro, locale(), t)} />
</vigil.Panel>
