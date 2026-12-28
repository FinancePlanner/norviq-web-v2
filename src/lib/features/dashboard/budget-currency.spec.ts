import { beforeEach, expect, it, vi } from 'vitest';

let answer: () => Response | Promise<Response>;
vi.mock('#lib/server/api.js', () => ({ apiFetch: async () => answer() }));

const { loadBudgetCurrency, lookUpBudgetCurrency } = await import('./budget-currency.server.js');

const event = {} as Parameters<typeof lookUpBudgetCurrency>[0];

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

it('tells a month without a budget apart from a failed lookup', async () => {
	const lookUp = () => lookUpBudgetCurrency(event, { year: 2026, month: 12 });
	answer = () => Response.json([{ currencyCode: ' eur ' }]);
	expect(await lookUp()).toBe('EUR');
	answer = () => Response.json([]);
	expect(await lookUp()).toBeNull();
	answer = () => new Response('down', { status: 503 });
	expect(await lookUp()).toBeUndefined();
	answer = () => Promise.reject(new Error('no connection'));
	expect(await lookUp()).toBeUndefined();
});

it('loadBudgetCurrency is null for both', async () => {
	answer = () => Response.json([{ currencyCode: 'EUR' }]);
	expect(await loadBudgetCurrency(event)).toBe('EUR');
	answer = () => Response.json([]);
	expect(await loadBudgetCurrency(event)).toBeNull();
	answer = () => new Response('down', { status: 503 });
	expect(await loadBudgetCurrency(event)).toBeNull();
});
