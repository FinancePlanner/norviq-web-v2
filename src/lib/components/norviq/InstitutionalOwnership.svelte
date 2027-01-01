<script lang="ts">
	// components.InstitutionalOwnership(vm) — no-op when !vm.present.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import { institutionalSummaryLabel, type InstitutionalVM } from './market-signals.js';

	let { vm }: { vm: InstitutionalVM } = $props();
</script>

{#if vm.present}
	<div data-market-signal="institutional">
		<p class="text-sm text-muted-foreground">{tLabel(institutionalSummaryLabel(vm))}</p>
		{#if vm.holders.length > 0}
			<table class="mt-4 w-full text-left text-sm">
				<thead class="text-muted-foreground">
					<tr>
						<th scope="col" class="py-2 font-medium">{t('Holder')}</th>
						<th scope="col" class="py-2 text-right font-medium">{t('Shares')}</th>
						<th scope="col" class="py-2 text-right font-medium">{t('Change')}</th>
					</tr>
				</thead>
				<tbody>
					{#each vm.holders as holder, i (i)}
						<tr class="border-t border-border">
							<td class="py-2">{holder.name}</td>
							<td class="py-2 text-right tabular-nums">{holder.shares}</td>
							<td class={['py-2 text-right tabular-nums', holder.changeTone]}>{holder.change}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	</div>
{/if}
