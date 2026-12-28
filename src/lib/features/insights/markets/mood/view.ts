// What the panel itself needs in the browser. Kept apart from model.ts, which
// runs on the server and brings Cadence's date helpers with it.

/** Where the bands meet, for the scale's segments and ticks. */
export const BAND_EDGES = [0, 25, 45, 55, 75, 100] as const;

/** The segment a score falls in. The server's bands: 45 and 55 are neutral, 75 is greed. */
export function bandIndex(score: number): number {
	if (score < 25) return 0;
	if (score < 45) return 1;
	if (score <= 55) return 2;
	return score <= 75 ? 3 : 4;
}

export const moodCopy = {
	title: 'Market mood',
	inputs: 'Each input runs from 0, fear, to 100, greed, against its own last three years.',
	footer: 'Describes the market today. It does not predict it. Not financial advice.'
} as const;

export interface MarketMoodModel {
	score: number;
	/** Never empty: a band this version does not know falls back to the score's own. */
	band: string;
	/** "24 Dec 2026", the session the score is for. */
	asOf: string;
	/** An earlier reading the server does not have is left out, never shown as 0. */
	comparisons: { label: string; score: number; band: string }[];
	inputs: { label: string; score: number }[];
}
