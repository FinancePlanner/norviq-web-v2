<script lang="ts">
	// Public guide to connecting an AI assistant to Norviq's MCP server. The
	// texts come from the same builders as Settings → Connect your AI assistant. A plain copy
	// button here: the kit's CopyButton doubles this page's JS (size-budget).
	import { absolute } from '#lib/features/public/legal/legal.js';
	import {
		MUSE_SAFETY_LINE,
		museMessage,
		oauthHints
	} from '#lib/features/settings-admin/api-access/connect.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const title = 'Connect your AI assistant to Norviq';
	const description =
		'Connect Muse, Claude, ChatGPT or any MCP client to your Norviq portfolio and spending. Included with Pro; you control access and can revoke it anytime.';
	const canonical = $derived(absolute(data.publicBase, data.path));
	const ogImage = $derived(absolute(data.publicBase, '/static/images/og.png'));
	const message = $derived(museMessage(data.endpoint));
	const header = 'Authorization: Bearer <your token>';

	let copiedID = $state('');
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	async function copy(id: string, text: string) {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			return;
		}
		copiedID = id;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copiedID = ''), 2000);
	}
</script>

{#snippet snippetBlock(id: string, content: string)}
	<div class="mcp-snippet mt-3">
		<code
			{id}
			class="mcp-code-block mcp-snippet-code block rounded-xl p-3 font-mono text-xs break-all whitespace-pre-wrap"
			>{content}</code
		>
		<span class="mcp-snippet-copy">
			<button
				type="button"
				class="rounded-md border border-[var(--color-border)] px-2 py-1 text-xs"
				onclick={() => copy(id, content)}>{copiedID === id ? 'Copied' : 'Copy'}</button
			>
		</span>
	</div>
{/snippet}

<svelte:head>
	<title>{'Norviq — ' + title}</title>
	<meta name="description" content={description} />
	<meta name="robots" content="index,follow,max-image-preview:large" />
	<link rel="canonical" href={canonical} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="Norviq" />
	<meta property="og:url" content={canonical} />
	<meta property="og:title" content={'Norviq — ' + title} />
	<meta property="og:description" content={description} />
	<meta property="og:image" content={ogImage} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:site" content="@NorviqPlanner" />
</svelte:head>

<main id="main-content" class="legal-page legal-modern-page mx-auto w-full max-w-3xl px-6 py-16">
	<a href="/" class="text-sm text-muted-foreground hover:opacity-100">← Back to Norviq</a>
	<h1 class="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
	<p class="mt-6 leading-relaxed opacity-90">
		Norviq runs a remote MCP server. Connect an MCP-compatible assistant and ask it about your own
		portfolio, market data and spending. Included with Pro. You choose what each connection may do,
		and you can revoke it anytime.
	</p>

	<section class="mt-10 scroll-mt-20" id="muse" aria-labelledby="mcp-muse-title">
		<h2 id="mcp-muse-title" class="text-xl font-semibold">Connect Muse</h2>
		<p class="mt-3 leading-relaxed opacity-90">
			Muse builds the connection itself when you ask it to. It needs a token.
		</p>
		<ol class="mt-4 list-decimal space-y-4 pl-5 leading-relaxed">
			<li>
				In <a href="/settings/api-access" class="underline">Settings → Connect your AI assistant</a
				>, create a token named Muse and copy it.
			</li>
			<li>
				Send this to Muse.
				{@render snippetBlock('mcp-public-muse-message', message)}
			</li>
			<li>Enter the token only in the secure prompt Muse opens, never in the chat.</li>
		</ol>
		<p class="mt-4 text-sm text-muted-foreground">{MUSE_SAFETY_LINE}</p>
	</section>

	<section class="mt-10 scroll-mt-20" id="sign-in" aria-labelledby="mcp-sign-in-title">
		<h2 id="mcp-sign-in-title" class="text-xl font-semibold">Claude and ChatGPT: sign in</h2>
		<p class="mt-3 leading-relaxed opacity-90">
			These apps connect by signing in to Norviq in your browser, so they need only the server
			address, no token.
		</p>
		<h3 class="mt-5 font-semibold">Claude (web &amp; desktop)</h3>
		<p class="mt-2 leading-relaxed opacity-90">{oauthHints['claude-web']}</p>
		<h3 class="mt-5 font-semibold">ChatGPT</h3>
		<p class="mt-2 leading-relaxed opacity-90">{oauthHints['chatgpt']}</p>
		<h3 class="mt-5 font-semibold">Server address</h3>
		{@render snippetBlock('mcp-public-endpoint', data.endpoint)}
	</section>

	<section class="mt-10 scroll-mt-20" id="any-client" aria-labelledby="mcp-any-title">
		<h2 id="mcp-any-title" class="text-xl font-semibold">Any MCP client</h2>
		<p class="mt-3 leading-relaxed opacity-90">
			Add a remote MCP server using streamable HTTP at this address, and send your token in this
			header.
		</p>
		{@render snippetBlock('mcp-public-url', data.endpoint)}
		{@render snippetBlock('mcp-public-header', header)}
		<p class="mt-3 text-sm text-muted-foreground">
			Recipes for Claude Code, Codex, Cursor and Hermes are in Settings → Connect your AI assistant.
		</p>
	</section>

	<section class="mt-10 scroll-mt-20" id="access" aria-labelledby="mcp-access-title">
		<h2 id="mcp-access-title" class="text-xl font-semibold">You control access</h2>
		<p class="mt-3 leading-relaxed opacity-90">
			Each token carries only the permissions you tick, and you can revoke it anytime in
			<a href="/settings/api-access" class="underline">Settings → Connect your AI assistant</a>. A
			token unlocks Norviq tools only; your assistant's own account pays for the model. Data your
			assistant reads goes to that assistant under its own privacy terms, as the
			<a href="/privacy#mcp" class="underline">privacy policy</a> explains.
		</p>
	</section>
</main>
