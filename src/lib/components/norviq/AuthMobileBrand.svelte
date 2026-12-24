<script lang="ts">
	// components.AuthMobileBrand
	import { t } from '#lib/i18n/context.svelte.js';
	import BrandLogo from './BrandLogo.svelte';
</script>

<div class="auth-mobile-brand flex flex-col items-center gap-4 lg:hidden">
	<BrandLogo variant="full" />
	<p class="auth-brand-tagline">{t('Discipline creates freedom.')}</p>
</div>
