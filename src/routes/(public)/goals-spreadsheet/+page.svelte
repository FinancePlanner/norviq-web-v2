<script lang="ts">
	import PrimaryButton from '#lib/components/norviq/PrimaryButton.svelte';
	import { absolute } from '#lib/features/public/legal/legal.js';
	import { locale, t } from '#lib/i18n/context.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// The server writes these files (cmd/goals-template): see docs/DEPLOY.md.
	const suffix = $derived(locale() === 'pt-PT' ? '-pt' : '');
	const title = $derived(t('What your goals cost each month, in a spreadsheet'));
	const description = $derived(
		t(
			'Write down what you want, what it costs and by when. The sheet says what to put aside each month, and whether the money you have covers it.'
		)
	);
	const canonical = $derived(absolute(data.publicBase, data.path));
	const ogImage = $derived(absolute(data.publicBase, '/static/images/og.png'));
</script>

<svelte:head>
	<title>{title} - Norviq</title>
	<meta name="description" content={description} />
	<meta name="robots" content="index,follow,max-image-preview:large" />
	<link rel="canonical" href={canonical} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Norviq" />
	<meta property="og:url" content={canonical} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={ogImage} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:site" content="@NorviqPlanner" />
</svelte:head>

<main id="main-content">
	<div class="text">
		<a href="/" class="home">← Norviq</a>
		<h1>{title}</h1>
		<p>{description}</p>
		<p>{t('It is free, and it asks for no email address.')}</p>
		<PrimaryButton
			href="/static/downloads/norviq-goals{suffix}.xlsx"
			download="norviq-goals{suffix}.xlsx"
			class="min-h-11">{t('Download the spreadsheet')}</PrimaryButton
		>
		<p class="works">{t('An .xlsx file, for Excel, Numbers and Google Sheets.')}</p>
		<p class="more">
			{t('Norviq fills this in from your own spending.')}
			<a href="/signup">{t('Create a free account')}</a>
		</p>
	</div>
	<img
		src="/static/images/goals-spreadsheet{suffix}.webp"
		alt={t(
			'The spreadsheet, filled in with an example: two goals, and what each one costs a month.'
		)}
		width="1247"
		height="1600"
	/>
</main>

<style>
	main {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: var(--space-8) 4rem;
		align-items: start;
		max-width: 72rem;
		margin-inline: auto;
		padding: 4rem 1.5rem;
	}
	.text {
		display: grid;
		gap: var(--space-4);
		justify-items: start;
		max-width: 32rem;
	}
	h1 {
		font-size: var(--text-title1);
		font-weight: 700;
		line-height: 1.2;
		letter-spacing: -0.02em;
		text-wrap: balance;
	}
	p {
		margin: 0;
		line-height: 1.5;
	}
	.home,
	.works {
		color: var(--muted-foreground);
		font-size: var(--text-footnote);
	}
	.more {
		margin-top: var(--space-4);
	}
	.more a {
		text-decoration: underline;
	}
	img {
		width: 100%;
		height: auto;
		border: 1px solid var(--hairline);
		border-radius: var(--radius-control);
	}
</style>
