import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import short from './__fixtures__/short.json';
import spare from './__fixtures__/spare.json';
import type { MoneyPlan, MoneyPlanPreviewInput } from './plan-types.js';
import {
	createPreview,
	PlanChanged,
	sendPreview,
	SessionExpired,
	UnsupportedCurrency
} from './preview.svelte.js';

const plans = { short: short as unknown as MoneyPlan, spare: spare as unknown as MoneyPlan };
const extra = (extraPerMonth: number): MoneyPlanPreviewInput => ({ settings: { extraPerMonth } });

/** A send that is answered by hand. */
function controlled() {
	const calls: {
		input: MoneyPlanPreviewInput;
		signal: AbortSignal;
		answer: (plan: MoneyPlan) => void;
		refuse: (err: Error) => void;
	}[] = [];
	const send = (input: MoneyPlanPreviewInput, signal: AbortSignal) =>
		new Promise<MoneyPlan>((answer, refuse) => {
			calls.push({ input, signal, answer, refuse });
		});
	return { calls, send };
}
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('createPreview', () => {
	it('asks once for three quick changes, with the last one', async () => {
		const { calls, send } = controlled();
		const preview = createPreview(send);
		for (const value of [10, 20, 30]) {
			preview.ask(extra(value));
			vi.advanceTimersByTime(200);
		}
		expect(calls).toHaveLength(0);
		expect(preview.busy).toBe(true);
		vi.advanceTimersByTime(50);
		expect(calls.map((call) => call.input)).toEqual([extra(30)]);
		calls[0].answer(plans.spare);
		await settled();
		expect(preview).toMatchObject({ plan: plans.spare, busy: false, problem: '' });
	});

	it('stops an older request and ignores its answer', async () => {
		const { calls, send } = controlled();
		const preview = createPreview(send);
		preview.ask(extra(10));
		vi.advanceTimersByTime(250);
		preview.ask(extra(20));
		expect(calls[0].signal.aborted).toBe(true);
		vi.advanceTimersByTime(250);
		calls[1].answer(plans.spare);
		await settled();
		calls[0].answer(plans.short);
		await settled();
		expect(preview.plan).toBe(plans.spare);
	});

	it('an older request that fails says nothing', async () => {
		const { calls, send } = controlled();
		const preview = createPreview(send);
		preview.ask(extra(10));
		vi.advanceTimersByTime(250);
		preview.ask(extra(20));
		calls[0].refuse(new DOMException('stopped', 'AbortError'));
		await settled();
		expect(preview).toMatchObject({ busy: true, problem: '' });
	});

	it('keeps the last figures when it fails, and tries again', async () => {
		const { calls, send } = controlled();
		const preview = createPreview(send);
		preview.ask(extra(10));
		vi.advanceTimersByTime(250);
		calls[0].answer(plans.spare);
		await settled();
		preview.ask(extra(20));
		vi.advanceTimersByTime(250);
		calls[1].refuse(new Error('no'));
		await settled();
		expect(preview).toMatchObject({ plan: plans.spare, busy: false, problem: 'failed' });
		preview.ask(extra(30));
		expect(preview.problem).toBe('');
		vi.advanceTimersByTime(250);
		calls[2].refuse(new SessionExpired());
		await settled();
		expect(preview.problem).toBe('session');
		preview.ask(extra(40));
		vi.advanceTimersByTime(250);
		calls[3].refuse(new PlanChanged());
		await settled();
		expect(preview.problem).toBe('changed');
		preview.ask(extra(50));
		vi.advanceTimersByTime(250);
		calls[4].refuse(new UnsupportedCurrency());
		await settled();
		expect(preview.problem).toBe('currency');
	});

	it('stop forgets everything, also what is on its way', async () => {
		const { calls, send } = controlled();
		const preview = createPreview(send);
		preview.ask(extra(10));
		vi.advanceTimersByTime(250);
		preview.stop();
		expect(calls[0].signal.aborted).toBe(true);
		calls[0].answer(plans.spare);
		await settled();
		expect(preview).toMatchObject({ plan: null, busy: false, problem: '' });
		preview.ask(extra(10));
		preview.stop();
		vi.advanceTimersByTime(1000);
		expect(calls).toHaveLength(1);
	});
});

describe('sendPreview', () => {
	const signal = new AbortController().signal;
	/** What fetch answers. A redirect that was followed says so. */
	const answers = (body: string, init: ResponseInit & { type?: string }, redirected = false) => {
		const res = new Response(body, {
			...init,
			headers: { 'content-type': init.type ?? 'application/json' }
		});
		Object.defineProperty(res, 'redirected', { value: redirected });
		const fetched = vi.fn<typeof fetch>().mockResolvedValue(res);
		vi.stubGlobal('fetch', fetched);
		return fetched;
	};

	it('posts the changes as JSON', async () => {
		const fetched = answers(JSON.stringify(short), { status: 200 });
		expect(await sendPreview(extra(181), signal)).toEqual(short);
		const [url, init] = fetched.mock.calls[0];
		expect(url).toBe('/goals/preview');
		expect(init).toMatchObject({ method: 'POST', body: JSON.stringify(extra(181)), signal });
	});

	it.each<[string, string, ResponseInit & { type?: string }, boolean]>([
		['the login page', '<html>', { status: 200, type: 'text/html' }, true],
		['a page', '<html>', { status: 200, type: 'text/html' }, false],
		['a redirect to JSON', '{}', { status: 200 }, true],
		['401', '{"problem":"x"}', { status: 401 }, false]
	])('%s means signed out', async (_, body, init, redirected) => {
		answers(body, init, redirected);
		await expect(sendPreview({}, signal)).rejects.toBeInstanceOf(SessionExpired);
	});

	it('a plan in another currency is not a failure', async () => {
		answers('{"problem":"x"}', { status: 409 });
		await expect(sendPreview({}, signal)).rejects.toBeInstanceOf(PlanChanged);
	});

	it('a currency that the server does not take is not a failure', async () => {
		answers('{"problem":"This currency is not supported"}', { status: 422 });
		await expect(sendPreview({}, signal)).rejects.toBeInstanceOf(UnsupportedCurrency);
	});

	it.each<[string, string, ResponseInit & { type?: string }]>([
		['a refusal', '{"problem":"x"}', { status: 422 }],
		['a server that is down', '<html>', { status: 502, type: 'text/html' }]
	])('%s is a failure', async (_, body, init) => {
		answers(body, init);
		const err: unknown = await sendPreview({}, signal).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(Error);
		expect(err).not.toBeInstanceOf(SessionExpired);
	});
});
