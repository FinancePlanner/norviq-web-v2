import type { RequestHandler } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { PLAN_TEXT, planProblem } from '#lib/features/dashboard/goals/plan.server.js';
import type { MoneyPlan } from '#lib/features/dashboard/goals/plan-types.js';

const BODY_LIMIT = 10 * 1024;

const problem = (status: number, text: string) => Response.json({ problem: text }, { status });

/** The body as text, or null when it is over the limit. */
async function readBody(request: Request): Promise<string | null> {
	if (Number(request.headers.get('content-length')) > BODY_LIMIT) return null;
	const stream: ReadableStream<Uint8Array> | null = request.body;
	const reader = stream?.getReader();
	if (!reader) return '';
	const decoder = new TextDecoder();
	let text = '';
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		size += value.byteLength;
		if (size > BODY_LIMIT) {
			await reader.cancel();
			return null;
		}
		text += decoder.decode(value, { stream: true });
	}
}

// POST /goals/preview: the plan with changes that are not stored. Every answer
// is JSON, for a script to read.
export const POST: RequestHandler = async (event) => {
	let input: unknown;
	try {
		const body = await readBody(event.request);
		if (body === null) return problem(413, PLAN_TEXT.previewTooLarge);
		input = JSON.parse(body);
	} catch {
		return problem(400, PLAN_TEXT.previewInvalid);
	}
	if (typeof input !== 'object' || input === null || Array.isArray(input))
		return problem(400, PLAN_TEXT.previewInvalid);
	const { settings, goals } = input as Record<string, unknown>;
	try {
		return Response.json(
			await apiJSON<MoneyPlan>(event, 'POST', '/v1/financial-goals/plan/preview', {
				settings,
				goals
			})
		);
	} catch (err) {
		if (isAPIError(err) && err.status === 401) return problem(401, PLAN_TEXT.previewSignedOut);
		const refusal = planProblem(err, PLAN_TEXT.previewFailed);
		// A server failure keeps its own status.
		const status = isAPIError(err) && err.status >= 500 ? err.status : refusal.status;
		return problem(status, refusal.problem);
	}
};
