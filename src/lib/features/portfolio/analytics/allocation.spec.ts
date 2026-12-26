import { describe, expect, it } from 'vitest';
import { mapAllocation } from './allocation.server.js';

type Summary = NonNullable<Parameters<typeof mapAllocation>[0]>;

const item = (
	symbol: string,
	value: number,
	currency = 'EUR',
	valueInBase: number | null = value
) => ({
	symbol,
	value,
	currency,
	valueInBase
});

const summary = (allocation: Summary['allocation'], over: Partial<Summary> = {}): Summary => ({
	baseCurrency: 'EUR',
	totalValue: 1000,
	totalCost: 800,
	unrealizedPnl: 200,
	realizedPnl: 0,
	cashBalance: 0,
	allocation,
	...over
});

describe('positions in several currencies', () => {
	// 1,000 EUR: ASML, 440 EUR of Toyota (80,000 JPY) and 60 EUR cash. BRL has
	// no exchange rate, so the total leaves VALE3 out.
	const vm = mapAllocation(
		summary(
			[
				item('VALE3', 900, 'BRL', null),
				item('7203', 80_000, 'JPY', 440),
				item('ASML', 500),
				item('CASH', 60)
			],
			{ cashBalance: 60 }
		),
		null,
		'en'
	);

	it('weighs and prints each holding in the base currency', () => {
		expect(vm.positions.map((r) => [r.label, r.value, r.percent])).toEqual([
			['ASML', '€500.00', '50.0%'],
			['7203', '€440.00', '44.0%'],
			['Cash', '€60.00', '6.0%'],
			['VALE3', 'R$900.00', '—']
		]);
	});

	it('counts cash as neither a position nor a link', () => {
		expect(vm.positionCount).toBe(3);
		expect(vm.positions.map((r) => r.href)).toEqual([
			'/portfolio/ASML',
			'/portfolio/7203',
			'',
			'/portfolio/VALE3'
		]);
	});

	it('gives the gain on cost', () => {
		expect(vm.gain).toEqual({ fraction: 0.25, amount: 200 });
	});
});

describe('concentration', () => {
	it('flags a position from 25%, but never cash', () => {
		const vm = mapAllocation(
			summary([item('CASH', 500), item('A', 250), item('B', 249), item('C', 1)], {
				cashBalance: 500
			}),
			null,
			'en'
		);
		expect(vm.positions.map((r) => [r.label, r.over])).toEqual([
			['Cash', false],
			['A', true],
			['B', false],
			['C', false]
		]);
	});

	it('keeps the ticker CASH apart from the cash balance', () => {
		const vm = mapAllocation(summary([item('CASH', 700), item('A', 300)]), null, 'en');
		expect(vm.positions[0]).toMatchObject({ label: 'CASH', over: true });
		expect(vm.positionCount).toBe(2);
	});

	it('mentions the top three from 60%, and only with more than three positions', () => {
		const top = (...values: number[]) =>
			mapAllocation(summary(values.map((v, i) => item('S' + i, v))), null, 'en').topThree;
		expect(top(200, 200, 200, 200, 200)).toBe('60.0%');
		expect(top(190, 190, 190, 190, 240)).toBe('62.0%');
		expect(top(180, 180, 160, 160, 160, 160)).toBe('');
		expect(top(500, 300, 200)).toBe('');
	});
});

describe('sectors', () => {
	const sector = (name: string, value: number, ...symbols: string[]) => ({
		sector: name,
		value,
		holdings: symbols.map((symbol) => ({ symbol }))
	});
	const vm = mapAllocation(
		summary([item('XOM', 350), item('ABC', 450), item('CASH', 200)], { cashBalance: 200 }),
		{ sectors: [sector('Unknown', 450, 'ABC'), sector('Energy', 350, 'XOM')] },
		'en'
	);

	it('names the sector of each position, and leaves out the unknown ones', () => {
		expect(vm.positions.map((r) => [r.label, r.sector])).toEqual([
			['ABC', ''],
			['XOM', 'Energy'],
			['Cash', '']
		]);
	});

	it('weighs sectors against the same total as positions, cash included', () => {
		expect(vm.sectors.map((r) => [r.label, r.value, r.percent, r.over])).toEqual([
			['Unknown', '€450.00', '45.0%', false],
			['Energy', '€350.00', '35.0%', true],
			['Cash', '€200.00', '20.0%', false]
		]);
	});

	it('names funds, and warns about a large share of them like any sector', () => {
		const funds = mapAllocation(
			summary([item('VT', 600), item('XOM', 400)]),
			{ sectors: [sector('Funds', 600, 'VT'), sector('Energy', 400, 'XOM')] },
			'en'
		);
		expect(funds.positions.map((r) => r.sector)).toEqual(['Funds', 'Energy']);
		expect(funds.sectors.map((r) => [r.label, r.over])).toEqual([
			['Funds', true],
			['Energy', true]
		]);
	});
});

it('has nothing to show without a summary', () => {
	expect(mapAllocation(null, null, 'en')).toMatchObject({
		totalValue: '',
		gain: null,
		positions: []
	});
});
