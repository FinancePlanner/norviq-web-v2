import { expect, test, vi } from 'vitest';

const vm = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock('#lib/features/portfolio/analytics/subpages.server.js', () => ({
	emptyDividendsViewModel: () => ({ available: false, annualProjectedIncome: '' }),
	loadDividendsViewModel: () => Promise.resolve(vm.current)
}));

const { load } = await import('./+page.server.js');
const run = (isPro: boolean) =>
	load({ parent: () => Promise.resolve({ isPro }) } as unknown as Parameters<
		typeof load
	>[0]) as Promise<{ vm: Record<string, unknown> }>;

test('a free account never receives the figures, only that they exist', async () => {
	vm.current = { available: true, annualProjectedIncome: '€120.00' };
	expect((await run(false)).vm).toEqual({ available: true, annualProjectedIncome: '' });
	expect((await run(true)).vm).toEqual(vm.current);
});

test('a free account sees that the data is missing, not a gate', async () => {
	vm.current = { available: false, annualProjectedIncome: '' };
	expect((await run(false)).vm.available).toBe(false);
});
