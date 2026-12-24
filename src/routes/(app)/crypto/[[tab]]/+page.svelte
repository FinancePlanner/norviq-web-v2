<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import CryptoPage from '#lib/features/planning-tools/crypto/CryptoPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{t('Crypto')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<CryptoPage vm={data.vm} />
