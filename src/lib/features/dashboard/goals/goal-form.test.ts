import { describe, expect, test } from 'vitest';
import catalogue from '#lib/i18n/pt-PT.json';
import { translateLabel } from '#lib/i18n/index.js';
import { SHOWN_PATTERNS, SHOWN_REASONS } from './form.server.js';
import {
	GOAL_TEXT,
	fraction,
	fullNote,
	offersParking,
	parkedNote,
	percentage,
	problemField,
	upgradeNote,
	yearLater
} from './goal-form.js';

test.each([
	['2026-12-31', '2027-12-31'],
	['2027-03-01', '2028-03-01'],
	['2028-02-29', '2029-02-28']
])('a year after %s is %s', (day, expected) => {
	expect(yearLater(day)).toBe(expected);
});

test.each([
	[18, 0.18],
	[14.5, 0.145],
	[19.99, 0.1999],
	[0, 0],
	[100, 1]
])('%s%% is %s, and back', (percent, share) => {
	expect(fraction(percent)).toBe(share);
	expect(percentage(share)).toBe(percent);
});

describe('the field a refusal is about', () => {
	test.each([
		['Target date must be in the future', 'targetDate'],
		["This goal's date has passed. Choose a new date first.", 'targetDate'],
		['This currency is not supported', 'baseCurrency'],
		['Base currency must be a 3-letter code', 'baseCurrency'],
		[
			"This goal already has history in EUR, so its currency can't change. Create a new goal for another currency.",
			'baseCurrency'
		],
		['Portfolio not found', 'portfolioId'],
		['Active goal allocations for a portfolio cannot exceed 100%', 'portfolioId'],
		['Create a portfolio before creating a financial goal', 'portfolioId'],
		[
			'Portfolio allocation percentages must be greater than 0 and at most 100',
			'allocationPercentage'
		],
		['Goal name is required', 'name'],
		['A savings rate must be between 0% and 10%', 'interest'],
		[GOAL_TEXT.price, 'targetAmount'],
		[GOAL_TEXT.minimum, 'debtMinimumPayment']
	])('%s', (problem, field) => {
		expect(problemField(problem)).toBe(field);
	});

	test.each([GOAL_TEXT.full, GOAL_TEXT.unknown, GOAL_TEXT.failed, ''])('none: %s', (problem) => {
		expect(problemField(problem)).toBeNull();
	});
});

test('the sentence about a parked goal has the limit in it', () => {
	expect([1, 2, 5].map(parkedNote)).toEqual([
		'Free includes 1 active goal. This one is saved as parked.',
		'Free includes 2 active goals. This one is saved as parked.',
		'Free includes 5 active goals. This one is saved as parked.'
	]);
	expect([1, 5].map((limit) => translateLabel('pt-PT', parkedNote(limit)))).toEqual([
		'O plano gratuito inclui 1 objetivo ativo. Este fica guardado em espera.',
		'O plano gratuito inclui 5 objetivos ativos. Este fica guardado em espera.'
	]);
});

test('the sentence of a refusal has the limit in it when that is known', () => {
	const notes = [null, 1, 2, 5].map(fullNote);
	expect(notes).toEqual([
		'Free has no room for another active goal. You can save this one as parked.',
		'Free includes 1 active goal. You can save this one as parked.',
		'Free includes 2 active goals. You can save this one as parked.',
		'Free includes 5 active goals. You can save this one as parked.'
	]);
	expect(notes.every(offersParking)).toBe(true);
	expect([parkedNote(2), GOAL_TEXT.failed, ''].some(offersParking)).toBe(false);
	expect(notes.map((note) => translateLabel('pt-PT', note))).toEqual([
		'O plano gratuito não tem espaço para mais um objetivo ativo. Pode guardar este em espera.',
		'O plano gratuito inclui 1 objetivo ativo. Pode guardar este em espera.',
		'O plano gratuito inclui 2 objetivos ativos. Pode guardar este em espera.',
		'O plano gratuito inclui 5 objetivos ativos. Pode guardar este em espera.'
	]);
});

test('and so has the one about making a goal active', () => {
	expect([null, 1, 5].map((limit) => translateLabel('pt-PT', upgradeNote(limit)))).toEqual([
		'O plano gratuito não tem espaço para mais um objetivo ativo. Coloque um em espera ou veja o Pro.',
		'O plano gratuito inclui 1 objetivo ativo. Coloque um em espera ou veja o Pro.',
		'O plano gratuito inclui 5 objetivos ativos. Coloque um em espera ou veja o Pro.'
	]);
});

const entries: Record<string, string> = catalogue;
test.each(Object.values(GOAL_TEXT))('has Portuguese for: %s', (text) => {
	expect(entries[text]).toBeTruthy();
});

test('the same words are the same in Portuguese', () => {
	const about = (part: string) => Object.entries(entries).filter(([text]) => text.includes(part));
	const numbers = about('our numbers');
	expect(numbers.length).toBeGreaterThan(5);
	expect(numbers.filter(([, said]) => !/os seus números/i.test(said))).toEqual([]);
	const safe = about('is safe to');
	expect(safe.length).toBeGreaterThan(2);
	expect(safe.filter(([, said]) => !said.endsWith('sem risco.'))).toEqual([]);
});

test('every sentence it looks for is one that can be shown', () => {
	const known = [
		...new Set<string>([...Object.values(GOAL_TEXT), ...SHOWN_REASONS, ...SHOWN_PATTERNS])
	];
	expect(known.filter((text) => problemField(text) === 'baseCurrency')).toHaveLength(4);
	expect(known.filter((text) => problemField(text) === 'portfolioId')).toHaveLength(4);
	expect(known.filter((text) => problemField(text) === 'allocationPercentage')).toHaveLength(2);
});
