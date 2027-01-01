import type { RequestEvent } from '@sveltejs/kit';
import { expect, it, vi } from 'vitest';
import { compactMoney, money } from '#lib/money.js';

const api = vi.hoisted(() => ({ json: vi.fn<() => Promise<unknown>>() }));
vi.mock('#lib/server/api.js', () => ({ apiJSON: api.json }));

const { loadEarningsVisualizerViewModel } = await import('./visualizer.server.js');

it.each([
	['the one it names', 'TWD', 'USD', 'TWD'],
	['else the one of the company’s reports', '', 'EUR', 'EUR'],
	['else none', undefined, '', null]
])('prints a statement in %s', async (_name, reportedCurrency, reportsIn, currency) => {
	api.json.mockResolvedValue([
		{ date: '2026-09-30', revenue: 9.9e11, eps: 17.44, reportedCurrency }
	]);
	for (const locale of ['en', 'pt-PT'] as const) {
		const event = { locals: { locale } } as unknown as RequestEvent;
		const vm = await loadEarningsVisualizerViewModel(event, 'TSM', '', '/x', reportsIn);
		expect(vm.eps).toBe(money(17.44, currency, locale));
		expect(vm.revenue.value).toBe(compactMoney(9.9e11, currency, locale));
	}
});
