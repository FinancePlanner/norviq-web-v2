// Turns GET /v1/market/mood into what the market mood panel and line show. Run on
// the server. Pure, so the wording and the tolerance for a newer server
// are unit-tested. The score describes the market and predicts nothing, and no
// text here says what to do about it.

import { formatDay } from '#lib/features/stock/cadence/model.js';
import { bandIndex, type MarketMoodModel } from './view.js';

export interface MarketMoodDTO {
	status: string;
	score?: number;
	band?: string;
	asOf?: string;
	comparisons?: { period: string; score: number; band: string; asOf: string }[];
	inputs?: { key: string; score: number }[];
}

const BANDS = new Map([
	['extreme_fear', 'Extreme fear'],
	['fear', 'Fear'],
	['neutral', 'Neutral'],
	['greed', 'Greed'],
	['extreme_greed', 'Extreme greed']
]);

const PERIODS = new Map([
	['previous_close', 'Previous close'],
	['week', '1 week ago'],
	['month', '1 month ago'],
	['year', '1 year ago']
]);

/** Each name says what a high score means, so "99" never reads as "very volatile". */
const INPUTS = new Map([
	['trend', 'S&P 500 above its average'],
	['volatility', 'Low volatility'],
	['breadth', 'Large companies above their average'],
	['treasuries', 'Stocks ahead of Treasuries'],
	['junk', 'Risky bonds ahead of Treasuries']
]);

const bandWord = (band: string | undefined, score: number): string =>
	BANDS.get(band ?? '') ?? [...BANDS.values()][bandIndex(score)];

const isScore = (v: unknown): v is number =>
	typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;

/** Null while the server has no reading yet, or when its answer has no usable score. */
export function marketMoodModel(dto: MarketMoodDTO): MarketMoodModel | null {
	if (dto.status !== 'ready' || !isScore(dto.score)) return null;
	return {
		score: dto.score,
		band: bandWord(dto.band, dto.score),
		asOf: formatDay(dto.asOf),
		comparisons: (dto.comparisons ?? []).flatMap((c) => {
			const label = PERIODS.get(c.period);
			return label && isScore(c.score)
				? [{ label, score: c.score, band: bandWord(c.band, c.score) }]
				: [];
		}),
		inputs: (dto.inputs ?? []).flatMap((i) => {
			const label = INPUTS.get(i.key);
			return label && isScore(i.score) ? [{ label, score: i.score }] : [];
		})
	};
}
