// The Cadence share card: a 1080×1350 PNG of one stock's monthly reading,
// drawn with the article cards' rasteriser and fonts. Dark scope of the
// Precision palette. It shows what the tab shows and nothing else: no
// candlesticks, no returns, no trading-signal wording, no glow.

import { Canvas, type RGB } from '#lib/features/public/sharecard/raster.js';
import { fit, loadFonts, wrap } from '#lib/features/public/sharecard/sharecard.server.js';
import { Face } from '#lib/features/public/sharecard/ttf.js';
import {
	cadenceCopy,
	cadencePrice,
	chartGeometry,
	levelText,
	nearestLevels,
	shareTitle,
	zoneStyle,
	type CadenceLevel,
	type CadenceTabModel
} from './model.js';
import type { CadenceZoneKind } from './types.js';

export interface CadenceCardText {
	/** "RKLB · Monthly · 18 Dec 2026". */
	title: string;
	/** "$60.00", or "60.00" when the currency is unknown. */
	close: string;
	/** Up to three, nearest the close: "2x below $55.10". */
	levels: { level: CadenceLevel; text: string }[];
}

/**
 * The card's words and prices, apart from the drawing so they can be tested.
 * Prices carry the listing currency; an unknown one prints plain numbers,
 * never a guessed "$".
 */
export function cadenceCardText(model: CadenceTabModel, currency: string): CadenceCardText {
	const headline = model.headline;
	if (!model.shareable || !headline) throw new Error('cadence card: no reading');
	const price = (v: number) => cadencePrice(v, currency, 'en');
	return {
		title: shareTitle(model),
		close: price(headline.close),
		levels: nearestLevels(model.levels, headline.close).map((level) => ({
			level,
			text: levelText(level, price(level.price))
		}))
	};
}

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1350;

const hex = (h: string): RGB => [
	parseInt(h.slice(1, 3), 16),
	parseInt(h.slice(3, 5), 16),
	parseInt(h.slice(5, 7), 16)
];

/**
 * design/tokens.json, dark scope. card.server.spec.ts keeps these equal to
 * the token file, which is not bundled into the Worker.
 */
export const CARD_COLORS = {
	page: '#0A101A',
	card: '#111B2B',
	foreground: '#E9E9E5',
	muted: '#9DA9B8',
	zones: {
		x4: '#C4962B',
		x3: '#966300',
		x2: '#3475C4',
		steady: '#959DA8',
		extended: '#765BB6',
		very_extended: '#B57FE2'
	}
} as const;

const page = hex(CARD_COLORS.page);
const panel = hex(CARD_COLORS.card);
const foreground = hex(CARD_COLORS.foreground);
const muted = hex(CARD_COLORS.muted);
/** Champagne Gold, the brand mark's colour on the article cards. */
const gold: RGB = [0xd8, 0xb4, 0x77];

function zoneColor(kind: CadenceZoneKind): RGB {
	const zones: Record<string, string> = CARD_COLORS.zones;
	return hex(zones[kind] ?? CARD_COLORS.zones.steady);
}

const mix = (under: RGB, over: RGB, a: number): RGB => [
	Math.round(under[0] + (over[0] - under[0]) * a),
	Math.round(under[1] + (over[1] - under[1]) * a),
	Math.round(under[2] + (over[2] - under[2]) * a)
];

/** The model must be `shareable`; `currency` is the listing currency, or empty. */
export async function renderCadenceCard(
	model: CadenceTabModel,
	currency: string
): Promise<Uint8Array> {
	const words = cadenceCardText(model, currency);
	const headline = model.headline!;
	const { regular, bold } = loadFonts();
	const img = new Canvas(CARD_WIDTH, CARD_HEIGHT, page);
	const pad = 72;
	const width = CARD_WIDTH - 2 * pad;

	// Mark and title.
	img.drawText(new Face(bold, 34), pad, 112, 'NORVIQ', gold);
	const titleFace = new Face(bold, 46);
	img.drawText(titleFace, pad, 196, fit(titleFace, words.title, width), foreground);

	// Zone badge: the zone word in the text ink on a wash of the zone colour,
	// led by a dot of that colour. The current 4x or 3x zone gets a gold ring.
	const style = zoneStyle(headline.kind);
	const zone = zoneColor(headline.kind);
	const badgeFace = new Face(bold, 40);
	const badgeH = 72;
	const badgeY = 236;
	const dot = 11;
	const chip = (x: number, text: string, color: RGB | null, ring: boolean): number => {
		const lead = color ? dot * 2 + 16 : 0;
		const w = 28 + lead + badgeFace.measure(text) + 28;
		if (ring) {
			img.fillRoundRect(x - 3, badgeY - 3, w + 6, badgeH + 6, badgeH / 2 + 3, gold);
			img.fillRoundRect(x, badgeY, w, badgeH, badgeH / 2, page);
		}
		img.fillRoundRect(x, badgeY, w, badgeH, badgeH / 2, color ?? muted, color ? 0.2 : 0.14);
		if (color) img.fillCircle(x + 28 + dot, badgeY + badgeH / 2, dot, color);
		img.drawText(badgeFace, x + 28 + lead, badgeY + 50, text, foreground);
		return x + w;
	};
	const badgeEnd = chip(pad, style.title, zone, style.isGolden);
	if (headline.shortHistory) chip(badgeEnd + 16, cadenceCopy.shortHistory, null, false);

	// The close.
	img.drawText(new Face(regular, 30), pad, 372, 'Close', muted);
	img.drawText(new Face(bold, 60), pad, 440, words.close, foreground);

	// Chart: closes with each period tinted by the zone it closed in, and
	// dashed lines where the nearest zones start.
	const levels = words.levels.map((l) => l.level);
	const box = { x: pad, y: 488, width, height: 520 };
	img.fillRoundRect(box.x, box.y, box.width, box.height, 24, panel);
	const plot = { x: box.x + 28, y: box.y + 28, width: box.width - 56, height: box.height - 96 };
	const g = chartGeometry(model.chartPoints, levels, plot, 4);
	const small = new Face(regular, 24);
	if (g) {
		for (const band of g.bands) {
			const golden = zoneStyle(band.zone).isGolden;
			img.fillRect(
				Math.round(band.x),
				plot.y,
				Math.max(1, Math.round(band.x + band.width) - Math.round(band.x)),
				plot.height,
				mix(panel, zoneColor(band.zone), golden ? 0.3 : 0.2)
			);
		}
		for (const l of g.levels) {
			const y = Math.round(l.y);
			const color = zoneColor(l.level.kind);
			for (let x = plot.x; x < plot.x + plot.width; x += 22) {
				img.fillRect(x, y - 1, Math.min(13, plot.x + plot.width - x), 3, color);
			}
		}
		img.strokePolyline(g.line, 5, foreground);
		// Labels go over the line, so a zone's name is never struck through.
		for (const l of g.levels) {
			if (!l.labelled) continue;
			const y = Math.round(l.y);
			const text = zoneStyle(l.level.kind).title;
			const w = small.measure(text) + 20;
			img.fillRoundRect(plot.x + 8, y - 17, w, 34, 17, panel);
			img.drawText(small, plot.x + 18, y + 8, text, muted);
		}
		const last = g.line.at(-1)!;
		img.fillCircle(last[0], last[1], 11, headline.isGolden ? gold : foreground);
		for (const t of g.xTicks) {
			const w = small.measure(t.label);
			// Labels end at their tick, so the newest is never cut off.
			img.drawText(small, Math.max(plot.x, t.x - w), plot.y + plot.height + 44, t.label, muted);
		}
	} else {
		img.drawText(small, plot.x, plot.y + 40, cadenceCopy.chartEmpty, muted);
	}

	// Up to three levels.
	const levelFace = new Face(regular, 36);
	let y = box.y + box.height + 76;
	for (const l of words.levels) {
		img.fillCircle(pad + 10, y - 12, 10, zoneColor(l.level.kind));
		img.drawText(levelFace, pad + 40, y, fit(levelFace, l.text, width - 40), foreground);
		y += 58;
	}

	// Footer.
	const footerFace = new Face(regular, 24);
	const lines = wrap(footerFace, cadenceCopy.cardFooter, width, 2);
	let fy = CARD_HEIGHT - pad - (lines.length - 1) * 32;
	for (const line of lines) {
		img.drawText(footerFace, pad, fy, line, muted);
		fy += 32;
	}
	return img.png();
}
