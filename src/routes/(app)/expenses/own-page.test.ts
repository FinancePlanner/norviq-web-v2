import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/guards.js', () => ({ requireFeature: () => Promise.resolve() }));
vi.mock('#lib/features/money/expenses/gates.server.js', () => ({
	requireProInline: () => Promise.resolve()
}));
// What the forms are filled with is not of interest here: no answer from the API.
vi.mock('#lib/server/api.js', async (original) => ({
	...(await original<object>()),
	apiFetch: () => Promise.resolve(new Response('null')),
	apiJSON: () => Promise.resolve(null)
}));

import { load as category } from './category/+page.server.js';
import { load as partner } from './partner/+page.server.js';
import { load as planItem } from './plan-item/+page.server.js';
import { load as planItemEdit } from './plan-item/[id]/+page.server.js';
import { load as record } from './record/+page.server.js';
import { load as recurring } from './recurring/+page.server.js';
import { load as recurringEdit } from './recurring/[id]/+page.server.js';
import { load as salary } from './salary/+page.server.js';

const back = async (load: unknown, query: string) => {
	const event = {
		url: new URL('http://x/expenses/form' + query),
		params: { id: '' },
		locals: { locale: 'en', session: {}, t: (text: string) => text }
	};
	return ((await (load as (e: object) => unknown)(event)) as { backURL: string }).backURL;
};

describe.each([
	['salary', salary],
	['plan-item', planItem],
	['plan-item/[id]', planItemEdit],
	['record', record],
	['category', category],
	['partner', partner],
	['recurring', recurring],
	['recurring/[id]', recurringEdit]
])('/expenses/%s', (_path, load) => {
	it('leads back to Budget, in the month of the address', async () => {
		expect(await back(load, '?month=2026-11')).toBe('/expenses?month=2026-11');
	});

	it('leads back to the pillar page it was opened from', async () => {
		expect(await back(load, '?month=2026-11&pillar=fun')).toBe(
			'/expenses/categories/fun?month=2026-11'
		);
	});
});
