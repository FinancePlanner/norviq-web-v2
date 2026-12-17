<!-- components.ConnectAgentPill — header link to the MCP connect surface. -->
<script lang="ts">
	import { t } from '#lib/i18n/context.svelte.js';
</script>

<a
	href="/settings/api-access"
	class="connect-agent-pill inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-primary/15 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
>
	{t('Connect your AI assistant')}
</a>
