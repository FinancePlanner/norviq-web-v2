<script lang="ts">
	// The company: a card beside the chart of a stock you do not hold, else a plain
	// section under the cards, with your notes beside it.
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import { NativeButton } from '#lib/components/norviq/index.js';
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import type { DetailViewModel } from '../detail.js';
	import FigureRows from './FigureRows.svelte';

	let {
		vm,
		card = false,
		onedit
	}: {
		vm: DetailViewModel;
		card?: boolean;
		/** Opens the form the notes are edited in; without it there are no notes. */
		onedit?: () => void;
	} = $props();

	/** The website, when it is one: a name to print and an address to open. */
	const website = $derived.by(() => {
		if (!/^https?:\/\//i.test(vm.website) || !URL.canParse(vm.website)) return null;
		return { value: new URL(vm.website).hostname.replace(/^www\./, ''), href: vm.website };
	});
	const facts = $derived<{ label: string; value: string; href?: string }[]>([
		{ label: t('Exchange'), value: vm.exchange || '—' },
		{ label: t('Industry'), value: tLabel(vm.industry) || '—' },
		{ label: t('Country'), value: vm.country || '—' },
		{ label: t('Listed'), value: tLabel(vm.ipo) || '—' },
		{ label: t('Shares outstanding'), value: vm.sharesOutstanding || '—' },
		{ label: t('Website'), ...(website ?? { value: '—' }) },
		// What the company reports in, not what the share trades in.
		{ label: t('Reporting currency'), value: vm.currency || '—' },
		...(vm.estimateCurrency && vm.estimateCurrency !== vm.currency
			? [{ label: t('Estimate currency'), value: vm.estimateCurrency }]
			: [])
	]);
	const title = $derived(t('About %@', vm.companyName));
</script>

{#if card && vm.hasProfile}
	<vigil.Panel class="stock-card stock-about-card" titleID="stock-about-title">
		<vigil.PanelHeader id="stock-about-title" {title} />
		<FigureRows rows={facts} />
	</vigil.Panel>
{:else if !card && (vm.hasProfile || onedit)}
	<div class={['about', onedit && 'with-notes']}>
		{#if vm.hasProfile}
			<section aria-labelledby="stock-about-title">
				<vigil.PanelHeader id="stock-about-title" {title} />
				<dl>
					{#each facts as fact (fact.label)}
						<div>
							<dt>{fact.label}</dt>
							<dd>
								{#if fact.href}
									<a href={fact.href} class="link-tint" target="_blank" rel="noopener noreferrer"
										>{fact.value}</a
									>
								{:else}{fact.value}{/if}
							</dd>
						</div>
					{/each}
				</dl>
			</section>
		{/if}
		{#if onedit}
			<section aria-labelledby="stock-notes-title">
				<vigil.PanelHeader id="stock-notes-title" title={t('Your notes')}>
					{#snippet trailing()}
						<NativeButton
							class="font-semibold text-foreground hover:underline"
							aria-label={`${t('Edit')}: ${t('Your notes')}`}
							onclick={onedit}>{t('Edit')}</NativeButton
						>
					{/snippet}
				</vigil.PanelHeader>
				{#if vm.notes}
					<p class="text-subhead [overflow-wrap:anywhere] whitespace-pre-line">{vm.notes}</p>
				{:else}
					<p class="text-subhead text-muted-foreground">{t('No notes yet.')}</p>
				{/if}
				{#if vm.category}
					<p class="mt-3 text-footnote text-muted-foreground">
						{t('Category: %@', tLabel(vm.category))}
					</p>
				{/if}
			</section>
		{/if}
	</div>
{/if}

<style>
	.about {
		display: grid;
		gap: var(--space-6) var(--card-gap, var(--card-pad));
		padding-top: var(--space-6);
		border-top: 1px solid var(--border);
	}
	dl {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-4);
		margin: 0;
	}
	dt {
		font-size: var(--text-footnote);
		line-height: var(--text-footnote--line-height);
		color: var(--muted-foreground);
	}
	dd {
		margin: 0;
		font-size: var(--text-subhead);
		line-height: var(--text-subhead--line-height);
		overflow-wrap: anywhere;
	}
	@media (min-width: 640px) {
		dl {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 1024px) {
		/* The columns of the chart and the cards beside it. */
		.about.with-notes {
			grid-template-columns: minmax(0, 1.62fr) minmax(0, 1fr);
		}
	}
</style>
