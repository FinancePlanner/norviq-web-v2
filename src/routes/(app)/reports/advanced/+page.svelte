<script lang="ts">
	// reports.AdvancedPage
	import { locale, t as tr, tLabel } from '#lib/i18n/context.svelte.js';
	import { readableDates } from '#lib/as-of.js';
	import MetaLine from '#lib/components/norviq/MetaLine.svelte';
	import { enhance } from '$app/forms';
	import * as vigil from '#lib/components/norviq/vigil/index.js';
	import {
		CheckboxField,
		Field,
		PrimaryButton,
		SecondarySubmitButton,
		SegmentedControl,
		SelectField,
		SubmitButton,
		TextareaField,
		withSpinner
	} from '#lib/components/norviq/index.js';
	import { reportTabs } from '#lib/features/insights/reports/cards.js';
	import { scheduleState } from '#lib/features/insights/reports/types.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const vm = $derived(data.vm);
	const templateOptions = $derived(vm.templates.map((t) => ({ value: t.id, label: t.input.name })));
	const blockChoices = [
		{ value: 'key_metrics', label: tr('Key metrics'), checked: true },
		{ value: 'holdings', label: tr('Holdings'), checked: true },
		{ value: 'allocation', label: tr('Allocation'), checked: true },
		{ value: 'performance', label: tr('Performance'), checked: true },
		{ value: 'retirement_forecast', label: tr('Retirement'), checked: false },
		{ value: 'hypothetical_comparison', label: tr('What-if comparison'), checked: false }
	];
</script>

<svelte:head>
	<title>{tr('Reporting center')} - Norviq</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="app-page-content vigil-canvas-page advanced-reporting reports-modern-page">
	<vigil.ModernPageHeader title={tr('Reporting center')} />
	<div class="[&_a]:whitespace-nowrap [&>nav]:flex-wrap">
		<SegmentedControl items={reportTabs()} activePath="/reports/advanced" />
	</div>
	{#if vm.notice}
		<div
			class="mt-5 rounded-lg border border-success/25 bg-success/10 px-4 py-3 text-sm"
			role="status"
		>
			{tLabel(vm.notice)}
		</div>
	{/if}
	{#if vm.error}
		<div
			class="mt-5 rounded-lg border border-danger/25 bg-danger/10 px-4 py-3 text-sm"
			role="alert"
		>
			{tLabel(vm.error)}
		</div>
	{/if}
	<!-- Unreachable while the route is gated (see Go's comment); kept as the product promise. -->
	{#if !vm.isPro}
		<section class="glass-card mt-6 p-6">
			<p class="font-semibold">{tr('Advanced reporting is included with Pro')}</p>
			<p class="mt-2 max-w-2xl text-sm text-muted-foreground">
				{tr(
					'Existing templates and generated files remain readable after a downgrade. Schedules pause until Pro is restored.'
				)}
			</p>
			<PrimaryButton href="/settings/subscription" class="mt-5 inline-flex" fullWidth
				>{tr('View Pro')}</PrimaryButton
			>
		</section>
	{/if}
	<div class="mt-6">
		<vigil.CommandSplit class="flex flex-col gap-(--card-pad)">
			<vigil.CommandSplitMain>
				<vigil.Panel class="rounded-lg p-5 md:p-6" titleID="templates-title">
					<div class="flex items-start justify-between gap-4">
						<div>
							<h2 id="templates-title" class="nq-panel-title">{tr('Report templates')}</h2>
							<p class="mt-1 text-sm text-muted-foreground">
								{tr('Choose the sections and portfolios each report captures.')}
							</p>
						</div>
						<span class="text-sm text-muted-foreground"
							>{tr('%@ templates', vm.templates.length)}</span
						>
					</div>
					<div class="mt-5 grid gap-3 sm:grid-cols-2">
						{#each vm.templates as item (item.id)}
							<article class="rounded-lg border border-current/10 p-4">
								<div class="flex items-start justify-between gap-3">
									<div>
										<h3 class="font-semibold">{item.input.name}</h3>
										<p class="mt-1 text-sm text-muted-foreground">
											{tLabel(item.input.description) ?? ''}
										</p>
									</div>
									<span class="text-xs text-muted-foreground">r{item.revision}</span>
								</div>
								<MetaLine
									class="mt-4 text-xs text-muted-foreground"
									items={[
										tr('%@ sections', item.input.blocks?.length ?? 0),
										item.input.pageSettings.size,
										item.input.pageSettings.orientation
									]}
								/>
								{#if vm.isPro}
									<form method="post" action="?/runs" class="mt-4" use:enhance={withSpinner()}>
										<input type="hidden" name="template" value={item.id} />
										<div class="flex flex-wrap items-center gap-2">
											<CheckboxField
												name="format"
												label="PDF"
												value="pdf"
												checked
												wrapperClass="text-xs"
											/>
											<CheckboxField
												name="format"
												label={tr('Excel')}
												value="xlsx"
												checked
												wrapperClass="text-xs"
											/>
											<SecondarySubmitButton class="ml-auto"
												>{tr('Generate now')}</SecondarySubmitButton
											>
										</div>
									</form>
								{/if}
							</article>
						{/each}
						{#if vm.templates.length === 0}
							<div
								class="rounded-lg border border-dashed border-current/20 p-8 text-center sm:col-span-2"
							>
								<p class="font-medium">{tr('No templates yet')}</p>
								<p class="mt-2 text-sm text-muted-foreground">
									{tr('Create a reusable report layout to begin.')}
								</p>
							</div>
						{/if}
					</div>
				</vigil.Panel>
			</vigil.CommandSplitMain>
			<vigil.CommandSplitAside>
				<vigil.Panel class="rounded-lg p-5 md:p-6" titleID="builder-title">
					<h2 id="builder-title" class="nq-panel-title">{tr('New template')}</h2>
					<form
						method="post"
						action="?/templates"
						class="mt-5 space-y-4"
						use:enhance={withSpinner()}
					>
						<Field
							label={tr('Template name')}
							name="name"
							type="text"
							placeholder={tr('Quarterly portfolio review')}
							required
							class="w-full"
							wrapperClass="block text-sm"
						/>
						<label class="block text-sm"
							><span class="mb-2 block font-medium">{tr('Description')}</span><TextareaField
								name="description"
								placeholder={tr('Purpose and audience')}
								class="min-h-20"
								aria-label={tr('Template description')}
							/></label
						>
						<div>
							<p class="text-sm font-medium">{tr('Portfolios')}</p>
							<div class="mt-2 space-y-2">
								{#each vm.portfolios as item (item.id)}
									<label class="flex items-center gap-3 rounded-xl bg-current/5 px-3 py-2 text-sm"
										><CheckboxField
											name="portfolio"
											value={item.id}
											checked={item.mode === 'actual'}
											aria-label={item.name}
										/><span>{item.name}</span><span
											class="ml-auto text-xs text-muted-foreground capitalize"
											>{tLabel(item.mode)}</span
										></label
									>
								{/each}
							</div>
						</div>
						<fieldset>
							<legend class="text-sm font-medium">{tr('Sections')}</legend>
							<div class="mt-2 grid grid-cols-2 gap-2">
								{#each blockChoices as choice (choice.value)}
									<CheckboxField
										name="block"
										label={tLabel(choice.label)}
										value={choice.value}
										checked={choice.checked}
										wrapperClass="rounded-xl bg-current/5 px-3 py-2 text-sm"
									/>
								{/each}
							</div>
						</fieldset>
						<div class="grid grid-cols-2 gap-3">
							<SelectField
								name="theme"
								label={tr('Theme')}
								class="w-full"
								wrapperClass="block text-sm"
								options={[
									{ value: 'norviq_light', label: tr('Norviq light') },
									{ value: 'midnight', label: tr('Midnight') },
									{ value: 'advisor', label: tr('Advisor') }
								]}
							/><SelectField
								name="page"
								label={tr('Page')}
								class="w-full"
								wrapperClass="block text-sm"
								options={[
									{ value: 'a4', label: 'A4' },
									{ value: 'letter', label: tr('Letter') }
								]}
							/>
						</div>
						<SubmitButton fullWidth disabled={!vm.isPro}>{tr('Save template')}</SubmitButton>
					</form>
				</vigil.Panel>
			</vigil.CommandSplitAside>
		</vigil.CommandSplit>
	</div>
	<div class="grid gap-(--card-pad) xl:grid-cols-2">
		<section class="glass-card p-5 md:p-6" aria-labelledby="schedules-title">
			<h2 id="schedules-title" class="nq-panel-title">{tr('Schedules')}</h2>
			<div class="mt-4 space-y-3">
				{#each vm.schedules as item (item.id)}
					<div class="rounded-lg bg-current/5 px-4 py-3">
						<div class="flex justify-between gap-3">
							<div>
								<p class="font-medium">{item.input.name}</p>
								<MetaLine
									class="mt-1 text-xs text-muted-foreground capitalize"
									items={[
										item.input.recurrence.frequency,
										(item.input.outputFormats ?? []).join(' + ')
									]}
								/>
							</div>
							<span class="text-xs text-muted-foreground"
								>{readableDates(tLabel(scheduleState(item)), locale())}</span
							>
						</div>
					</div>
				{/each}
				{#if vm.schedules.length === 0}
					<p class="text-sm text-muted-foreground">{tr('No report schedules.')}</p>
				{/if}
			</div>
			{#if vm.templates.length > 0 && vm.isPro}
				<form
					method="post"
					action="?/schedules"
					class="mt-5 grid gap-3 sm:grid-cols-2"
					use:enhance={withSpinner()}
				>
					<Field
						label={tr('Schedule name')}
						name="name"
						type="text"
						placeholder={tr('Monthly review')}
						required
						class="w-full"
						wrapperClass="block text-sm"
					/>
					<SelectField
						name="template"
						label={tr('Template')}
						class="w-full"
						wrapperClass="block text-sm"
						options={templateOptions}
					/>
					<SelectField
						name="frequency"
						label={tr('Frequency')}
						class="w-full"
						wrapperClass="block text-sm"
						options={[
							{ value: 'monthly', label: tr('Monthly') },
							{ value: 'weekly', label: tr('Weekly') },
							{ value: 'quarterly', label: tr('Quarterly') },
							{ value: 'yearly', label: tr('Yearly') }
						]}
					/>
					<Field
						name="time"
						label={tr('Local time')}
						type="time"
						value="08:00"
						required
						class="w-full"
						wrapperClass="block text-sm"
					/>
					<div class="flex items-center gap-4 text-sm">
						<CheckboxField name="format" label="PDF" value="pdf" checked /><CheckboxField
							name="format"
							label={tr('Excel')}
							value="xlsx"
							checked
						/>
					</div>
					<SecondarySubmitButton>{tr('Create schedule')}</SecondarySubmitButton>
				</form>
			{/if}
		</section>
		<section class="glass-card p-5 md:p-6" aria-labelledby="history-title">
			<h2 id="history-title" class="nq-panel-title">{tr('Generated files')}</h2>
			<div class="mt-4 space-y-3">
				{#each vm.runs as run (run.id)}
					<div class="rounded-lg border border-current/10 px-4 py-3">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<div>
								<p class="font-medium capitalize">{run.status.replaceAll('_', ' ')}</p>
								<p class="mt-1 text-xs text-muted-foreground">
									{readableDates(tLabel(run.createdAt), locale())}
								</p>
							</div>
							<div class="flex flex-wrap gap-2">
								{#each run.artifacts ?? [] as artifact (artifact.id)}
									<a
										class="btn-secondary"
										href={'/reports/advanced/artifacts/' + artifact.id}
										data-sveltekit-reload>{artifact.format.toUpperCase()}</a
									>
								{/each}
							</div>
						</div>
						{#if run.failureReason}
							<p class="mt-2 text-xs text-danger">{tLabel(run.failureReason)}</p>
						{/if}
					</div>
				{/each}
				{#if vm.runs.length === 0}
					<p class="text-sm text-muted-foreground">
						{tr('Generated PDF and Excel files will appear here for 90 days.')}
					</p>
				{/if}
			</div>
		</section>
	</div>
	<p class="mt-5 text-xs text-muted-foreground">
		{tr(
			'Downloads use private, expiring links. Generated file metadata remains available for one year.'
		)}
	</p>
</div>
