/** The Markets cards that can be shared as an image, as the backend names them. */
export const MARKET_SHARE_CARDS = ['mood', 'heatmap', 'movers'] as const;

/** Two or three companies people choose; see comparison.ts. */
export const COMPARISON_CARD = 'comparison';

export type MarketShareCard = (typeof MARKET_SHARE_CARDS)[number];

export const isMarketShareCard = (card: string): card is MarketShareCard =>
	(MARKET_SHARE_CARDS as readonly string[]).includes(card);

/** The language is in the URL, so a cached image never answers for the other one. */
export const marketShareURL = (card: MarketShareCard, lang: string) =>
	`/markets/share/${card}.png?lang=${encodeURIComponent(lang)}`;
