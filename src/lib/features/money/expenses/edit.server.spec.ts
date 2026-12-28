import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpenseRow } from './types.js';

const apiJSON =
	vi.fn<
		(event: unknown, method: string, path: string, body?: unknown, opts?: unknown) => unknown
	>();
vi.mock('#lib/server/api.js', () => ({
	apiFetch: () => Promise.resolve(Response.json([])),
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args)
}));

const { loadEditExpenseFormVM, submitEditExpense } = await import('./edit.server.js');

const ID = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const CATEGORY = '4f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const PLAN_ITEM = '5f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const receipt = { source: 'qr', taxIdentifier: '123456789', vatTotal: 2.3 };
const saved: ExpenseRow = {
	id: ID.toUpperCase(),
	title: 'Hotel',
	amount: 92.344,
	occurredOn: '2026-12-20',
	pillar: 'fun',
	categoryId: CATEGORY,
	splitMode: 'shared',
	userSharePercent: 40,
	linkedPlanItemId: PLAN_ITEM,
	foreignAmount: 100,
	foreignCurrency: 'USD',
	exchangeRate: 0.92344,
	notes: 'Two nights',
	receiptMetadata: receipt
};
/** What the form posts when nothing was touched, without a partner. */
const untouched = {
	title: 'Hotel',
	amount: '92.34',
	occurred_on: '2026-12-20',
	pillar: 'fun',
	category_id: CATEGORY,
	notes: 'Two nights'
};

let rows: ExpenseRow[];
let partner: unknown;
let save: () => Promise<unknown>;
beforeEach(() => {
	rows = [{ ...saved, id: PLAN_ITEM, title: 'Another of that day' }, saved];
	partner = null;
	save = () => Promise.resolve({});
	apiJSON.mockReset();
	apiJSON.mockImplementation((_, method, path, __, opts) => {
		if (method === 'PATCH') return save();
		if (path === '/v1/expenses') {
			const { from, to } = (opts as { query: { from: string; to: string } }).query;
			return Promise.resolve(rows.filter((r) => r.occurredOn >= from && r.occurredOn <= to));
		}
		if (path === '/v1/expenses/partner') return Promise.resolve(partner);
		return Promise.resolve([]);
	});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

type Event = Parameters<typeof submitEditExpense>[0];
const event = (search: string, fields?: Record<string, string>, id = ID) => {
	const url = new URL(`http://x/expenses/${id}/edit${search}`);
	const body = new FormData();
	for (const [k, v] of Object.entries(fields ?? {})) body.set(k, v);
	return {
		url,
		params: { id },
		request: new Request(url, fields && { method: 'POST', body })
	} as unknown as Event;
};
const ON = '?on=2026-12-20&month=2026-12';
const submit = (fields: Record<string, string>, search = ON) =>
	submitEditExpense(event(search, fields));
const patched = async (fields: Record<string, string>) => {
	await expect(submit(fields)).rejects.toMatchObject({ status: 303 });
	const call = apiJSON.mock.calls.find(([, method]) => method === 'PATCH');
	expect(call?.[2]).toBe(`/v1/expenses/${saved.id}`);
	return call?.[3];
};
const everything = {
	title: 'Hotel',
	amount: 92.344,
	occurredOn: '2026-12-20',
	pillar: 'fun',
	categoryId: CATEGORY,
	splitMode: 'shared',
	userSharePercent: 40,
	linkedPlanItemId: PLAN_ITEM,
	foreignAmount: 100,
	foreignCurrency: 'USD',
	exchangeRate: 0.92344,
	notes: 'Two nights',
	receiptMetadata: receipt
};

describe('submitEditExpense', () => {
	// The backend empties what it is not sent.
	it('sends the whole expense back when nothing changed', async () => {
		expect(await patched(untouched)).toEqual(everything);
	});

	it('changes only what the user changed', async () => {
		expect(
			await patched({
				...untouched,
				title: ' Hotel Lisboa ',
				occurred_on: '2026-11-30',
				pillar: 'fundamentals',
				category_id: ''
			})
		).toEqual({
			...everything,
			title: 'Hotel Lisboa',
			occurredOn: '2026-11-30',
			pillar: 'fundamentals',
			categoryId: undefined
		});
	});

	it('moves the foreign amount with the amount, at the same rate', async () => {
		const body = (await patched({ ...untouched, amount: '184.688' })) as typeof everything;
		expect(body).toMatchObject({ amount: 184.688, exchangeRate: 0.92344, foreignCurrency: 'USD' });
		expect(body.foreignAmount).toBeCloseTo(200, 6);
	});

	it('keeps a cleared note cleared', async () => {
		expect(await patched({ ...untouched, notes: '' })).toEqual({ ...everything, notes: '' });
	});

	it('keeps the category and a custom pillar that the form could not offer', async () => {
		rows = [{ ...saved, pillar: 'pets' }];
		const { category_id: _, ...withoutCategories } = untouched;
		expect(await patched({ ...withoutCategories, pillar: 'pets' })).toEqual({
			...everything,
			pillar: 'pets'
		});
	});

	it('takes the split only from a form that shows it', async () => {
		expect(
			await patched({ ...untouched, split_mode: 'personal', user_share_percent: '40' })
		).toMatchObject({ splitMode: 'personal', userSharePercent: 100 });
		apiJSON.mockClear();
		expect(
			await patched({ ...untouched, split_mode: 'shared', user_share_percent: '25' })
		).toMatchObject({ splitMode: 'shared', userSharePercent: 25 });
	});

	it.each([
		['0', 0],
		['', 40],
		['33.5', 33.5],
		['150', 40]
	])('reads a share of "%s" as %d', async (typed, userSharePercent) => {
		expect(
			await patched({ ...untouched, split_mode: 'shared', user_share_percent: typed })
		).toMatchObject({ splitMode: 'shared', userSharePercent });
	});

	it('keeps an expense that the partner pays in full', async () => {
		partner = { displayName: 'Ana', defaultUserSharePercent: 60 };
		rows = [{ ...saved, userSharePercent: 0 }];
		const vm = await loadEditExpenseFormVM(event(ON));
		expect(vm).toMatchObject({ hasPartner: true, splitMode: 'shared', userSharePercent: '0' });
		expect(
			await patched({
				...untouched,
				split_mode: vm.splitMode,
				user_share_percent: vm.userSharePercent
			})
		).toMatchObject({ splitMode: 'shared', userSharePercent: 0 });
	});

	it('leaves an amount of 0 or less as it was, but takes no new one', async () => {
		rows = [{ ...saved, amount: 0, foreignAmount: null, exchangeRate: null }];
		expect(await patched({ ...untouched, amount: '0.00' })).toMatchObject({ amount: 0 });
		expect(await submit({ ...untouched, amount: '-5' })).toMatchObject({
			status: 400,
			data: { vm: { error: 'Enter a valid amount.' } }
		});
	});

	it('can be saved again when the answer to a new date was lost', async () => {
		rows = [{ ...saved, occurredOn: '2026-11-30' }];
		expect(await patched({ ...untouched, occurred_on: '2026-11-30' })).toMatchObject({
			occurredOn: '2026-11-30'
		});
		apiJSON.mockClear();
		expect(await submit(untouched)).toMatchObject({ status: 400 });
	});

	it('goes back to the page it came from', async () => {
		await expect(submit(untouched)).rejects.toMatchObject({ location: '/expenses?month=2026-12' });
		await expect(submit(untouched, `${ON}&pillar=fun`)).rejects.toMatchObject({
			location: '/expenses/categories/fun?month=2026-12'
		});
	});

	it.each([
		[{ title: ' ' }, 'Enter a title for this expense.'],
		[{ amount: '0' }, 'Enter a valid amount.'],
		[{ occurred_on: '' }, 'Enter a valid date.']
	])('refuses %o and keeps what was typed', async (wrong, error) => {
		const result = await submit({ ...untouched, notes: 'Three nights', ...wrong });
		expect(result).toMatchObject({
			status: 400,
			data: { vm: { error, notes: 'Three nights', missing: false } }
		});
		expect(apiJSON.mock.calls.some(([, method]) => method === 'PATCH')).toBe(false);
	});

	it('saves nothing over an expense that moved or was deleted meanwhile', async () => {
		rows = [];
		expect(await submit({ ...untouched, title: 'Typed' })).toMatchObject({
			status: 400,
			data: {
				vm: { title: 'Typed', error: expect.stringContaining('We couldn’t find') as string }
			}
		});
		expect(apiJSON.mock.calls.some(([, method]) => method === 'PATCH')).toBe(false);
	});

	it('hands everything back after a failed save', async () => {
		save = () => Promise.reject(new Error('backend down'));
		expect(await submit({ ...untouched, amount: '10' })).toMatchObject({
			status: 400,
			data: { vm: { amount: '10', error: 'Could not save expense. Try again.' } }
		});
	});
});

describe('loadEditExpenseFormVM', () => {
	it('finds the expense among those of its day', async () => {
		expect(await loadEditExpenseFormVM(event(ON))).toMatchObject({
			action: `/expenses/${ID}/edit${ON}`,
			title: 'Hotel',
			amount: '92.34',
			date: '2026-12-20',
			pillar: 'fun',
			selectedCategory: CATEGORY,
			notes: 'Two nights',
			splitMode: 'shared',
			userSharePercent: '40',
			missing: false,
			error: ''
		});
		expect(apiJSON.mock.calls.find(([, , path]) => path === '/v1/expenses')?.[4]).toEqual({
			query: { from: '2026-12-19', to: '2026-12-21', limit: 200 }
		});
	});

	it('says so when it is not there, or could not be read', async () => {
		for (const e of [event('?on=2026-12-20', undefined, 'nonsense'), event('')])
			expect(await loadEditExpenseFormVM(e)).toMatchObject({
				missing: true,
				error: expect.stringContaining('We couldn’t find') as string
			});
		apiJSON.mockImplementation(() => Promise.reject(new Error('down')));
		expect(await loadEditExpenseFormVM(event(ON))).toMatchObject({
			missing: true,
			error: 'Could not load this expense. Try again.'
		});
	});
});
