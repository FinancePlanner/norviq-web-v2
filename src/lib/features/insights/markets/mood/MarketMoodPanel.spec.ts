import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';
import MarketMoodPanel from './MarketMoodPanel.svelte';
import { marketMoodModel, type MarketMoodDTO } from './model.js';

const page = vi.hoisted(() => ({ data: { locale: 'en' } }));
vi.mock('$app/state', () => ({ page }));

const dto: MarketMoodDTO = {
	status: 'ready',
	score: 62,
	band: 'greed',
	asOf: '2026-12-24',
	comparisons: [{ period: 'week', score: 21, band: 'extreme_fear', asOf: '2026-12-17' }],
	inputs: [{ key: 'volatility', score: 99 }]
};
const html = (over: Partial<MarketMoodDTO> = {}) =>
	render(MarketMoodPanel, { props: { mood: marketMoodModel({ ...dto, ...over })! } }).body;

it('writes the score, the band and the session, and marks the score on the scale', () => {
	page.data.locale = 'en';
	const body = html();
	for (const text of ['62', 'Greed', 'Close of 24 Dec 2026', '1 week ago', 'Extreme fear'])
		expect(body).toContain(text);
	expect(body).toMatch(/data-mood-marker[^>]*left: ?62%/);
	expect(body).toContain('It does not predict it. Not financial advice.');
	expect(body).toContain('data-market-share="mood"');
});

it('uses no profit, loss or gold colour and no trading words', () => {
	const body = html();
	expect(body).not.toMatch(/\b(gain|loss|success|danger|tint|primary|gold)\b/);
	expect(body).not.toMatch(/\b(buy|sell)\b/i);
});

it('leaves out what the server did not send', () => {
	const body = html({ comparisons: undefined, inputs: undefined });
	expect(body).not.toContain('ago');
	expect(body).not.toContain('<details');
});

it('speaks Portuguese', () => {
	page.data.locale = 'pt-PT';
	const body = html();
	for (const text of ['Sentimento do mercado', 'Ganância', 'Fecho de 24 dez 2026', 'Há 1 semana'])
		expect(body).toContain(text);
});
