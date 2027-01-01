import { describe, expect, test } from 'vitest';
import { readPay, readShare, splitOf } from './budget.js';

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
		[' € 2,600 ', 2600],
		['2600 €', 2600],
		['0.5', 0.5]
	])('%j is %d', (typed, pay) => {
		expect(readPay(typed)).toBe(pay);
	});

	test.each(['', ' ', '0', '0,00', '-5', 'abc', '2600 a month', '26,00,0', '2.600.5', '1e5', '€'])(
		'%j is not a pay',
		(typed) => {
			expect(readPay(typed)).toBeNull();
		}
	);

	test('has a limit', () => {
		expect(readPay('1000000000000')).toBe(1e12);
		expect(readPay('1000000000001')).toBeNull();
		expect(readPay('9'.repeat(400))).toBeNull();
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
