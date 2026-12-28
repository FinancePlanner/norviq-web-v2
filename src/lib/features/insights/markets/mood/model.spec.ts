import { describe, expect, it } from 'vitest';
import { translateLabel } from '#lib/i18n/index.js';
import { marketMoodModel, type MarketMoodDTO } from './model.js';
import { bandIndex, moodCopy } from './view.js';

export const ready: MarketMoodDTO = {
	status: 'ready',
	score: 62,
	band: 'greed',
	asOf: '2026-12-24',
	comparisons: [
		{ period: 'previous_close', score: 54, band: 'neutral', asOf: '2026-12-23' },
		{ period: 'week', score: 21, band: 'extreme_fear', asOf: '2026-12-17' }
	],
	inputs: [
		{ key: 'trend', score: 12 },
		{ key: 'volatility', score: 99 }
	]
};

describe('marketMoodModel', () => {
	it('names the band, the session and the earlier readings', () => {
		expect(marketMoodModel(ready)).toEqual({
			score: 62,
			band: 'Greed',
			asOf: '24 Dec 2026',
			comparisons: [
				{ label: 'Previous close', score: 54, band: 'Neutral' },
				{ label: '1 week ago', score: 21, band: 'Extreme fear' }
			],
			inputs: [
				{ label: 'S&P 500 above its average', score: 12 },
				{ label: 'Low volatility', score: 99 }
			]
		});
	});

	it('is null without a reading', () => {
		expect(marketMoodModel({ status: 'pending' })).toBeNull();
		expect(marketMoodModel({ status: 'ready' })).toBeNull();
		expect(marketMoodModel({ ...ready, score: 140 })).toBeNull();
	});

	it('keeps a score of 0', () => {
		expect(marketMoodModel({ ...ready, score: 0, band: 'extreme_fear' })?.score).toBe(0);
	});

	it('survives a band, a period and an input a newer server adds', () => {
		const m = marketMoodModel({
			...ready,
			band: 'euphoria',
			comparisons: [{ period: 'decade', score: 50, band: 'neutral', asOf: '2016-12-23' }],
			inputs: [{ key: 'options', score: 40 }]
		});
		expect(m).toMatchObject({ score: 62, band: 'Greed', comparisons: [], inputs: [] });
	});
});

it.each([
	[24, 0],
	[25, 1],
	[44, 1],
	[45, 2],
	[55, 2],
	[56, 3],
	[75, 3],
	[76, 4]
])('score %i is in segment %i', (score, segment) => {
	expect(bandIndex(score)).toBe(segment);
});

// These reach tLabel() in variables, which the catalogue spec cannot see.
it('has a pt-PT text for every label', () => {
	const m = marketMoodModel({
		...ready,
		comparisons: ['previous_close', 'week', 'month', 'year'].flatMap((period) =>
			['extreme_fear', 'fear', 'greed', 'extreme_greed'].map((band) => ({
				period,
				score: 1,
				band,
				asOf: ''
			}))
		),
		inputs: ['trend', 'volatility', 'breadth', 'treasuries', 'junk'].map((key) => ({
			key,
			score: 1
		}))
	})!;
	const texts = [
		...Object.values(moodCopy),
		...m.comparisons.flatMap((c) => [c.label, c.band]),
		...m.inputs.map((i) => i.label)
	];
	expect(texts.filter((s) => translateLabel('pt-PT', s) === s)).toEqual([]);
});
