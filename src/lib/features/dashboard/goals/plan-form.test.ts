import { expect, test, vi } from 'vitest';
import { submitPlan } from './plan-form.js';

/** The part of an action's result that submitPlan reads. */
interface Result {
	type: 'success' | 'failure';
	data: Record<string, unknown>;
}

async function answered(result: Result) {
	const update = vi.fn<(options?: { refreshAll?: boolean }) => Promise<void>>().mockResolvedValue();
	const formElement = { classList: { add: vi.fn<() => void>(), remove: vi.fn<() => void>() } };
	const after = await submitPlan({ formElement, cancel: () => {} } as never);
	await after!({ result, update, formElement } as never);
	return update.mock.calls;
}

test.each<[string, Result, boolean]>([
	['a success', { type: 'success', data: { done: 'x' } }, true],
	['a failure', { type: 'failure', data: { problem: 'x' } }, false],
	[
		'a failure that asks for the new figures',
		{ type: 'failure', data: { problem: 'x', reload: true } },
		true
	]
])('%s', async (_name, result, refreshAll) => {
	expect(await answered(result)).toEqual([[{ refreshAll }]]);
});
