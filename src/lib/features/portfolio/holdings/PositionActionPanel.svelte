<script lang="ts">
	// pages/portfolio/position_modals.templ: EditPositionPanel, SellPositionPanel
	// and PriceAlertPanel — whichever the last position action answered. The
	// form posts go through `onsubmit(form, method, url)`, the hx-delete
	// buttons through `onrequest(method, url)` after the same confirm prompt.
	import { t, tLabel } from '#lib/i18n/context.svelte.js';
	import {
		Field,
		FormErrorBanner,
		NativeButton,
		ProGateOverlay,
		SelectField,
		SubmitButton,
		TextareaField,
		VaultTextField
	} from '#lib/components/norviq/index.js';
	import { closeDialog } from '#lib/components/norviq/tui/dialog/index.js';
	import { oneAtATime, positionActionURL } from './client.js';
	import type { PositionActionResult } from './types.js';

	type Panel = Exclude<PositionActionResult, { redirect: string } | { panel: 'add' }>;
	type Method = 'POST' | 'PUT' | 'DELETE';
	/** Settles with false when the request failed: nothing was answered to show. */
	type Outcome = Promise<boolean | void> | void;

	let {
		result,
		onsubmit,
		onrequest
	}: {
		result: Panel;
		/** Both settle once the answer is applied: until then neither runs again. */
		onsubmit: (form: HTMLFormElement, method: Method, url: string) => Outcome;
		onrequest: (method: Method, url: string) => Outcome;
	} = $props();

	/** What failed, said in the form that is still on screen with what was typed. */
	let failed = $state('');
	const send = oneAtATime(async (failure: string, action: () => Outcome) => {
		failed = '';
		if ((await action()) === false) failed = failure;
	});

	const close = () => closeDialog('position-action-dialog');

	function submitWith(method: Method, url: string, failure: string) {
		return (e: SubmitEvent) => {
			e.preventDefault();
			const form = e.currentTarget as HTMLFormElement;
			void send(failure, () => onsubmit(form, method, url));
		};
	}

	function confirmed(message: string, method: Method, url: string, failure: string) {
		if (window.confirm(message)) void send(failure, () => onrequest(method, url));
	}
</script>

{#snippet header(title: string)}
	<div class="portfolio-form-header">
		<h2 id="position-action-title" class="text-xl font-semibold">{tLabel(title)}</h2>
		<NativeButton class="portfolio-form-close" aria-label={t('Close')} onclick={close}>
			<span aria-hidden="true">×</span>
		</NativeButton>
	</div>
{/snippet}

<div id="position-action-panel" class="vigil-modal-body">
	{#if result.panel === 'edit'}
		{@const form = result.form}
		{@render header(t('Edit %@', form.symbol))}
		<form
			class="portfolio-form mt-6 space-y-6"
			onsubmit={submitWith(
				'PUT',
				'/portfolio/positions/' + form.id,
				'Failed to update position. Check your connection and try again.'
			)}
		>
			<FormErrorBanner message={failed || form.error} />
			<input type="hidden" name="range" value={form.range} />
			<input type="hidden" name="return_portfolio" value={form.portfolioID} />
			<input type="hidden" name="symbol" value={form.symbol} />
			<section class="portfolio-form-section glass-card p-4">
				<h3 class="portfolio-form-section-title vigil-modal-section-title">{t('Stock')}</h3>
				<p class="text-lg font-semibold">{form.symbol}</p>
			</section>
			<section class="portfolio-form-section glass-card space-y-4 p-4">
				<h3 class="portfolio-form-section-title">{t('Position')}</h3>
				<SelectField
					id="edit-category"
					name="category"
					label={t('Category')}
					required
					options={[
						{ value: 'stock', label: t('Stock'), selected: form.category === 'stock' },
						{ value: 'etf', label: 'ETF', selected: form.category === 'etf' },
						{ value: 'crypto', label: t('Crypto'), selected: form.category === 'crypto' }
					]}
					wrapperClass="space-y-2"
				/>
				<VaultTextField
					label={t('Shares')}
					name="shares"
					placeholder="10"
					value={form.shares}
					required
				/>
				<VaultTextField
					label={t('Buy price')}
					name="buy_price"
					placeholder="150.00"
					value={form.buyPrice}
					required
				/>
				<Field
					id="edit-buy-date"
					name="buy_date"
					label={t('Buy date')}
					type="date"
					value={form.buyDate}
					required
					wrapperClass="space-y-2"
				/>
			</section>
			<section class="portfolio-form-section glass-card p-4">
				<h3 class="portfolio-form-section-title">{t('Notes')}</h3>
				<TextareaField
					id="edit-notes"
					name="notes"
					value={form.notes}
					placeholder={t('Optional notes')}
					class="min-h-[88px] resize-y"
				/>
			</section>
			<div class="portfolio-form-actions">
				<button
					type="button"
					class="portfolio-form-cancel text-danger"
					onclick={() =>
						confirmed(
							t('Delete this position from your portfolio?'),
							'DELETE',
							positionActionURL('/portfolio/positions/' + form.id, form.range, form.portfolioID),
							"Couldn't delete the position. Try again."
						)}>{t('Delete position')}</button
				>
				<NativeButton class="portfolio-form-cancel" onclick={close}>{t('Cancel')}</NativeButton>
				<SubmitButton class="portfolio-form-save">{t('Save changes')}</SubmitButton>
			</div>
		</form>
	{:else if result.panel === 'sell'}
		{@const form = result.form}
		{@render header(t('Sell %@', form.symbol))}
		<form
			class="portfolio-form mt-6 space-y-6"
			onsubmit={submitWith(
				'POST',
				'/portfolio/positions/' + form.id + '/sell',
				'Failed to sell shares. Check your connection and try again.'
			)}
		>
			<FormErrorBanner message={failed || form.error} />
			<input type="hidden" name="range" value={form.range} />
			<input type="hidden" name="return_portfolio" value={form.portfolioID} />
			<input type="hidden" name="symbol" value={form.symbol} />
			<input type="hidden" name="max_shares" value={form.maxShares} />
			<p class="text-sm text-muted-foreground">
				{t('You hold %@ shares of %@.', form.maxShares, form.symbol)}
			</p>
			<section class="portfolio-form-section glass-card space-y-4 p-4">
				<VaultTextField
					label={t('Shares to sell')}
					name="shares"
					placeholder={form.maxShares}
					value={form.shares}
					required
				/>
				<VaultTextField
					label={t('Sell price')}
					name="sell_price"
					placeholder="150.00"
					value={form.sellPrice}
					required
				/>
				<Field
					id="sell-date"
					name="sell_date"
					label={t('Sell date')}
					type="date"
					value={form.sellDate}
					required
					wrapperClass="space-y-2"
				/>
			</section>
			<div class="portfolio-form-actions">
				<NativeButton class="portfolio-form-cancel" onclick={close}>{t('Cancel')}</NativeButton>
				<SubmitButton class="portfolio-form-save">{t('Confirm sell')}</SubmitButton>
			</div>
		</form>
	{:else if result.panel === 'alert'}
		{@const form = result.form}
		{#if form.showProGate}
			{@render header(t('Price alert'))}
			<div class="mt-6">
				<ProGateOverlay featureName="Price alerts" />
			</div>
		{:else}
			{@render header(
				form.targetID !== ''
					? t('Edit alert for %@', form.symbol)
					: t('Add alert for %@', form.symbol)
			)}
			<form
				class="portfolio-form mt-6 space-y-6"
				onsubmit={submitWith(
					'POST',
					'/portfolio/positions/' + form.stockID + '/alert',
					'Failed to save price alert. Check your connection and try again.'
				)}
			>
				<FormErrorBanner message={failed || form.error} />
				<input type="hidden" name="range" value={form.range} />
				<input type="hidden" name="return_portfolio" value={form.portfolioID} />
				<input type="hidden" name="target_id" value={form.targetID} />
				<section class="portfolio-form-section glass-card space-y-4 p-4">
					<VaultTextField
						label={t('Target price')}
						name="target_price"
						placeholder="200.00"
						value={form.targetPrice}
						required
					/>
					<SelectField
						id="alert-direction"
						name="direction"
						label={t('Notify when price is')}
						required
						options={[
							{ value: 'above', label: t('Above target'), selected: form.direction === 'above' },
							{ value: 'below', label: t('Below target'), selected: form.direction === 'below' }
						]}
						wrapperClass="space-y-2"
					/>
				</section>
				<div class="portfolio-form-actions">
					{#if form.targetID !== ''}
						<NativeButton
							class="portfolio-form-cancel"
							onclick={() =>
								confirmed(
									t('Remove price alert for %@?', form.symbol),
									'DELETE',
									positionActionURL(
										'/portfolio/targets/' + form.targetID,
										form.range,
										form.portfolioID
									),
									'Failed to remove alert'
								)}
						>
							{t('Remove alert')}
						</NativeButton>
					{/if}
					<NativeButton class="portfolio-form-cancel" onclick={close}>{t('Cancel')}</NativeButton>
					<SubmitButton class="portfolio-form-save">{t('Save alert')}</SubmitButton>
				</div>
			</form>
		{/if}
	{:else if result.panel === 'pro-gate'}
		<ProGateOverlay featureName={result.featureName} />
	{/if}
</div>
