<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
	import AuthMeta from '#lib/features/auth-onboarding/AuthMeta.svelte';
	import LoginPage from '#lib/features/auth-onboarding/LoginPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<AuthMeta
	title={t('Sign in - Norviq')}
	keywords="Norviq sign in"
	description={t('Securely access your Norviq account.')}
/>
<LoginPage
	isSignup={false}
	errorMessage={form && 'error' in form ? form.error : data.error}
	infoMessage={data.info}
	mfaOpen={data.mfaOpen}
	nextPath={data.next}
	mfa={form && 'mfa' in form ? form.mfa : null}
	vig3DModelURL={data.vig3DModelURL}
/>
