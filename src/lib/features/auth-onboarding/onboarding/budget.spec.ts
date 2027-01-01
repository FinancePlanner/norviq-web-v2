import { describe, expect, test } from 'vitest';
import { amountsOf, readPay, readShare, splitOf } from './budget.js';

describe('the pay as it is typed', () => {
	test.each<[string, number]>([
		['2600', 2600],
		['2600.5', 2600.5],
		['2600,50', 2600.5],
		['2,600', 2600],
		['2.600', 2600],
		['2 600', 2600],
		['2 600,5', 2600.5],
		["2'600.50", 2600.5],
		['2,600.50', 2600.5],
		['2.600,50', 2600.5],
		['1,234,567', 1234567],
		['1,00,000', 100000],
		['12,34,567.50', 1234567.5],
		[' € 2,600 ', 2600],
		['2600 €', 2600],
		['2600 EUR', 2600],
		['eur 2.600', 2600],
		['0.5', 0.5]
	])('%j is %d', (typed, pay) => {
		expect(readPay(typed, 'EUR')).toBe(pay);
	});

	test.each([
		['US$ 2600', 'USD'],
		['$2,600', 'USD'],
		['R$ 2600', 'BRL'],
		['2600 kr', 'SEK'],
		['₹ 2,600', 'INR'],
		['¥2,600', 'JPY']
	])('%j is 2600 in %s', (typed, currency) => {
		expect(readPay(typed, currency)).toBe(2600);
	});

	test.each([
		'',
		' ',
		'0',
		'0,00',
		'-5',
		'abc',
		'2600 a month',
		'26,00,0',
		'1.00.000',
		'2.600.5',
		'1e5',
		'€',
		'$2600',
		'2600 USD'
	])('%j is not a pay in euros', (typed) => {
		expect(readPay(typed, 'EUR')).toBeNull();
	});

	test.each(['2600.50', '2600,5', '2,600.00'])('%j is not one in yen', (typed) => {
		expect(readPay(typed, 'JPY')).toBeNull();
	});

	test('has a limit', () => {
		expect(readPay('1000000000000', 'EUR')).toBe(1e12);
		expect(readPay('1000000000001', 'EUR')).toBeNull();
		expect(readPay('9'.repeat(400), 'EUR')).toBeNull();
	});
});

describe('a percentage as it is typed', () => {
	test.each<[string, number | null]>([
		['', 0],
		[' ', 0],
		['0', 0],
		['50', 50],
		['33.3', 33.3],
		['33,333', 33.333],
		['20 %', 20],
		['-5', null],
		['half', null],
		['1.2.3', null],
		['1e2', null]
	])('%j is %j', (typed, share) => {
		expect(readShare(typed)).toBe(share);
	});
});

describe('the split', () => {
	test.each<[(number | null)[], object]>([
		[[0, 0, 0], { kind: 'left', percent: 100 }],
		[[50, 30, 19], { kind: 'left', percent: 1 }],
		[[50, 30, 21], { kind: 'over', percent: 1 }],
		[[50, 30, 19.5], { kind: 'left', percent: 0.5 }],
		[[50, 30, 20], { kind: 'done', percent: 0 }],
		// What computers make of three times 33.3 is a little less than 99.9.
		[[33.3, 33.3, 33.3], { kind: 'done', percent: 0 }],
		[[50, 30, 20.1], { kind: 'done', percent: 0 }],
		[[50, 30, 20.2], { kind: 'over', percent: 0.2 }],
		[[50, null, 50], { kind: 'unreadable', percent: 0 }]
	])('%j', (shares, expected) => {
		expect(splitOf(shares)).toEqual(expected);
	});
});

describe('the amounts of the split', () => {
	test.each<[number, (number | null)[], string, (number | null)[]]>([
		[2600, [50, 30, 20], 'EUR', [1300, 780, 520]],
		// What rounding leaves over goes to the largest part.
		[1850.5, [33.3, 33.3, 33.4], 'EUR', [616.22, 616.22, 618.06]],
		[100.01, [25, 25, 50], 'EUR', [25, 25, 50.01]],
		[1001, [50, 25, 25], 'JPY', [501, 250, 250]],
		// Not exactly all of it, so the amounts are what the percentages say.
		[2600, [33.3, 33.3, 33.3], 'EUR', [865.8, 865.8, 865.8]],
		[100000, [33.333, 33.333, 33.333], 'EUR', [33333, 33333, 33333]],
		[2600, [30, 50.1, 20], 'EUR', [780, 1302.6, 520]],
		[2600, [33.3, 33.3, 0], 'EUR', [865.8, 865.8, 0]],
		[2600, [50, null, 20], 'EUR', [1300, null, 520]]
	])('%d in %j %s', (pay, shares, currency, amounts) => {
		expect(amountsOf(pay, shares, currency)).toEqual(amounts);
	});
});
