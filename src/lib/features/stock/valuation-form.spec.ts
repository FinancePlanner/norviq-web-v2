import type { RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ json: vi.fn<() => Promise<unknown>>() }));
vi.mock('#lib/server/api.js', () => ({
	apiJSON: api.json,
	apiFetch: () => Promise.reject(new Error('not used')),
	isAPIError: () => false
}));

const { loadValuationForm } = await import('./fragments.server.js');

const range = (low: number, high: number) => ({ low, high });

beforeEach(() => api.json.mockReset());

describe('the valuation form', () => {
	it('opens with the prices that are stored', async () => {
		api.json.mockResolvedValue({
			symbol: 'NVDA',
			bearCase: range(80, 100),
			baseCase: range(0.0031, 1000),
			bullCase: range(200.5, 1234.567),
			targetDate: '2027-06-30'
		});
		expect(await loadValuationForm({} as RequestEvent, 'nvda')).toMatchObject({
			exists: true,
			bearLow: '80',
			bearHigh: '100',
			baseLow: '0.0031',
			baseHigh: '1000',
			bullLow: '200.5',
			bullHigh: '1234.567',
			targetDate: '2027-06-30'
		});
	});
});
