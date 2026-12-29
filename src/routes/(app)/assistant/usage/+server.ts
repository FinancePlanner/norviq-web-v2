import type { RequestHandler } from './$types';
import { loadAssistantUsage } from '#lib/features/dashboard/assistant/assistant.server.js';

// GET /assistant/usage: what is left of the month, read again after each turn.
export const GET: RequestHandler = async (event) =>
	Response.json(await loadAssistantUsage(event), {
		headers: { 'cache-control': 'private, no-store' }
	});
