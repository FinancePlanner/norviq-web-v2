import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { translateLabel } from '#lib/i18n/index.js';
import { buildSentimentBadge, headlineCountLabel } from './sentiment.js';

test('counts headlines, in both languages', () => {
	expect([0, 1, 20].map(headlineCountLabel)).toEqual(['0 headlines', '1 headline', '20 headlines']);
	expect(translateLabel('pt-PT', '1 headline')).toBe('1 notícia');
	expect(translateLabel('pt-PT', '20 headlines')).toBe('20 notícias');

	expect(translateLabel('pt-PT', '1 headline across 4 holdings')).toBe(
		'1 notícia sobre 4 posições'
	);
	expect(translateLabel('pt-PT', '12 headlines across 4 holdings')).toBe(
		'12 notícias sobre 4 posições'
	);

	const badge = buildSentimentBadge('bullish', 0.2, null, 20);
	expect(badge).toMatchObject({ label: 'Bullish', scoreLabel: '+20', postLabel: '20 headlines' });
	expect(translateLabel('pt-PT', badge.tooltip ?? '')).toContain('20 notícias');
});

test('says that nothing was measured instead of neutral', () => {
	expect(buildSentimentBadge('neutral', null, null, 0)).toEqual({
		hasReading: false,
		label: 'No headlines',
		tooltip: 'No headlines found for this symbol in the current window.'
	});
});

// The readings come from news headlines, not from what people post.
test('no page calls the readings retail sentiment', () => {
	const wrong = readdirSync('src', { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((name) => /\.(svelte|ts|json)$/.test(name) && !/\.spec\.ts$|\.d\.ts$/.test(name))
		.filter((name) =>
			/Retail (sentiment|chatter|posts)|retail investors are posting|notable posts?\b| X posts across/.test(
				readFileSync(name, 'utf8')
			)
		);
	expect(wrong).toEqual([]);
});
