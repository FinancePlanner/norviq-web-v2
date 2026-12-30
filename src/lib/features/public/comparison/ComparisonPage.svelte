<script lang="ts">
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import PublicMetaTags from '#lib/features/public/stock/PublicMetaTags.svelte';
	import PublicNav from '#lib/features/public/stock/PublicNav.svelte';
	import { t } from '#lib/i18n/context.svelte.js';
	import type { ComparisonPageVM } from './comparison.server.js';

	let { vm }: { vm: ComparisonPageVM } = $props();
</script>

<svelte:head>
	<title>{vm.documentTitle}</title>
	<PublicMetaTags
		title={vm.documentTitle}
		description={vm.description}
		canonicalURL={vm.canonicalURL}
		ogImageURL={vm.ogImageURL}
		robots="noindex,follow"
		locale={vm.locale === 'pt-PT' ? 'pt_PT' : 'en_US'}
	/>
</svelte:head>

<main id="main-content" class="mx-auto w-full max-w-xl px-6 py-10">
	<PublicNav logIn={t('Log in')} signUp={t('Sign up')} />
	<div class="flex items-start justify-between gap-4">
		<div class="min-w-0">
			<h1 class="text-2xl font-semibold">{vm.title}</h1>
			<p class="mt-1 text-muted-foreground">{vm.names}</p>
		</div>
		<a
			href={vm.otherLanguage.href}
			data-sveltekit-reload
			hreflang={vm.otherLanguage.code}
			lang={vm.otherLanguage.code}
			class="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-muted-foreground hover:text-foreground"
			>{vm.otherLanguage.label}</a
		>
	</div>

	<!-- The table below says the same in words. -->
	<img
		src={vm.imageURL}
		alt=""
		width="1080"
		height="1350"
		fetchpriority="high"
		class="mt-6 h-auto w-full rounded-[var(--radius)] border border-border"
	/>
	<div class="sr-only">
		<table>
			<caption>{vm.title}. {vm.date}.</caption>
			<thead>
				<tr>
					<td></td>
					{#each vm.companies as company (company.symbol)}
						<th scope="col">{company.name} ({company.symbol})</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				<tr>
					<th scope="row">{t('Last 12 months')}</th>
					{#each vm.companies as company (company.symbol)}<td>{company.period}</td>{/each}
				</tr>
				{#each vm.rows as row (row.label)}
					<tr>
						<th scope="row">{row.label}</th>
						{#each row.values as value, i (i)}<td>{value}</td>{/each}
					</tr>
				{/each}
			</tbody>
		</table>
		<p>{vm.note}</p>
	</div>

	<PrimaryButton href={vm.makeOwnURL} class="mt-6" fullWidth>{t('Make your own')}</PrimaryButton>
	<p class="mt-3 text-center text-sm text-muted-foreground">
		{t('Free with a Norviq account. Choose any two or three US companies.')}
	</p>
</main>
