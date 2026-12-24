<script lang="ts">
	// oauth.go renderOAuthPageError: the sign-in page (AuthLayout) with the message.
	import { t } from '#lib/i18n/context.svelte.js';
	import AuthLayout from '#lib/features/auth-onboarding/AuthLayout.svelte';
	import AuthMeta from '#lib/features/auth-onboarding/AuthMeta.svelte';
	import LoginPage from '#lib/features/auth-onboarding/LoginPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const result = $derived.by(() => {
		if (form) return form;
		const d = data as { error?: string; next?: string };
		return typeof d.error === 'string' ? { error: d.error, next: d.next ?? '' } : null;
	});
</script>

<AuthMeta
	title={t('Sign in - Norviq')}
	keywords="Sign in - Norviq"
	description={t('Securely access your Norviq account.')}
/>
<AuthLayout>
	<LoginPage isSignup={false} errorMessage={result?.error ?? ''} nextPath={result?.next ?? ''} />
</AuthLayout>
