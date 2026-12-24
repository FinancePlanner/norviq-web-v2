<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
</script>

<!-- components.AIConsentDisclosure — must stay consistent with /privacy#ai. -->
<div class="ai-consent-disclosure space-y-3 text-sm leading-relaxed">
	<p>
		{t(
			"Norviq's AI features send part of your financial data to an AI provider to generate answers. Nothing is sent until you allow it."
		)}
	</p>
	<ul class="list-disc space-y-2 pl-5 text-muted-foreground">
		<li>
			<strong class="text-foreground">{t('What is sent:')}</strong>
			{t(
				'only the context a feature needs, such as portfolio totals and top holdings for insights, or your recent expenses, budgets, holdings, watchlist and goals when you ask the assistant. Receipts, screenshots and spreadsheets you import are sent to be read. Images you attach to the assistant are sent too, for that message only. The images are not stored; what Q reads from them is kept like any other message.'
			)}
		</li>
		<li>
			<strong class="text-foreground">{t('What is not sent:')}</strong>
			{t(
				'your name, email address or user ID, unless they are visible in an image you attach or import.'
			)}
		</li>
		<li>
			<strong class="text-foreground">{t('Who receives it:')}</strong>
			{t(
				'Anthropic (Claude) and OpenRouter, which routes requests to Anthropic, and to OpenAI to read receipts and screenshots.'
			)}
		</li>
		<li>
			<strong class="text-foreground">{t('Training:')}</strong>
			{t("your data is not used to train AI models by Norviq's providers.")}
		</li>
		<li>{t('You can withdraw consent at any time in Settings, AI providers.')}</li>
	</ul>
	<p>
		<a href="/privacy#ai" class="underline" target="_blank" rel="noopener"
			>{t('How Norviq uses AI (privacy policy)')}</a
		>
	</p>
</div>
