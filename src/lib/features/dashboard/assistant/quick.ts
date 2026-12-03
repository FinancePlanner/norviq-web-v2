// The rules behind the Quick Q card (components/QuickAssistant.svelte): where
// its button shows, which conversation it uses, and what it displays.

import { Feature } from '#lib/billing.js';
import { PLAN_NOT_CONFIRMED, TOO_MANY_REQUESTS } from './stream.js';
import type { AIConsentRefusal, MessageRow } from './types.js';

const STORAGE_KEY = 'norviq.quickQ.conversation';
const UNAVAILABLE = 'Assistant unavailable';

/**
 * Whether (app)/+layout.svelte mounts the Quick Q card: AI insights on, and no
 * guided step covering the page. AppShell's "Ask Q" opens the card only then;
 * a layout that never mounts it (/oauth/consent) links to full Q instead.
 */
export function quickQMounted(data: {
	features?: Record<string, boolean>;
	guidedStep?: unknown;
}): boolean {
	return !!data.features?.[Feature.AIInsights] && !data.guidedStep;
}

/**
 * Full Q needs no shortcut to itself, the consent page must not be covered, and
 * group chat keeps its composer where the button would sit.
 */
export function quickQAllowedOn(pathname: string): boolean {
	return !/^\/(assistant|ai-consent)(\/|$)|^\/groups\/./.test(pathname);
}

/** The latest question and everything after it. The card shows one exchange at a time. */
export function latestExchange(messages: MessageRow[]): MessageRow[] {
	const start = messages.findLastIndex((message) => message.role === 'user');
	return start < 0 ? [] : messages.slice(start);
}

/**
 * The stored id needs no user in its key: the backend only finds a user's own
 * conversations, so after an account switch the next turn starts a new one.
 */
export function storedConversation(storage: Pick<Storage, 'getItem'>): string | null {
	try {
		return storage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

export function storeConversation(storage: Pick<Storage, 'setItem'>, id: string) {
	try {
		storage.setItem(STORAGE_KEY, id);
	} catch {
		/* Private mode: the next page load starts another conversation. */
	}
}

export function forgetConversation(storage: Pick<Storage, 'removeItem'>) {
	try {
		storage.removeItem(STORAGE_KEY);
	} catch {
		/* Nothing was stored. */
	}
}

/**
 * Creates the Quick Q conversation. Resolves with null when the page is leaving
 * for the consent page, and throws the line to show on any other refusal.
 */
export async function createQuickConversation(
	request: typeof fetch,
	assign: (url: string) => void
): Promise<string | null> {
	const response = await request('/assistant/quick', {
		method: 'POST',
		headers: { Accept: 'application/json' }
	});
	if (response.status === 403) {
		const refusal = (await response.json().catch(() => null)) as AIConsentRefusal | null;
		if (refusal?.reason === 'AI_CONSENT_REQUIRED' && refusal.consentUrl) {
			assign(refusal.consentUrl);
			return null;
		}
	}
	if (response.status === 402) throw new Error(PLAN_NOT_CONFIRMED);
	if (response.status === 429) throw new Error(TOO_MANY_REQUESTS);
	if (!response.ok) throw new Error(UNAVAILABLE);
	const created = (await response.json().catch(() => null)) as { id?: unknown } | null;
	if (typeof created?.id !== 'string' || created.id === '') throw new Error(UNAVAILABLE);
	return created.id;
}

/** The trades and holdings review cards need a table's width, and a chart its panels side by side. */
export function needsWideCard(exchange: MessageRow[]): boolean {
	return exchange.some(
		(message) => (message.chart ?? message.action?.trades ?? message.action?.holdings) != null
	);
}
