import { describe, expect, it } from 'vitest';
import fixtures from './__fixtures__/focus.json';
import { focusItems, type FocusInput, type FocusItem } from './focus.js';

// The DS 2.0 Today focus rules (spec § 9.1 item 4), proven by the shared golden
// cases. The master is docs/design-system-fixtures/focus.json (version
// 2026-12-02b); the copy here is byte-for-byte, and every platform runs it.

interface FocusCase {
	name: string;
	today: string;
	input: FocusInput;
	dismissed: string[];
	expected: FocusItem[];
}

// JSON widens string literals; the fixture is the contract, so narrow it here.
const cases = fixtures.cases as unknown as FocusCase[];

describe('focusItems (shared fixture)', () => {
	it.each(cases)('$name', (c) => {
		expect(focusItems(c.input, c.today, new Set(c.dismissed))).toEqual(c.expected);
	});
});

describe('focusItems: unknown setup', () => {
	// Not a fixture case: a failed onboarding read is an input gap (setup null),
	// not a rule. With setup unknown, nothing nags an established user.
	it('produces no setup item when the onboarding progress is unknown', () => {
		const input: FocusInput = {
			budget: null,
			goals: [],
			alerts: [],
			earnings: [],
			heldSymbols: [],
			setup: null
		};
		expect(focusItems(input, '2026-11-20', new Set())).toEqual([]);
	});
});
