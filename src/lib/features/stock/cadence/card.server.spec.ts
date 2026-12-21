import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
	CARD_COLORS,
	CARD_HEIGHT,
	CARD_WIDTH,
	cadenceCardText,
	renderCadenceCard
} from './card.server.js';
import { detail, history, monthly, zone } from './fixtures.js';
import { cadenceTabModel } from './model.js';

const isPNG = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const size = (b: Uint8Array) => {
	const dv = new DataView(b.buffer, b.byteOffset);
	return [dv.getUint32(16), dv.getUint32(20)];
};

/** CADENCE_CARD_OUT=<dir> writes the cards there, to look at them. */
function save(name: string, png: Uint8Array) {
	const dir = process.env.CADENCE_CARD_OUT;
	if (!dir) return;
	mkdirSync(dir, { recursive: true });
	writeFileSync(`${dir}/${name}.png`, png);
}

const levels = { x4: 22, x3: 41.2, x2: 55.1, extended: 90, veryExtended: 120 };

describe('cadence share card', () => {
	it('draws a full-history reading', async () => {
		const model = cadenceTabModel(
			detail({ timeframes: { M: monthly({ priceLevels: levels }) } }),
			'M'
		);
		const png = await renderCadenceCard(model, 'USD');
		expect(isPNG(png)).toBe(true);
		expect(size(png)).toEqual([CARD_WIDTH, CARD_HEIGHT]);
		save('full', png);
	});

	it('draws a short-history golden reading without a currency', async () => {
		const model = cadenceTabModel(
			detail({
				timeframes: {
					M: monthly({
						forming: zone({
							zone: 'x3',
							cappedZone: 'x3',
							percentile: 0.08,
							sampleCount: 45,
							shortHistory: true,
							historyMonths: 54
						}),
						history: history(53),
						priceLevels: { ...levels, x4: null, veryExtended: null }
					})
				}
			}),
			'M'
		);
		const png = await renderCadenceCard(model, '');
		expect(isPNG(png)).toBe(true);
		save('short', png);
	});

	it('refuses a stock with no reading', async () => {
		const model = cadenceTabModel(detail({ status: 'pending', timeframes: {} }), 'M');
		await expect(renderCadenceCard(model, 'USD')).rejects.toThrow('no reading');
	});

	it('refuses a reading with not enough history', async () => {
		const model = cadenceTabModel(
			detail({
				timeframes: {
					M: monthly({ forming: zone({ zone: 'insufficient', cappedZone: 'insufficient' }) })
				}
			}),
			'M'
		);
		expect(model.state).toBe('ready');
		await expect(renderCadenceCard(model, 'USD')).rejects.toThrow('no reading');
	});

	it('prints the close and the levels in the listing currency', () => {
		const model = cadenceTabModel(
			detail({ timeframes: { M: monthly({ priceLevels: levels }) } }),
			'M'
		);
		const text = cadenceCardText(model, 'USD');
		expect(text.title).toBe('TEST · Monthly · 18 Dec 2026');
		expect(text.close).toBe('$60.00');
		expect(text.levels.map((l) => l.text)).toEqual([
			'3x below $41.20',
			'2x below $55.10',
			'Extended above $90.00'
		]);
		expect(cadenceCardText(model, 'EUR').close).toBe('€60.00');
	});

	it('prints plain numbers when the currency is unknown, never a guessed "$"', () => {
		const model = cadenceTabModel(
			detail({ timeframes: { M: monthly({ priceLevels: levels }) } }),
			'M'
		);
		for (const currency of ['', '-']) {
			const text = cadenceCardText(model, currency);
			expect(text.close).toBe('60.00');
			expect(text.levels.map((l) => l.text)).toContain('2x below 55.10');
		}
	});

	it('uses the dark-scope colours of design/tokens.json', () => {
		type Token = { $extensions: { norviq: { dark: string } } };
		const tokens = JSON.parse(readFileSync('design/tokens.json', 'utf8')) as {
			color: {
				cadence: Record<string, Token>;
				surface: Record<string, Token>;
				text: Record<string, Token>;
			};
		};
		const dark = (t: Token) => t.$extensions.norviq.dark;
		const c = tokens.color;
		expect(CARD_COLORS.zones).toEqual({
			x4: dark(c.cadence.x4),
			x3: dark(c.cadence.x3),
			x2: dark(c.cadence.x2),
			steady: dark(c.cadence.steady),
			extended: dark(c.cadence.extended),
			very_extended: dark(c.cadence.veryExtended)
		});
		expect(CARD_COLORS.page).toBe(dark(c.surface.page));
		expect(CARD_COLORS.card).toBe(dark(c.surface.card));
		expect(CARD_COLORS.foreground).toBe(dark(c.text.primary));
		expect(CARD_COLORS.muted).toBe(dark(c.text.secondary));
	});
});
