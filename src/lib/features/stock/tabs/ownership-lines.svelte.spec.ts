import { render } from 'vitest-browser-svelte';
import { expect, it } from 'vitest';
import TechnicalsStrip from '#lib/components/norviq/TechnicalsStrip.svelte';
import { inkLines } from '#lib/styles/ink-lines.js';
import '../../../../routes/layout.css';
import type { OwnershipTabVM } from '../detail.js';
import OwnershipTab from './OwnershipTab.svelte';

it('draws the rows and pills of the ownership cards in the border colour', () => {
	const trade = { date: '2026-01-02', name: 'A. Person', kind: 'Buy', shares: '1', value: '2' };
	const disclosed = {
		politician: 'B. Person',
		chamber: 'Senate',
		type: 'Buy',
		amountRange: '1-2',
		transactionDate: '2026-01-02'
	};
	const vm = {
		hasData: true,
		insider: {
			present: true,
			windowLabel: 'Last 90 days',
			buys: 1,
			sells: 0,
			netShares: '1',
			clusterBuy: 'Cluster buy',
			trades: [trade]
		},
		institutional: { present: true, holders: [{ name: 'A fund', shares: '1', change: '1' }] },
		congress: { present: true, trades: [disclosed] }
	} as unknown as OwnershipTabVM;
	const { container } = render(OwnershipTab, { vm });
	expect(container.querySelectorAll('tbody tr')).toHaveLength(3);
	expect(inkLines(container)).toEqual([]);
});

it('draws the technical pills in the border colour', () => {
	const { container } = render(TechnicalsStrip, {
		vm: {
			present: true,
			trendLabel: 'Uptrend',
			crossLabel: 'Golden cross',
			hasRSI: true,
			rsi: '55',
			hasMACD: true,
			macdLabel: 'above signal'
		}
	});
	expect(container.querySelectorAll('.rounded-full.border')).toHaveLength(4);
	expect(inkLines(container)).toEqual([]);
});
