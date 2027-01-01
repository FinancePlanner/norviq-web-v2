<script lang="ts">
	// /research (internal/pages/research/page.templ + memo.templ savedMemos).
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import Field from '#lib/components/norviq/Field.svelte';
	import TextareaField from '#lib/components/norviq/TextareaField.svelte';
	import VaultTextField from '#lib/components/norviq/VaultTextField.svelte';
	import SubmitButton from '#lib/components/norviq/SubmitButton.svelte';
	import SecondarySubmitButton from '#lib/components/norviq/SecondarySubmitButton.svelte';
	import EmptyState from '#lib/components/norviq/EmptyState.svelte';
	import EmptyStateInline from '#lib/components/norviq/EmptyStateInline.svelte';
	import ToastBanner from '#lib/components/norviq/ToastBanner.svelte';
	import FormErrorBanner from '#lib/components/norviq/FormErrorBanner.svelte';
	import { withSpinner } from '#lib/components/norviq/index.js';
	import { postAndFollow } from '#lib/features/planning-tools/research/form-follow.js';

	let { data, form } = $props();
	const vm = $derived(data.vm);
	// Go: research.Feedback(vm) in #research-feedback; a failed submit swaps in its error only.
	const success = $derived(form?.error ? '' : vm.successMessage);
	const error = $derived(form?.error ?? vm.errorMessage);
</script>

<svelte:head>
	<title>{t('Research')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-canvas-page research-page research-modern-page">
	<vigil.ModernPageHeader title={t('Research notes')} />
	<div id="research-feedback">
		<ToastBanner message={tLabel(success)} />
		<FormErrorBanner message={tLabel(error)} />
	</div>
	<form method="get" action="/research" class="mt-4 flex flex-wrap gap-3">
		<Field
			name="symbol"
			value={vm.filterSymbol}
			placeholder={t('Filter symbol')}
			class="min-h-11 min-w-[140px]"
			aria-label={t('Filter by symbol')}
		/>
		<SecondarySubmitButton class="min-h-11 px-4">{t('Filter')}</SecondarySubmitButton>
		{#if vm.filterSymbol}
			<a href="/research" class="btn-secondary min-h-11 px-4">{t('Clear')}</a>
		{/if}
	</form>
	<div class="vigil-command-split mt-6 flex flex-col gap-(--card-pad)">
		<div class="vigil-command-split-main">
			<section class="flex flex-col gap-(--card-pad)" aria-label={t('Saved memos')}>
				<h2 class="nq-panel-title">{t('Saved memos')}</h2>
				{#if vm.savedMemos.length === 0}
					<EmptyStateInline
						title={t('No saved memos')}
						description={t(
							'Ask Q for a DD on a holding, for example /dd GRAB, then save the memo.'
						)}
						actionLabel={t('Ask Q')}
						actionHref="/assistant"
					/>
				{/if}
				{#each vm.savedMemos as memo (memo.id)}
					<article class="glass-card dash-panel p-5">
						<h3 class="nq-panel-title">
							<a href={'/research/memos/' + memo.id}>{memo.title}</a>
						</h3>
						<MetaLine
							class="mt-1 text-xs font-bold text-muted-foreground"
							items={[memo.symbol, memo.createdAt]}
						/>
						<p class="mt-2 text-sm text-muted-foreground">{tLabel(memo.verdict)}</p>
					</article>
				{/each}
			</section>
			<h2 class="nq-panel-title mt-2!">{t('Notes')}</h2>
			<div class="vigil-dense-list gap-(--card-pad)!">
				{#if vm.notes.length === 0}
					<EmptyState
						title={t('No research notes yet')}
						description={t('Capture thesis, risks, and catalysts for your holdings.')}
					/>
				{/if}
				{#each vm.notes as note (note.id)}
					<article class="glass-card dash-panel p-6">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div>
								<h2 class="nq-panel-title">{note.title}</h2>
								<p class="mt-1 text-xs font-bold text-muted-foreground">{note.symbol}</p>
							</div>
							<form
								method="POST"
								action={'/research/' + note.id + '/delete'}
								onsubmit={postAndFollow}
							>
								<input type="hidden" name="id" value={note.id} />
								<SecondarySubmitButton class="px-3 py-1 text-xs text-[var(--color-danger)]"
									>{t('Delete')}</SecondarySubmitButton
								>
							</form>
						</div>
						<p class="mt-4 text-sm leading-relaxed">{note.thesis}</p>
						{#if note.risks}
							<p class="mt-3 text-sm">
								<span class="font-semibold">{t('Risks:')}</span>
								{note.risks}
							</p>
						{/if}
						{#if note.catalyst}
							<p class="mt-2 text-sm">
								<span class="font-semibold">{t('Catalysts:')}</span>
								{note.catalyst}
							</p>
						{/if}
					</article>
				{/each}
			</div>
		</div>
		<vigil.CommandSplitAside>
			<vigil.Panel class="p-6">
				<form
					class="flex flex-col gap-4"
					method="POST"
					action="/research"
					use:enhance={withSpinner()}
				>
					<h2 class="nq-panel-title">{t('New note')}</h2>
					<VaultTextField
						label={t('Symbol')}
						name="symbol"
						inputType="text"
						placeholder="AAPL"
						value={vm.filterSymbol}
						required
					/>
					<VaultTextField
						label={t('Title')}
						name="title"
						inputType="text"
						placeholder={t('Optional title')}
						value=""
					/>
					<TextareaField
						id="thesis"
						name="thesis"
						label={t('Thesis')}
						placeholder={t('Investment thesis…')}
						required
						class="min-h-28"
						wrapperClass="space-y-2"
					/>
					<TextareaField
						id="risks"
						name="risks"
						label={t('Risks')}
						placeholder={t('Key risks…')}
						class="min-h-20"
						wrapperClass="space-y-2"
					/>
					<TextareaField
						id="catalysts"
						name="catalysts"
						label={t('Catalysts')}
						placeholder={t('Upcoming catalysts…')}
						class="min-h-20"
						wrapperClass="space-y-2"
					/>
					<SubmitButton class="w-auto px-6">{t('Save note')}</SubmitButton>
				</form>
			</vigil.Panel>
		</vigil.CommandSplitAside>
	</div>
</div>
