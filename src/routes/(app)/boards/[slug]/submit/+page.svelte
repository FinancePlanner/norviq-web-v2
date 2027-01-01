<script lang="ts">
	// Port of norviq-web internal/pages/boards/boards.templ SubmitPage.
	import { t } from '#lib/i18n/context.svelte.js';
	import { enhance } from '$app/forms';
	import {
		Field,
		SelectField,
		SubmitButton,
		TextareaField,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import Banners from '#lib/features/social/boards/Banners.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Post - {data.board.name} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-document-page boards-page">
	<vigil.ModernPageHeader
		title={t('Post to %@', data.board.name)}
		subtitle={t('Link something worth reading, ask a question, or show what you built.')}
	/>
	<Banners viewer={data.viewer} errorText={form?.error ?? ''} />
	{#key form}
		<form
			method="post"
			action={'/boards/' + data.board.slug + '/submit'}
			class="glass-card dash-panel max-w-2xl space-y-4"
			use:enhance={withSpinner(
				() =>
					async ({ update }) =>
						update({ reset: false })
			)}
		>
			<SelectField name="kind" label={t('Kind')} options={form?.kindOptions ?? data.kindOptions} />
			<Field name="title" label={t('Title')} value={form?.title ?? ''} required />
			<Field
				name="url"
				label={t('Link')}
				type="url"
				value={form?.url ?? ''}
				placeholder="https://"
				description={t('Only for link posts.')}
			/>
			<TextareaField
				name="body"
				label={t('Text')}
				value={form?.body ?? ''}
				rows={6}
				description={t('Optional for links.')}
			/>
			<Field
				name="tags"
				label={t('Tags')}
				value={form?.tags ?? ''}
				placeholder={t('dividends, etf')}
				description={t('Up to 5, comma separated.')}
			/>
			<div class="flex gap-3">
				<SubmitButton class="h-auto">{t('Post')}</SubmitButton>
				<a href={'/boards/' + data.board.slug} class="btn-secondary px-4">{t('Cancel')}</a>
			</div>
		</form>
	{/key}
</div>
