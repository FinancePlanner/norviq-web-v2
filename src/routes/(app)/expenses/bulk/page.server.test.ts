import { isRedirect } from '@sveltejs/kit';
import { render } from 'svelte/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
vi.mock('#lib/server/guards.js', () => ({ requireFeature: () => Promise.resolve() }));
const GET = vi.fn<(path: string) => Promise<unknown>>();
const PATCH = vi.fn<(path: string, opts: { body: unknown }) => Promise<unknown>>();
const apiJSON = vi.fn<(event: unknown, method: string, path: string) => Promise<unknown>>();
vi.mock('#lib/server/api.js', () => ({
	api: () => ({ GET, PATCH }),
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args)
}));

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

/** The salary that gives Rent its stored amount: 12.5% of it is 1234.56. */
const SALARY = 9876.48;

/** `changes` overrides stored settings, item by item. */
function backend(
	cased: (id: string) => string,
	{ changes = [] as Partial<(typeof stored)[number]>[], netSalary = SALARY } = {}
) {
	const snapshotId = cased(SNAPSHOT);
	const snapshots = [{ id: snapshotId, currency: 'USD', netSalary }];
	const items = stored.map((item, i) => ({
		...item,
		...changes[i],
		id: cased(ITEMS[i]),
		snapshotId,
		pillar: 'fun'
	}));
	const read = (path: string) =>
		path === '/v1/budget/snapshots'
			? snapshots
			: path === '/v1/budget/items'
				? items
				: { snapshotId, revision: 4 };
	GET.mockImplementation((path) => Promise.resolve({ response: { ok: true }, data: read(path) }));
	apiJSON.mockImplementation((_, __, path) => Promise.resolve(read(path)));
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

/** The rendered form with some of its fields typed over. */
async function formWith(typed: Record<string, string>) {
	const form = new Map(await renderedForm());
	for (const [name, value] of Object.entries(typed)) form.set(name, value);
	return [...form];
}

beforeEach(() => {
	GET.mockReset();
	apiJSON.mockReset();
	PATCH.mockReset();
	PATCH.mockResolvedValue({ response: { ok: true }, data: {} });
});

describe.each([
	['capitals', (id: string) => id.toUpperCase()],
	['small letters', (id: string) => id]
])('bulk edit, ids in %s', (_ids, cased) => {
	const [first, second] = ITEMS.map(cased);
	beforeEach(() => backend(cased));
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
		const form = (await renderedForm()).filter(([name]) => name !== `eligible_${first}`);
		expect(await patched(form)).toEqual({
			expectedRevision: 4,
			items: [{ ...unchanged[0], reallocationEligible: false }, unchanged[1], unchanged[2]]
		});
	});

	test('an income share with an unchanged amount keeps its percentage', async () => {
		expect(await patched(await renderedForm())).toMatchObject({
			items: [
				{ plannedAmount: 1234.56, targetType: 'percentageIncome', incomePercentage: 12.5 },
				{},
				{}
			]
		});
	});

	test('an amount typed over an income share makes it a fixed item', async () => {
		const body = await patched(await formWith({ [`amount_${first}`]: '1300' }));
		expect(body).toEqual({
			expectedRevision: 4,
			items: [
				{
					id: ITEMS[0],
					plannedAmount: 1300,
					targetType: 'fixed',
					thresholdOverride: 0,
					reallocationEligible: true
				},
				unchanged[1],
				unchanged[2]
			]
		});
		expect(apiJSON.mock.calls.filter(([, , path]) => path === '/v1/budget/items')).toHaveLength(1);
	});

	test('an amount that the share already gives keeps the income share', async () => {
		backend(cased, { netSalary: 10000 });
		expect(await patched(await formWith({ [`amount_${first}`]: '1250' }))).toMatchObject({
			items: [
				{ plannedAmount: 1250, targetType: 'percentageIncome', incomePercentage: 12.5 },
				{},
				{}
			]
		});
	});

	test('a percentage typed with the amount counts', async () => {
		const form = await formWith({ [`amount_${first}`]: '1300', [`percentage_${first}`]: '20' });
		expect(await patched(form)).toMatchObject({
			items: [{ plannedAmount: 1300, targetType: 'percentageIncome', incomePercentage: 20 }, {}, {}]
		});
	});

	test('a type switched to income share with an amount counts', async () => {
		const form = await formWith({
			[`amount_${second}`]: '90',
			[`type_${second}`]: 'percentageIncome',
			[`percentage_${second}`]: '10'
		});
		expect(await patched(form)).toMatchObject({
			items: [{}, { plannedAmount: 90, targetType: 'percentageIncome', incomePercentage: 10 }, {}]
		});
	});

	test('an income share switched to fixed is fixed', async () => {
		const form = await formWith({ [`type_${first}`]: 'fixed' });
		expect(await patched(form)).toMatchObject({
			items: [{ plannedAmount: 1234.56, targetType: 'fixed' }, {}, {}]
		});
	});

	test('an amount shown to the cent and left alone is sent as stored', async () => {
		// The salary no longer gives these amounts: nothing was typed, so the shares stay.
		backend(cased, {
			changes: [{ plannedAmount: 12.345 }, { plannedAmount: 12.345 }],
			netSalary: 5000
		});
		const form = await renderedForm();
		expect(new Map(form).get(`amount_${first}`)).toBe('12.35');
		expect(await patched(form)).toMatchObject({
			items: [
				{ plannedAmount: 12.345, targetType: 'percentageIncome', incomePercentage: 12.5 },
				{ plannedAmount: 12.345, targetType: 'fixed' },
				{ plannedAmount: 0, targetType: 'percentageIncome', incomePercentage: 0 }
			]
		});
	});

	test('of two income shares, only the changed one becomes fixed', async () => {
		const third = cased(ITEMS[2]);
		expect(await patched(await formWith({ [`amount_${third}`]: '50' }))).toEqual({
			expectedRevision: 4,
			items: [
				unchanged[0],
				unchanged[1],
				{
					id: ITEMS[2],
					plannedAmount: 50,
					targetType: 'fixed',
					thresholdOverride: 7.5,
					reallocationEligible: false
				}
			]
		});
	});

	test.each([
		['the items cannot be read', '/v1/budget/items', () => Promise.reject(new Error('down'))],
		['an item is no longer there', '/v1/budget/items', () => Promise.resolve([])],
		['the salary cannot be read', '/v1/budget/snapshots', () => Promise.reject(new Error('down'))]
	])('saves nothing when %s', async (_, broken, answer) => {
		const form = await formWith({ [`amount_${first}`]: '1300' });
		const read = apiJSON.getMockImplementation()!;
		apiJSON.mockImplementation((...args) => (args[2] === broken ? answer() : read(...args)));
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		await expect(save(form)).rejects.toMatchObject({
			status: 409,
			body: { message: 'Budget changed. Refresh and try again.' }
		});
		expect(PATCH).not.toHaveBeenCalled();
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
