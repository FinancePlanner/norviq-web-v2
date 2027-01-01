import { beforeEach, expect, test, vi } from 'vitest';
import { createSender } from './sender.svelte.js';

type Update = (options?: Record<string, unknown>) => Promise<void>;
const update = vi.fn<Update>();
const onanswer = vi.fn<(answer: object) => void>();
const cancel = vi.fn<() => void>();
const classList = { add: vi.fn<() => void>(), remove: vi.fn<() => void>() };
beforeEach(() => {
	vi.resetAllMocks();
	update.mockResolvedValue();
});

const make = () => createSender(onanswer);
/** A press. What comes back answers it. */
async function press(
	sender: ReturnType<typeof make>,
	then?: Parameters<ReturnType<typeof make>['submit']>[0]
) {
	const after = await sender.submit(then)({ formElement: { classList }, cancel } as never);
	return (result: object) => after?.({ result, update } as never);
}

test('one press at a time', async () => {
	const sender = make();
	const answer = await press(sender);
	expect(sender.busy).toBe(true);
	await press(sender);
	expect(cancel).toHaveBeenCalledOnce();
	expect(classList.remove).not.toHaveBeenCalled();
	await answer({ type: 'success', data: { done: 'x' } });
	expect(sender.busy).toBe(false);
	await press(sender);
	expect(cancel).toHaveBeenCalledOnce();
});

test.each([
	['a success', { type: 'success', data: { done: 'x' } }, true, ''],
	['a refusal', { type: 'failure', data: { problem: 'No' } }, false, 'No'],
	[
		'a refusal with new figures',
		{ type: 'failure', data: { problem: 'No', reload: true } },
		true,
		'No'
	]
])(
	'%s keeps what was typed and the place on the page',
	async (_name, result, refreshAll, problem) => {
		const sender = make();
		await (
			await press(sender)
		)(result);
		expect(update.mock.calls).toEqual([[{ refreshAll, reset: false, navigate: false }]]);
		expect(onanswer.mock.calls).toEqual([[result.data]]);
		expect(sender.problem).toBe(problem);
	}
);

test('tells the form before the page loads again, and once it has', async () => {
	const steps: string[] = [];
	update.mockImplementation(() => {
		steps.push('update');
		return Promise.resolve();
	});
	onanswer.mockImplementation(() => void steps.push('page'));
	const answer = await press(make(), {
		answered: (data) => steps.push(`answered ${data.done as string}`),
		settled: (data) => steps.push(`settled ${data.done as string}`)
	});
	await answer({ type: 'success', data: { done: 'x' } });
	expect(steps).toEqual(['page', 'answered x', 'update', 'settled x']);
});

test('a refusal is no success', async () => {
	const answered = vi.fn<() => void>();
	const settled = vi.fn<() => void>();
	const refused = vi.fn<() => void>();
	const answer = await press(make(), { answered, settled, refused });
	await answer({ type: 'failure', data: { problem: 'No' } });
	expect(refused).toHaveBeenCalledOnce();
	expect(answered).not.toHaveBeenCalled();
	expect(settled).not.toHaveBeenCalled();
});

test('no answer at all stays on the page', async () => {
	const sender = make();
	await (
		await press(sender)
	)({ type: 'error', error: { message: 'Failed to fetch' } });
	expect(sender.problem).toBe('Something went wrong. Load the page again to see what was saved.');
	expect(update).not.toHaveBeenCalled();
	expect(onanswer).not.toHaveBeenCalled();
	expect(sender.busy).toBe(false);
	expect(classList.remove).toHaveBeenCalled();
});

test('no answer at all, in the words of the form', async () => {
	const sender = createSender(onanswer, 'Look first.');
	await (
		await press(sender)
	)({ type: 'error', error: { message: 'Failed to fetch' } });
	expect(sender.problem).toBe('Look first.');
});

test('another page is followed', async () => {
	const sender = make();
	await (
		await press(sender)
	)({ type: 'redirect', location: '/login' });
	expect(update).toHaveBeenCalledOnce();
	expect(onanswer).not.toHaveBeenCalled();
});

test('a new press forgets the last problem', async () => {
	const sender = make();
	await (
		await press(sender)
	)({ type: 'failure', data: { problem: 'No' } });
	await press(sender);
	expect(sender.problem).toBe('');
});
