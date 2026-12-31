import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({
	page: { data: { locale: 'en' }, url: new URL('https://norviq.org/reports/?range=1M') }
}));
vi.mock('$app/state', () => state);

import SegmentedControl from './SegmentedControl.svelte';
import type { SegmentItem } from './types.js';

type Props = { items: SegmentItem[]; activePath?: string; label?: string };

const show = (props: Props) => {
	const { body } = render(SegmentedControl, { props });
	const links = [...body.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)];
	const named = (part: string) =>
		links.filter(([, attributes]) => attributes.includes(part)).map(([, , text]) => text.trim());
	return {
		name: /<nav\b[^>]*aria-label="([^"]*)"/.exec(body)?.[1],
		current: named('aria-current="page"'),
		active: named('segmented-link-active')
	};
};

const changes = [
	{ label: 'Added', path: '/x?own_list=added' },
	{ label: 'Reduced', path: '/x?own_list=reduced' }
];
const reports = [
	{ label: 'Overview', path: '/reports' },
	{ label: 'Trends', path: '/reports/trends' }
];

beforeEach(() => {
	state.page.data.locale = 'en';
});

describe('SegmentedControl', () => {
	it('names the nav, and marks the one tab of the query it is given', () => {
		const out = show({
			items: changes,
			activePath: '/x?own_list=reduced',
			label: 'Biggest changes'
		});
		expect(out).toEqual({ name: 'Biggest changes', current: ['Reduced'], active: ['Reduced'] });
	});

	it('is called "Section tabs" without a label, in both languages', () => {
		expect(show({ items: changes }).name).toBe('Section tabs');
		state.page.data.locale = 'pt-PT';
		expect(show({ items: changes }).name).toBe('Separadores da secção');
	});

	it.each([
		['/reports/trends', 'Trends'],
		['/reports/', 'Overview'],
		[undefined, 'Overview']
	])('marks the tab of a plain path: %s', (activePath, tab) => {
		const out = show({ items: reports, activePath });
		expect(out.current).toEqual([tab]);
		expect(out.active).toEqual([tab]);
	});

	it('marks nothing when no tab is the current one', () => {
		expect(show({ items: reports, activePath: '/goals' }).current).toEqual([]);
		expect(show({ items: changes, activePath: '/x' }).current).toEqual([]);
	});
});
