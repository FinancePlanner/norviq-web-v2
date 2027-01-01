import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../../../../routes/layout.css';
import FinancialHealthCard from './FinancialHealthCard.svelte';

const health = {
	scoreText: '40',
	summaryText: '40/100 - Needs Attention',
	tone: 'warning',
	ringPercent: 40,
	unavailable: false
};

describe('the gauge of the health score', () => {
	afterEach(() => document.documentElement.classList.remove('dark'));

	it.each(['light', 'dark'])(
		'is a half ring filled up to the score, with the score inside (%s)',
		(theme) => {
			document.documentElement.classList.toggle('dark', theme === 'dark');
			const { container } = render(FinancialHealthCard, { health });
			const gauge = container.querySelector<HTMLElement>('[role="img"]')!;
			const arc = gauge.querySelector<HTMLElement>('.health-gauge-arc')!;
			const inner = gauge.querySelector<HTMLElement>('.health-ring-inner')!;

			const box = gauge.getBoundingClientRect();
			expect(box.width).toBe(box.height * 2);
			// 40 of 100 is 72 of the half circle's 180 degrees.
			expect(getComputedStyle(arc).backgroundImage).toMatch(/^conic-gradient\(.* 72deg/);
			// The hole is concentric: as wide as the ring is thick on each side.
			const hole = getComputedStyle(arc, '::after');
			expect(Number.parseFloat(hole.width)).toBe(Number.parseFloat(hole.height) * 2);
			expect(hole.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
			// Nothing lies over the ring but the number.
			expect(getComputedStyle(inner).backgroundColor).toBe('rgba(0, 0, 0, 0)');
			expect(inner.getBoundingClientRect().bottom).toBeCloseTo(box.bottom, 0);
		}
	);
});
