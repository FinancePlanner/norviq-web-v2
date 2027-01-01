import { isRedirect } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
vi.mock('#lib/server/guards.js', () => ({ requireFeature: () => Promise.resolve() }));
const GET = vi.fn<(path: string) => Promise<unknown>>();
const PATCH = vi.fn<(path: string, opts: { body: unknown }) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({ api: () => ({ GET, PATCH }) }));

const { load, actions } = await import('./+page.server.js');
const { default: Page } = await import('./+page.svelte');

const SNAPSHOT = '0a1b2c3d-1111-4222-8333-444455556666';
const ITEMS = [
	'aaaaaaaa-1111-4222-8333-bbbbbbbbbbbb',
	'cccccccc-1111-4222-8333-dddddddddddd',
	'eeeeeeee-1111-4222-8333-ffffffffffff'
];

const stored = [
	{
		title: 'Rent',
		plannedAmount: 1234.56,
		targetType: 'percentageIncome',
		incomePercentage: 12.5,
		thresholdOverride: 0,
		reallocationEligible: true
	},
	{
		title: 'Books',
		plannedAmount: 80,
		targetType: 'fixed',
		incomePercentage: null,
		thresholdOverride: null,
		reallocationEligible: false
	},
	{
		title: 'Trips',
		plannedAmount: 0,
		targetType: 'percentageIncome',
		incomePercentage: 0,
		thresholdOverride: 7.5,
		reallocationEligible: false
	}
];

/** What an unchanged save has to send back: the stored settings, ids in small letters. */
const unchanged = [
	{
		id: ITEMS[0],
		plannedAmount: 1234.56,
		targetType: 'percentageIncome',
		incomePercentage: 12.5,
		thresholdOverride: 0,
		reallocationEligible: true
	},
	{ id: ITEMS[1], plannedAmount: 80, targetType: 'fixed', reallocationEligible: false },
	{
		id: ITEMS[2],
		plannedAmount: 0,
		targetType: 'percentageIncome',
		incomePercentage: 0,
		thresholdOverride: 7.5,
		reallocationEligible: false
	}
];

type LoadEvent = Parameters<typeof load>[0];
type ActionEvent = Parameters<typeof actions.default>[0];

function backend(cased: (id: string) => string) {
	const snapshotId = cased(SNAPSHOT);
	GET.mockImplementation((path) => {
		const data =
			path === '/v1/budget/snapshots'
				? [{ id: snapshotId, currency: 'USD' }]
				: path === '/v1/budget/items'
					? stored.map((item, i) => ({ ...item, id: cased(ITEMS[i]), snapshotId, pillar: 'fun' }))
					: { snapshotId, revision: 4 };
		return Promise.resolve({ response: { ok: true }, data });
	});
}

async function save(form: [string, string][]) {
	const body = new FormData();
	for (const [name, value] of form) body.append(name, value);
	const url = new URL('http://x/expenses/bulk');
	const request = new Request(url, { method: 'POST', body });
	return actions.default({ url, request } as unknown as ActionEvent);
}

/** The body of the one PATCH, as it goes over the wire. */
async function patched(form: [string, string][]) {
	await expect(save(form)).rejects.toSatisfy(isRedirect);
	expect(PATCH).toHaveBeenCalledOnce();
	return JSON.parse(JSON.stringify(PATCH.mock.calls[0][1].body)) as unknown;
}

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const has = (tag: string, name: string) => new RegExp(`\\s${name}(=""|[\\s/>])`).test(tag);

/** What a browser posts for the rendered form when nothing is touched. */
function submitted(html: string): [string, string][] {
	const fields: [string, string][] = [];
	for (const [tag] of html.matchAll(/<input\b[^>]*>|<select\b[^>]*>[\s\S]*?<\/select>/g)) {
		const name = attr(tag, 'name');
		if (!name) continue;
		if (tag.startsWith('<select')) {
			const options = [...tag.matchAll(/<option\b[^>]*>/g)].map(([option]) => option);
			const chosen = options.find((option) => has(option, 'selected')) ?? options[0];
			fields.push([name, attr(chosen, 'value') ?? '']);
		} else if (attr(tag, 'type') !== 'checkbox' || has(tag, 'checked')) {
			fields.push([name, attr(tag, 'value') ?? '']);
		}
	}
	return fields;
}

/** The form the page renders from what load returns. */
async function renderedForm() {
	const url = new URL('http://x/expenses/bulk?month=2026-12');
	const data = await load({ url } as unknown as LoadEvent);
	return submitted(render(Page, { props: { data } as never }).body);
}

beforeEach(() => {
	GET.mockReset();
	PATCH.mockReset();
	PATCH.mockResolvedValue({ response: { ok: true }, data: {} });
});

describe.each([
	['capitals', (id: string) => id.toUpperCase()],
	['small letters', (id: string) => id]
])('bulk edit, ids in %s', (_ids, cased) => {
	const [first, second] = ITEMS.map(cased);
	const head: [string, string][] = [
		['snapshot_id', cased(SNAPSHOT)],
		['revision', '4'],
		['month', '2026-12']
	];

	test('sends the four settings of each item', async () => {
		const body = await patched([
			...head,
			[`amount_${first}`, '100'],
			[`type_${first}`, 'percentageIncome'],
			[`percentage_${first}`, '25'],
			[`threshold_${first}`, '5'],
			[`eligible_${first}`, 'true'],
			[`amount_${second}`, '200'],
			[`type_${second}`, 'percentageIncome'],
			[`percentage_${second}`, '40.5'],
			[`threshold_${second}`, '15'],
			[`eligible_${second}`, 'true']
		]);
		expect(body).toEqual({
			expectedRevision: 4,
			items: [
				{
					id: ITEMS[0],
					plannedAmount: 100,
					targetType: 'percentageIncome',
					incomePercentage: 25,
					thresholdOverride: 5,
					reallocationEligible: true
				},
				{
					id: ITEMS[1],
					plannedAmount: 200,
					targetType: 'percentageIncome',
					incomePercentage: 40.5,
					thresholdOverride: 15,
					reallocationEligible: true
				}
			]
		});
	});

	test('an unchanged save sends back what was loaded', async () => {
		backend(cased);
		const form = await renderedForm();
		// Three hidden fields, five per item, less the two unticked boxes and nothing else.
		expect(form.map(([name]) => name)).toEqual([
			'snapshot_id',
			'revision',
			'month',
			...ITEMS.map(cased).flatMap((id, i) =>
				['amount', 'type', 'percentage', 'threshold', 'eligible']
					.filter((field) => field !== 'eligible' || stored[i].reallocationEligible)
					.map((field) => `${field}_${id}`)
			)
		]);
		expect(await patched(form)).toEqual({ expectedRevision: 4, items: unchanged });
	});

	test('a box that is switched off arrives as false', async () => {
		backend(cased);
		const form = (await renderedForm()).filter(([name]) => name !== `eligible_${first}`);
		expect(await patched(form)).toEqual({
			expectedRevision: 4,
			items: [{ ...unchanged[0], reallocationEligible: false }, unchanged[1], unchanged[2]]
		});
	});

	test('an income share with an unchanged amount keeps its percentage', async () => {
		backend(cased);
		expect(await patched(await renderedForm())).toMatchObject({
			items: [
				{ plannedAmount: 1234.56, targetType: 'percentageIncome', incomePercentage: 12.5 },
				{},
				{}
			]
		});
	});

	test.each([
		['a bad amount', { amount: 'ten' }, 'Invalid target amount'],
		['a negative amount', { amount: '-1' }, 'Invalid target amount'],
		['a percentage above 1000', { percentage: '1001' }, 'Enter a valid income percentage'],
		['a missing percentage', { percentage: '' }, 'Enter a valid income percentage'],
		['a bad threshold', { threshold: 'high' }, 'Enter a valid drift threshold']
	])('refuses %s', async (_, change, message) => {
		const fields = { amount: '10', type: 'percentageIncome', percentage: '5', threshold: '' };
		const form = Object.entries({ ...fields, ...change }).map(
			([field, value]): [string, string] => [`${field}_${first}`, value]
		);
		await expect(save([...head, ...form])).rejects.toMatchObject({
			status: 400,
			body: { message }
		});
		expect(PATCH).not.toHaveBeenCalled();
	});

	test('refuses an id of another shape', async () => {
		await expect(save([...head, [`amount_${cased('abc')}`, '10']])).rejects.toMatchObject({
			status: 400,
			body: { message: 'Invalid target amount' }
		});
		expect(PATCH).not.toHaveBeenCalled();
	});
});
