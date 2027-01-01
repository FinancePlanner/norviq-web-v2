import { beforeEach, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';

const answers: Record<string, unknown> = {};
vi.mock('#lib/features/dashboard/fetch.server.js', () => ({
	getJSON: (_: unknown, path: string) =>
		Promise.resolve({ data: answers[path] ?? null, status: path in answers ? 200 : 404 })
}));

import { loadEconomyViewModel } from './load.server.js';

const gauge = { name: 'CPI', nowValue: 3 };
const item = (name: string, latestPrice: number | null, currency = 'USD') => ({
	id: name,
	name,
	latestPrice,
	currency,
	changeYoY: 1.5
});
beforeEach(() => {
	answers['/v1/macro/inflation/current'] = { headline: gauge, currency: 'USD' };
});
const load = (section: 'inflation' | 'personal', locale: 'en' | 'pt-PT' = 'en') =>
	loadEconomyViewModel({ locals: { locale } } as RequestEvent, section, 'US', '/economy');

it('shows everyday prices with their cents', async () => {
	answers['/v1/macro/items'] = {
		items: [
			item('Electricity per kWh', 0.193),
			item('Eggs', 2.5),
			item('Bread', 1.799),
			item('Coffee', 9),
			item('Coffee in Brazil', 1234.5, 'BRL'),
			item('Water per litre', 0.079),
			item('Gas per kWh', 0.08),
			item('No price', null)
		]
	};
	expect((await load('inflation')).items.map((i) => i.value)).toEqual([
		'$0.19',
		'$2.50',
		'$1.80',
		'$9.00',
		'R$1,234.50',
		'$0.079',
		'$0.08',
		'+1.5% YoY'
	]);
	expect((await load('inflation', 'pt-PT')).items[1].value).toBe('2,50\u00a0US$');
});

it('shows the amounts of your own inflation with their cents', async () => {
	answers['/v1/macro/inflation/personal'] = {
		currency: 'EUR',
		averageMonthlySpend: 0.4,
		mappedSpend: 1300.25,
		totalSpend: 1532.5,
		estimatedAnnualImpact: 12.34,
		components: [
			{ category: 'Food', macroCategory: 'Food', spend: 99.9, weight: 7, inflationRate: 2 }
		]
	};
	const { personal } = await load('personal');
	expect([
		personal.monthlySpend,
		personal.mappedSpend,
		personal.totalSpend,
		personal.annualImpact,
		personal.components[0].spend
	]).toEqual(['€0.40', '€1,300.25', '€1,532.50', '€12.34', '€99.90']);
});
