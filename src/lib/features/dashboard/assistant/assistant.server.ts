import type { RequestEvent } from '@sveltejs/kit';
import type { components } from '#lib/api/schema.js';
import { apiFetch, apiJSON, isAPIError } from '#lib/server/api.js';
import {
	aiConsentRequiredJSON,
	aiConsentReturnPath,
	hasAIConsent
} from '#lib/features/dashboard/ai-consent.server.js';
import {
	parseTradesProposal,
	TRADES_EXPIRED,
	TRADES_MAYBE_SAVED,
	TRADES_UNCONFIRMED,
	TRADES_UPGRADE,
	type RowError
} from './trades.js';
import {
	HOLDINGS_CLOSED,
	HOLDINGS_COLLISION,
	HOLDINGS_EXPIRED,
	HOLDINGS_FALLBACK,
	HOLDINGS_MAYBE_SAVED,
	HOLDINGS_TOOL,
	HOLDINGS_UPGRADE,
	parseHoldingsAction,
	refusalReason
} from './holdings.js';
import type {
	ActionOutcome,
	ActionRow,
	AssistantChartRow,
	ConversationViewModel,
	MessageRow,
	PageViewModel,
	PortfolioListOption,
	UsageViewModel,
	WatchProposalRow,
	WatchResultViewModel
} from './types.js';
import { formValue } from '#lib/form-value.js';

// Port of norviq-web internal/handlers/assistant.go (loaders and mappers) and
// the memo helpers it borrows from position_memos.go.

type Schemas = components['schemas'];
type AIConversationSummary = Schemas['AIConversationSummaryResponse'];
type AIConversation = Schemas['AIConversationResponse'];
type AIMessage = Schemas['AIMessageResponse'];
type AIPendingAction = Schemas['AIPendingActionResponse'];
type AIConfirmedAction = Schemas['AIConfirmedActionResponse'];
type AIUsage = Schemas['AIAssistantUsageResponse'];
type AITip = Schemas['AITipResponse'];
type AITurn = Schemas['AIAssistantTurnResponse'];
// schema.d.ts is generated and does not know imagesEnabled or documentsEnabled yet, so they are typed here.
type AIPreferences = Schemas['AIAssistantPreferencesResponse'] & {
	imagesEnabled?: boolean;
	documentsEnabled?: boolean;
};
type PortfolioList = Schemas['PortfolioListResponse'];

/** api.PositionMemoListItem (internal/api/position_memos.go). */
interface PositionMemoListItem {
	id: string;
	askedSymbol: string;
	primarySymbol: string;
	title: string;
	verdict: string;
	bookmarked: boolean;
	createdAt: string;
}

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

/** uuid.Parse: canonical lower-case form, or null. */
export function parseUUID(raw: string | null | undefined): string | null {
	const value = (raw ?? '').trim();
	const bare = value.replace(/^urn:uuid:/i, '').replace(/^\{(.*)\}$/, '$1');
	if (!UUID_RE.test(bare)) return null;
	const hex = bare.replace(/-/g, '').toLowerCase();
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// The Go web formatted with time.Local, which is UTC in its container; a
// Worker is UTC too. Pinned so a dev machine renders the same strings.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Go layout "15:04". */
export function clock(raw: string | Date): string {
	const d = new Date(raw);
	if (Number.isNaN(d.getTime())) return '';
	return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

/** Go layout "2 Jan · 15:04". */
function dayClock(raw: string): string {
	const d = new Date(raw);
	if (Number.isNaN(d.getTime())) return '';
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} · ${clock(d)}`;
}

/** time.Kitchen, "3:04PM". */
function kitchen(raw: string): string {
	const d = new Date(raw);
	if (Number.isNaN(d.getTime())) return '';
	const h = d.getUTCHours();
	return `${h % 12 === 0 ? 12 : h % 12}:${pad2(d.getUTCMinutes())}${h < 12 ? 'AM' : 'PM'}`;
}

const statusOf = (err: unknown) => (isAPIError(err) ? err.status : 0);

/**
 * assistantUpstreamMessage: a banner that names the real problem, since a
 * swallowed upstream failure reads as "the chat is broken".
 */
export function assistantUpstreamMessage(status: number): string {
	switch (status) {
		case 401:
		case 403:
			return 'Your session expired. Sign in again to use the assistant.';
		case 429:
			return 'Too many assistant requests. Try again in a minute.';
		case 502:
		case 503:
		case 504:
			return 'The assistant service is temporarily unavailable. Try again shortly.';
		case 0:
			return 'The assistant service could not be reached.';
		default:
			return `Conversations could not be loaded (upstream error ${status}).`;
	}
}

const unknownUsage = (): UsageViewModel => ({
	label: 'AI preview',
	remaining: 'Usage unavailable',
	isPro: false,
	freeNote: ''
});

/** The month's Q requests. An outage claims no number: the API still decides each turn. */
export async function loadAssistantUsage(event: RequestEvent): Promise<UsageViewModel> {
	const usage = await apiJSON<AIUsage>(event, 'GET', '/v1/ai/assistant/usage').catch(() => null);
	if (!usage) return unknownUsage();
	if (usage.isPro) {
		return {
			label: 'Pro assistant',
			remaining: `${usage.used} requests this month, unlimited`,
			isPro: true,
			freeNote: ''
		};
	}
	if (usage.limit == null || usage.remaining == null) return unknownUsage();
	const left = `${usage.remaining} of ${usage.limit} free requests left this month`;
	return { label: 'Free preview', remaining: left, isPro: false, freeNote: left };
}

/** loadAssistantPage. */
export async function loadAssistantPage(event: RequestEvent): Promise<PageViewModel> {
	const vm: PageViewModel = {
		conversations: [],
		active: null,
		tips: [],
		usage: unknownUsage(),
		errorMessage: '',
		imagesEnabled: false,
		documentsEnabled: false
	};
	let conversations: AIConversationSummary[];
	try {
		conversations =
			(await apiJSON<AIConversationSummary[]>(event, 'GET', '/v1/ai/assistant/conversations')) ??
			[];
	} catch (err) {
		const status = statusOf(err);
		console.error('assistant conversations load failed', { status, err });
		vm.errorMessage = assistantUpstreamMessage(status);
		return vm;
	}
	let activeID = parseUUID(event.url.searchParams.get('conversation'));
	if (activeID === NIL_UUID) activeID = null;
	if (!activeID && conversations.length > 0) activeID = conversations[0].id;
	for (const item of conversations) {
		vm.conversations.push({
			id: item.id,
			title: item.title,
			updatedAt: dayClock(item.updatedAt),
			active: item.id.toLowerCase() === activeID
		});
	}

	const [active, usage, tips, preferences] = await Promise.all([
		activeID ? loadAssistantConversation(event, activeID) : Promise.resolve(null),
		loadAssistantUsage(event),
		apiJSON<AITip[]>(event, 'GET', '/v1/ai/assistant/tips').catch(() => null),
		// A preferences outage must never break chat: images are simply off.
		apiJSON<AIPreferences>(event, 'GET', '/v1/ai/assistant/preferences').catch(() => null)
	]);
	vm.imagesEnabled = preferences?.imagesEnabled === true;
	vm.documentsEnabled = preferences?.documentsEnabled === true;
	if (active) {
		active.seed = (event.url.searchParams.get('seed') ?? '').trim();
		vm.active = active;
	}
	vm.usage = usage;
	for (const tip of tips ?? []) {
		vm.tips.push({
			id: tip.id,
			kind: tip.kind,
			title: tip.title,
			body: tip.body,
			importance: tip.importance,
			actionPath: tip.actionPath ?? ''
		});
	}
	return vm;
}

/** loadAssistantConversation. Null when the conversation could not be loaded. */
export async function loadAssistantConversation(
	event: RequestEvent,
	id: string
): Promise<ConversationViewModel | null> {
	let conversation: AIConversation;
	try {
		conversation = await apiJSON<AIConversation>(
			event,
			'GET',
			`/v1/ai/assistant/conversations/${id}`
		);
	} catch (err) {
		console.error('assistant conversation load failed', {
			conversation_id: id,
			status: statusOf(err),
			err
		});
		return null;
	}
	const source = conversation.messages ?? [];
	const vm: ConversationViewModel = {
		id,
		title: conversation.title,
		messages: source.map(mapAssistantMessage),
		seed: ''
	};
	await Promise.all([
		attachConversationMemos(event, id, vm.messages),
		attachPendingActions(event, id, source, vm.messages)
	]);
	await attachPortfolioLists(event, vm.messages);
	return vm;
}

/**
 * attachPendingActions redraws the confirmation cards still waiting in this
 * thread. The stream path re-renders the whole conversation on its `turn`
 * frame, so the card is rebuilt from GET /v1/ai/assistant/actions. A failure
 * only costs the cards, never the thread.
 */
async function attachPendingActions(
	event: RequestEvent,
	conversationID: string,
	source: AIMessage[],
	messages: MessageRow[]
) {
	let actions: AIPendingAction[];
	try {
		actions = (await apiJSON<AIPendingAction[]>(event, 'GET', '/v1/ai/assistant/actions')) ?? [];
	} catch (err) {
		console.warn('assistant pending actions load failed', {
			conversation_id: conversationID,
			status: statusOf(err),
			err
		});
		return;
	}
	attachActionsToMessages(conversationID, source, messages, actions);
}

/**
 * attachPortfolioLists gives each trades or holdings card the lists its picker offers. One
 * request, and only when a card needs it; a failure leaves the card without a
 * picker, saving to the list it was proposed for.
 */
export async function attachPortfolioLists(event: RequestEvent, messages: MessageRow[]) {
	const cards = messages.flatMap((m) => (m.action?.trades || m.action?.holdings ? [m.action] : []));
	if (cards.length === 0) return;
	let lists: PortfolioListOption[];
	try {
		const rows = (await apiJSON<PortfolioList[]>(event, 'GET', '/v1/portfolio/lists')) ?? [];
		lists = rows.map((l) => ({ id: l.id, name: l.name }));
	} catch (err) {
		console.warn('portfolio lists load failed', { status: statusOf(err), err });
		return;
	}
	for (const card of cards) card.portfolioLists = lists;
}

/**
 * attachActionsToMessages hangs each pending action of this conversation on
 * the assistant message its turn produced: the first assistant message written
 * at or after the action. An action newer than every message goes on the last
 * assistant message, so a card is never dropped.
 */
export function attachActionsToMessages(
	conversationID: string,
	source: AIMessage[],
	messages: MessageRow[],
	actions: AIPendingAction[]
) {
	let lastAssistant = -1;
	source.forEach((m, i) => {
		if (m.role === 'assistant') lastAssistant = i;
	});
	if (lastAssistant < 0 || source.length !== messages.length) return;
	const time = (s: string) => new Date(s).getTime();
	// Oldest first, so when two actions land on one message the newer wins.
	const sorted = [...actions].sort((a, b) => time(a.createdAt) - time(b.createdAt));
	for (const action of sorted) {
		if (action.status !== 'pending' || !action.conversationId) continue;
		if (action.conversationId.toLowerCase() !== conversationID.toLowerCase()) continue;
		let target = lastAssistant;
		for (let i = 0; i < source.length; i++) {
			if (source[i].role === 'assistant' && !(time(source[i].createdAt) < time(action.createdAt))) {
				target = i;
				break;
			}
		}
		messages[target].action = mapAssistantAction(action);
	}
}

/**
 * attachConversationMemos adds memo cards to messages that announced a memo.
 * Only called when some message looks like an announcement, so ordinary
 * conversations cost no extra request.
 */
export async function attachConversationMemos(
	event: RequestEvent,
	conversationID: string,
	messages: MessageRow[]
) {
	const announced = messages.some(
		(m) => m.role === 'assistant' && memoAnnouncementSymbol(m.content) !== null
	);
	if (!announced) return;
	let memos: PositionMemoListItem[];
	try {
		memos =
			(await apiJSON<PositionMemoListItem[]>(event, 'GET', '/v1/ai/memos', undefined, {
				query: { conversationId: conversationID }
			})) ?? [];
	} catch (err) {
		console.warn('conversation memos fetch failed', { conversation_id: conversationID, err });
		return;
	}
	attachMemoCards(messages, memos);
}

/**
 * attachMemoCards puts each memo written in this conversation on the assistant
 * message that announced it ("Memo on SYMBOL is ready."), matched by symbol in
 * the order they were written.
 */
export function attachMemoCards(messages: MessageRow[], memos: PositionMemoListItem[]) {
	if (memos.length === 0) return;
	const queues = new Map<string, PositionMemoListItem[]>();
	// The list is newest first; pair oldest memo with oldest message.
	for (let i = memos.length - 1; i >= 0; i--) {
		const symbol = memos[i].primarySymbol.toUpperCase();
		queues.set(symbol, [...(queues.get(symbol) ?? []), memos[i]]);
	}
	for (const message of messages) {
		if (message.role !== 'assistant') continue;
		const symbol = memoAnnouncementSymbol(message.content);
		const queue = symbol ? queues.get(symbol) : undefined;
		if (!queue || queue.length === 0) continue;
		const memo = queue.shift()!;
		message.memo = {
			id: memo.id,
			title: memo.title,
			verdict: memo.verdict,
			bookmarked: memo.bookmarked
		};
	}
}

export function memoAnnouncementSymbol(content: string): string | null {
	const text = content.trim();
	if (!text.startsWith('Memo on ') || !text.endsWith(' is ready.')) return null;
	const symbol = text.slice('Memo on '.length, text.length - ' is ready.'.length);
	if (!symbol || /[ \n]/.test(symbol)) return null;
	return symbol.toUpperCase();
}

export function mapAssistantMessage(message: AIMessage): MessageRow {
	return {
		id: message.id,
		role: message.role,
		content: message.content,
		createdAt: clock(message.createdAt),
		caption: assistantCaption(message),
		chart: assistantChart(message)
	};
}

/** The chart shape this client draws. The backend raises it when an old client could misread the chart. */
const CHART_VERSION = 1;

/**
 * A chart the card can draw, or null: the card would throw on a missing list and
 * take the reply with it. Go writes a list it never filled as null.
 */
function assistantChart({ chart }: AIMessage): AssistantChartRow | null {
	if (chart?.version !== CHART_VERSION || !chart.panels?.length) return null;
	const complete = chart.panels.every(
		({ periods, series }) =>
			Array.isArray(periods) &&
			Array.isArray(series) &&
			series.every(({ values }) => Array.isArray(values))
	);
	return complete ? chart : null;
}

/**
 * assistantCaption is the line above a proactive agent bubble. A missing
 * origin means a reply, and a user turn never carries one.
 */
function assistantCaption(message: AIMessage): string {
	if (message.role !== 'assistant' || message.origin !== 'proactive') return '';
	const label = (message.sourceLabel ?? '').trim();
	return label || 'From Vig';
}

/** The pending-action tool name of a proposed standing task. */
const CREATE_WATCH_TOOL = 'create_watch';
/** The pending-action tool name of a batch of screenshot trades. */
const RECORD_TRADES_TOOL = 'record_trades';

export function mapAssistantAction(action: AIPendingAction): ActionRow {
	const row: ActionRow = {
		id: action.id,
		summary: action.summary,
		expiresAt: kitchen(action.expiresAt),
		status: action.status
	};
	if (action.toolName === CREATE_WATCH_TOOL)
		row.watch = watchProposalFromArguments(action.arguments, action.summary);
	if (action.toolName === RECORD_TRADES_TOOL) row.trades = parseTradesProposal(action.arguments);
	if (action.toolName === HOLDINGS_TOOL) row.holdings = parseHoldingsAction(action);
	return row;
}

/**
 * watchProposalFromArguments redraws a standing-task card from the stored
 * create_watch arguments (a JSON string). Unreadable arguments still give a
 * card, titled with the action summary.
 */
function watchProposalFromArguments(args: string, summary: string): WatchProposalRow {
	let stored: { title?: unknown; scheduleHuman?: unknown; spec?: unknown } = {};
	try {
		const parsed = JSON.parse(args);
		if (parsed && typeof parsed === 'object') stored = parsed;
	} catch (err) {
		console.warn('create_watch arguments unreadable', err);
	}
	const str = (v: unknown) => (typeof v === 'string' ? v : '');
	const title = str(stored.title);
	return {
		title: title.trim() === '' ? summary : title,
		scheduleHuman: str(stored.scheduleHuman),
		spec: str(stored.spec)
	};
}

/** watchProposalFromForm: the proposal the card posted back with its button. */
export function watchProposalFromForm(form: FormData): WatchProposalRow {
	const v = (k: string) => formValue(form, k).trim();
	return { title: v('title'), scheduleHuman: v('schedule'), spec: v('spec') };
}

/** Reads a request's form body; an unreadable body is an empty form, like r.FormValue. */
export async function formOf(event: RequestEvent): Promise<FormData> {
	try {
		return await event.request.formData();
	} catch {
		return new FormData();
	}
}

/**
 * The AI-consent gate (RequireAIConsent) for the script-called endpoints: a
 * 403 with the backend's JSON shape plus consentUrl, or null when allowed.
 */
export async function aiConsentRefusal(event: RequestEvent): Promise<Response | null> {
	if (await hasAIConsent(event)) return null;
	return Response.json(aiConsentRequiredJSON(aiConsentReturnPath(event, { self: false })), {
		status: 403
	});
}

/** AssistantTurn: one non-streamed turn, answered as the new message row. */
export async function assistantTurn(
	event: RequestEvent,
	id: string,
	content: string
): Promise<MessageRow> {
	const turn = await apiJSON<AITurn>(event, 'POST', `/v1/ai/assistant/conversations/${id}/chat`, {
		content
	});
	const message = mapAssistantMessage(turn.message);
	if (turn.pendingAction) {
		const action = mapAssistantAction(turn.pendingAction);
		const proposal = turn.watchProposal;
		if (proposal)
			action.watch = {
				title: proposal.title,
				scheduleHuman: proposal.scheduleHuman,
				spec: proposal.spec
			};
		message.action = action;
	}
	const messages = [message];
	await attachConversationMemos(event, id, messages);
	await attachPortfolioLists(event, messages);
	return messages[0];
}

/** AssistantConfirmAction. */
export async function confirmAction(
	event: RequestEvent,
	id: string,
	form: FormData
): Promise<ActionOutcome> {
	let confirmed: AIConfirmedAction | null = null;
	let status = 0;
	try {
		confirmed = await apiJSON<AIConfirmedAction>(
			event,
			'POST',
			`/v1/ai/assistant/actions/${id}/confirm`
		);
		status = 200;
	} catch (err) {
		status = statusOf(err);
	}
	if (formValue(form, 'kind') === 'watch')
		return watchConfirmOutcome(id, watchProposalFromForm(form), status, confirmed);
	const success = confirmed !== null;
	return {
		kind: 'result',
		vm: { id, success, message: success ? confirmed!.message : 'The action could not be applied.' }
	};
}

export { TRADES_EXPIRED };
export const TRADES_CLOSED =
	'Those trades were not saved and this review is closed. Send the screenshot again.';
const TRADES_RETRY = 'That did not go through. Try again.';

/** The reviewed rows a card posts: the confirm body, validated down to what we forward. */
export interface TradesConfirmInput {
	portfolioListId?: string;
	trades: unknown[];
}

export function readTradesConfirmInput(raw: unknown): TradesConfirmInput | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { portfolioListId, trades } = raw as { portfolioListId?: unknown; trades?: unknown };
	if (!Array.isArray(trades)) return null;
	return {
		trades,
		portfolioListId: typeof portfolioListId === 'string' ? portfolioListId : undefined
	};
}

function rowErrorsOf(body: unknown, key: 'rowErrors' | 'rows' = 'rowErrors'): RowError[] {
	const raw = (body as Record<string, unknown> | null)?.[key];
	if (!Array.isArray(raw)) return [];
	return raw.flatMap((e): RowError[] => {
		if (typeof e !== 'object' || e === null) return [];
		const { index, code, message } = e as Record<string, unknown>;
		if (typeof index !== 'number') return [];
		return [
			{
				index,
				code: typeof code === 'string' ? code : '',
				message: typeof message === 'string' ? message : ''
			}
		];
	});
}

/** Whether the action is still waiting for an answer. Null when that cannot be told. */
async function stillPending(event: RequestEvent, id: string): Promise<boolean | null> {
	try {
		const actions =
			(await apiJSON<AIPendingAction[]>(event, 'GET', '/v1/ai/assistant/actions')) ?? [];
		return actions.some((a) => a.id.toLowerCase() === id.toLowerCase() && a.status === 'pending');
	} catch {
		return null;
	}
}

/**
 * AssistantConfirmAction for a trades card: forwards the reviewed rows and maps
 * the answer. A 422 keeps the card open with the errors on their rows, unless
 * the save failed after the claim, which settles the action: then the card is
 * closed, since a retry could only get a 409. A 409, or a 404 for an action
 * that no longer exists, is an expired card (the card says "may have been saved"
 * when it had already tried or the review had not expired). Any failure that is
 * not a 4xx settles the same way when the action is gone, and says the save is
 * unconfirmed when the action is still pending or its state can't be read.
 */
export function confirmTrades(
	event: RequestEvent,
	id: string,
	input: TradesConfirmInput
): Promise<ActionOutcome> {
	return confirmReviewed(event, id, input, {
		expired: TRADES_EXPIRED,
		closed: TRADES_CLOSED,
		maybeSaved: TRADES_MAYBE_SAVED,
		upgrade: TRADES_UPGRADE,
		refusal: (_body, reason) => reason || TRADES_RETRY,
		retry: TRADES_RETRY,
		rowErrors: (body) => rowErrorsOf(body),
		extras: () => ({})
	});
}

/** The reviewed holdings a card posts: the confirm body holdings.go decodes. */
export interface HoldingsConfirmInput {
	portfolioListId?: string;
	replaceExisting: boolean;
	rows: unknown[];
}

/** Null unless the body has a rows array, which is what tells a holdings card from a trades card. */
export function readHoldingsConfirmInput(raw: unknown): HoldingsConfirmInput | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const { portfolioListId, replaceExisting, rows } = raw as Record<string, unknown>;
	if (!Array.isArray(rows)) return null;
	return {
		rows,
		replaceExisting: replaceExisting === true,
		portfolioListId: typeof portfolioListId === 'string' ? portfolioListId : undefined
	};
}

/**
 * AssistantConfirmAction for a holdings card. The same answers as a trades
 * card, with the backend's `reason` (or a fixed fallback) as the message, its
 * `rows` placed on the sent rows, and the symbols of a collision so the card
 * can offer "Replace existing".
 */
export function confirmHoldings(
	event: RequestEvent,
	id: string,
	input: HoldingsConfirmInput
): Promise<ActionOutcome> {
	return confirmReviewed(event, id, input, {
		expired: HOLDINGS_EXPIRED,
		closed: HOLDINGS_CLOSED,
		maybeSaved: HOLDINGS_MAYBE_SAVED,
		upgrade: HOLDINGS_UPGRADE,
		refusal: (body) => refusalReason(body),
		clientRefusal: refusalReason,
		retry: HOLDINGS_FALLBACK,
		rowErrors: (body) => rowErrorsOf(body, 'rows'),
		extras: (body) => {
			const { code, symbols } = (body ?? {}) as { code?: unknown; symbols?: unknown };
			if (code !== HOLDINGS_COLLISION || !Array.isArray(symbols)) return {};
			return { collisionSymbols: symbols.filter((x): x is string => typeof x === 'string') };
		}
	});
}

/** What differs between the trades and the holdings card's answers. */
interface ConfirmCopy {
	expired: string;
	closed: string;
	maybeSaved: string;
	upgrade: string;
	/**
	 * The message of any other 4xx (a 404 included), which keeps the card open.
	 * Unset: a 404 closes the card as expired and another 4xx says `retry`.
	 */
	clientRefusal?: (body: unknown) => string;
	/** The message of a 422: the backend's reason, or a fixed fallback. */
	refusal: (body: unknown, reason: string) => string;
	retry: string;
	rowErrors: (body: unknown) => RowError[];
	extras: (body: unknown) => { collisionSymbols?: string[] };
}

async function confirmReviewed(
	event: RequestEvent,
	id: string,
	input: unknown,
	copy: ConfirmCopy
): Promise<ActionOutcome> {
	try {
		const confirmed = await apiJSON<AIConfirmedAction>(
			event,
			'POST',
			`/v1/ai/assistant/actions/${id}/confirm`,
			input
		);
		return { kind: 'result', vm: { id, success: true, message: confirmed.message } };
	} catch (err) {
		const status = statusOf(err);
		if (status === 409 || (status === 404 && !copy.clientRefusal))
			return { kind: 'tradesExpired', id, message: copy.expired };
		if (status === 422 && isAPIError(err)) {
			const message = copy.refusal(err.body, err.reason);
			if ((await stillPending(event, id)) === false)
				return {
					kind: 'tradesExpired',
					id,
					message: err.reason ? `${message} ${copy.closed}` : copy.closed
				};
			return {
				kind: 'tradesError',
				id,
				message,
				rowErrors: copy.rowErrors(err.body),
				...copy.extras(err.body)
			};
		}
		// A timeout, a dropped connection or a 5xx: the backend may have finished the
		// save anyway. If the action is gone, say so rather than offer a retry.
		const clientError = status >= 400 && status < 500;
		if (!clientError) {
			if ((await stillPending(event, id)) === false)
				return { kind: 'tradesExpired', id, message: copy.maybeSaved };
			return { kind: 'tradesError', id, message: TRADES_UNCONFIRMED, rowErrors: [] };
		}
		const upgrade = status === 403 && isAPIError(err) && err.code === 'upgrade_required';
		const message = upgrade
			? copy.upgrade
			: copy.clientRefusal && isAPIError(err)
				? copy.clientRefusal(err.body)
				: copy.retry;
		return { kind: 'tradesError', id, message, rowErrors: [] };
	}
}

/**
 * renderWatchConfirm: success swaps the card to its set-up state and appends
 * the agent's confirmation to the thread; a 409 means the action was already
 * handled (a double click or a second tab).
 */
function watchConfirmOutcome(
	id: string,
	watch: WatchProposalRow,
	status: number,
	confirmed: AIConfirmedAction | null
): ActionOutcome {
	const vm: WatchResultViewModel = { id, state: 'confirmed', title: watch.title, message: '' };
	if (confirmed) {
		vm.message = 'Set up';
		if (watch.scheduleHuman) vm.message += ', ' + watch.scheduleHuman;
		const replyID = 'watch-' + (confirmed.resultId ?? id);
		const text = (confirmed.message ?? '').trim();
		if (text)
			vm.reply = {
				id: replyID,
				role: 'assistant',
				content: text,
				createdAt: clock(new Date()),
				caption: 'Standing task'
			};
		return { kind: 'watchResult', vm };
	}
	if (status === 409) {
		vm.state = 'existing';
		vm.message = 'Already set up. Nothing more to do.';
		return { kind: 'watchResult', vm };
	}
	return { kind: 'watchCard', id, watch, error: 'That did not go through. Try again.' };
}

/** Sends a bodyless request and returns its status (0 when it never arrived). */
async function noContent(event: RequestEvent, method: string, path: string): Promise<number> {
	try {
		const res = await apiFetch(event, method, path);
		await res.body?.cancel();
		return res.status;
	} catch {
		return 0;
	}
}

/** AssistantDismissTip: true when the backend answered 204. */
export async function dismissTip(event: RequestEvent, id: string): Promise<boolean> {
	return (await noContent(event, 'DELETE', `/v1/ai/assistant/tips/${id}`)) === 204;
}

/** AssistantCancelAction. */
export async function cancelAction(
	event: RequestEvent,
	id: string,
	form: FormData
): Promise<ActionOutcome> {
	const success = (await noContent(event, 'POST', `/v1/ai/assistant/actions/${id}/cancel`)) === 204;
	if (formValue(form, 'kind') === 'watch') {
		const watch = watchProposalFromForm(form);
		if (!success)
			return { kind: 'watchCard', id, watch, error: 'That did not go through. Try again.' };
		return {
			kind: 'watchResult',
			vm: { id, state: 'declined', title: watch.title, message: 'Not set up. Ask again any time.' }
		};
	}
	return {
		kind: 'result',
		vm: { id, success, message: success ? 'Action canceled.' : 'The action could not be canceled.' }
	};
}
