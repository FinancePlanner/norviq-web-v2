import { beforeEach, describe, expect, it, vi } from 'vitest';
import { translateLabel } from '#lib/i18n/index.js';

const apiJSON =
	vi.fn<
		(
			event: unknown,
			method: string,
			path: string,
			body?: unknown,
			opts?: { query?: unknown }
		) => unknown
	>();
vi.mock('#lib/server/api.js', () => ({
	apiJSON: (...args: Parameters<typeof apiJSON>) => apiJSON(...args)
}));

const {
	loadRecordExpenseFormVM,
	loadSalaryFormVM,
	receiptMetadataFromForm,
	submitRecordExpense,
	submitSalary
} = await import('./forms.server.js');

const form = (fields: Record<string, string>) => {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) fd.set(k, v);
	return fd;
};
const submit = (fields: Record<string, string>) =>
	submitRecordExpense({
		request: new Request('http://x/expenses/record', { method: 'POST', body: form(fields) })
	} as Parameters<typeof submitRecordExpense>[0]);
const spend = {
	title: 'Groceries',
	amount: '12.30',
	pillar: 'fundamentals',
	occurred_on: '2026-12-20'
};
const posted = () => apiJSON.mock.calls.find(([, method]) => method === 'POST')?.[3];

let save: () => Promise<unknown>;
let budgets: () => Promise<unknown>;
beforeEach(() => {
	save = () => Promise.resolve({});
	apiJSON.mockReset();
	budgets = () => Promise.resolve([]);
	apiJSON.mockImplementation((_, method, path) => {
		if (path === '/v1/budget/snapshots') return budgets();
		return method === 'POST' ? save() : Promise.resolve([]);
	});
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('receiptMetadataFromForm', () => {
	it('keeps the VAT total', () => {
		expect(
			receiptMetadataFromForm(
				form({
					receipt_source: 'qr',
					receipt_merchant: 'Example Market',
					receipt_tax_id: '123456789',
					receipt_currency: 'EUR',
					receipt_total: '12.3',
					receipt_vat_total: '2.3',
					receipt_issued_on: '2026-12-20'
				})
			)
		).toEqual({
			source: 'qr',
			merchant: 'Example Market',
			taxIdentifier: '123456789',
			currency: 'EUR',
			total: 12.3,
			vatTotal: 2.3,
			issuedOn: '2026-12-20'
		});
	});

	it('leaves out totals the receipt did not have', () => {
		expect(
			receiptMetadataFromForm(
				form({ receipt_source: 'ocr', receipt_total: '', receipt_vat_total: '' })
			)
		).toEqual({ source: 'ocr' });
		expect(receiptMetadataFromForm(form({}))).toBeUndefined();
	});
});

describe('submitRecordExpense', () => {
	it('sends notes only when there are some', async () => {
		await expect(submit({ ...spend, notes: ' Milk 1.98\r\nBread 1.20 ' })).rejects.toMatchObject({
			status: 303
		});
		expect(posted()).toMatchObject({ notes: 'Milk 1.98\nBread 1.20' });

		apiJSON.mockClear();
		await expect(submit({ ...spend, notes: ' ' })).rejects.toMatchObject({ status: 303 });
		expect(posted()).not.toHaveProperty('notes');
	});

	it('hands the notes back after a failed save', async () => {
		save = () => Promise.reject(new Error('backend down'));
		const result = await submit({ ...spend, notes: 'Milk 1.98' });
		expect(result).toMatchObject({
			status: 400,
			data: { vm: { notes: 'Milk 1.98', error: 'Could not save expense. Try again.' } }
		});
	});
});

describe('loadRecordExpenseFormVM', () => {
	const load = () =>
		loadRecordExpenseFormVM({} as Parameters<typeof loadRecordExpenseFormVM>[0], '2026-12', '');

	it('carries the month’s budget currency, null when the lookup failed', async () => {
		budgets = () => Promise.resolve([{ monthStart: '2026-12-01', currencyCode: 'eur' }]);
		expect((await load()).budget).toEqual({ month: '2026-12', currency: 'EUR' });
		expect(
			apiJSON.mock.calls
				.filter(([, , path]) => path === '/v1/budget/snapshots')
				.map(([, , path, , opts]) => [path, opts?.query])
		).toEqual([['/v1/budget/snapshots', { year: 2026, month: 12 }]]);
		budgets = () => Promise.resolve([]);
		expect((await load()).budget).toEqual({ month: '2026-12', currency: null });
		budgets = () => Promise.reject(new Error('down'));
		expect((await load()).budget).toBeNull();
	});
});

describe('the currency of a month’s budget', () => {
	const CHANGED = 'This month’s budget was changed elsewhere. Check the currency and save again.';
	const ID = '3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
	const budget = (monthStart: string, currencyCode: string) => ({
		id: ID,
		monthStart,
		netSalary: 2000,
		targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 },
		currencyCode
	});
	const all = [budget('2026-10-01', 'GBP'), budget('2026-11-01', 'BRL')];
	const event = (locale = 'en', request?: Request) =>
		({
			request,
			locals: { locale, session: { get: () => undefined } }
		}) as unknown as Parameters<typeof submitSalary>[0];
	/** `own` is the shown month's budget; `every` the list asked for when it has none. */
	const stored = (own: unknown, every: unknown[] = []) =>
		apiJSON.mockImplementation((_, method, path, __, opts) => {
			if (method !== 'GET') return save();
			if (path !== '/v1/budget/snapshots') return Promise.resolve([]);
			return Promise.resolve(opts?.query ? (own ? [own] : []) : every);
		});
	const load = (locale?: string) => loadSalaryFormVM(event(locale), '2026-12');
	const codes = (vm: Awaited<ReturnType<typeof load>>) => vm.currencies.map((o) => o.value);

	describe('the form', () => {
		it('preselects the month’s own currency and lists it first', async () => {
			stored(budget('2026-12-01', ' chf '));
			const vm = await load();
			expect([vm.snapshotID, vm.salary, vm.currency, vm.storedCurrency]).toEqual([
				ID,
				'2000.00',
				'CHF',
				'CHF'
			]);
			expect(codes(vm).slice(0, 5)).toEqual(['CHF', 'EUR', 'USD', 'GBP', 'BRL']);
			expect(new Set(codes(vm)).size).toBe(vm.currencies.length);
			expect(vm.currencies[0].label).toBe('Swiss Franc (CHF)');
		});

		it('names the currencies in the reader’s language, in the order of the names', async () => {
			stored(budget('2026-12-01', 'EUR'));
			const vm = await load('pt-PT');
			expect(vm.currencies[0]).toEqual({ value: 'EUR', label: 'euro (EUR)' });
			const names = vm.currencies.slice(4).map((o) => o.label);
			expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'pt-PT')));
			expect(names.length).toBeGreaterThan(100);
		});

		it('takes the latest budget’s currency for a month without one, and no other field', async () => {
			stored(null, all);
			const vm = await load();
			expect([vm.snapshotID, vm.salary, vm.currency, vm.storedCurrency]).toEqual([
				'',
				'',
				'BRL',
				'BRL'
			]);
		});

		it('takes USD when there is no budget at all', async () => {
			stored(null);
			expect((await load()).currency).toBe('USD');
		});

		it.each(['XTS', 'ZZZ', 'EURO'])('keeps a currency it does not know: %s', async (code) => {
			stored(budget('2026-12-01', code));
			const vm = await load();
			expect(vm.currency).toBe(code);
			expect(vm.currencies[0].value).toBe(code);
		});

		it('offers no currency when it cannot tell which one is stored', async () => {
			apiJSON.mockRejectedValue(new Error('down'));
			const vm = await load();
			expect([vm.currency, vm.storedCurrency]).toEqual(['', '']);
		});

		it('still offers a short list where Intl cannot list currencies', async () => {
			stored(null);
			vi.stubGlobal(
				'Intl',
				Object.create(Intl, { supportedValuesOf: { value: undefined } }) as typeof Intl
			);
			const vm = await load();
			vi.unstubAllGlobals();
			expect(codes(vm).slice(0, 4)).toEqual(['USD', 'EUR', 'GBP', 'BRL']);
			expect(codes(vm)).toContain('CHF');
			expect(vm.currencies.length).toBeLessThan(50);
		});
	});

	describe('saving', () => {
		const fields = {
			month: '2026-12',
			snapshot_id: ID,
			net_salary: '2500',
			share_fundamentals: '50',
			share_futureYou: '30',
			share_fun: '20',
			currency_stored: 'USD',
			currency: 'USD'
		};
		const sent = {
			monthStart: '2026-12-01',
			netSalary: 2500,
			targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 }
		};
		const post = (values: Record<string, string>) =>
			submitSalary(event('en', new Request('http://x', { method: 'POST', body: form(values) })));
		const writes = () =>
			apiJSON.mock.calls.filter(([, method]) => method !== 'GET').map((c) => [c[1], c[3]]);
		const failed = async (values: Record<string, string>) =>
			((await post(values)) as { status: number; data: { vm: Awaited<ReturnType<typeof load>> } })
				.data.vm;

		it('leaves the currency out of a PATCH when it was not changed', async () => {
			stored(budget('2026-12-01', 'USD'));
			await expect(post(fields)).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual([['PATCH', sent]]);
		});

		it('sends a changed currency', async () => {
			stored(budget('2026-12-01', 'USD'));
			await expect(post({ ...fields, currency: 'EUR' })).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual([['PATCH', { ...sent, currencyCode: 'EUR' }]]);
		});

		it.each(['USD', 'EUR'])('creates a month’s budget in the chosen %s', async (currency) => {
			stored(null);
			await expect(post({ ...fields, snapshot_id: '', currency })).rejects.toMatchObject({
				status: 303
			});
			expect(writes()).toStrictEqual([['POST', { ...sent, currencyCode: currency }]]);
		});

		it('never saves into a currency the form did not show', async () => {
			stored(null, all);
			const { currency: _, currency_stored: __, ...without } = fields;
			const vm = await failed({ ...without, snapshot_id: '' });
			expect(writes()).toEqual([]);
			expect([vm.error, vm.currency, vm.storedCurrency]).toEqual([CHANGED, 'BRL', 'BRL']);
		});

		it.each(['eur', 'EURO', '', 'E1R'])(
			'writes nothing for the code "%s" and keeps what was typed',
			async (currency) => {
				stored(budget('2026-12-01', 'USD'));
				const vm = await failed({ ...fields, currency });
				expect(writes()).toEqual([]);
				expect([vm.error, vm.salary, vm.currency]).toEqual([
					'Choose a valid currency.',
					'2500',
					'USD'
				]);
			}
		);

		it('keeps the salary and the chosen currency after another error', async () => {
			// Another device has changed the currency meanwhile.
			stored(budget('2026-12-01', 'GBP'));
			const vm = await failed({ ...fields, currency: 'EUR', share_fun: '10' });
			expect(vm.error).toBe('Pillar splits should add up to 100%.');
			expect([vm.salary, vm.currency, vm.storedCurrency]).toEqual(['2500', 'EUR', 'USD']);
		});

		it.each([
			['the splits do not add up', { share_fun: '10' }],
			['the salary is not a number', { net_salary: 'abc' }]
		])('keeps the typed pillar shares when %s', async (_, wrong) => {
			stored(budget('2026-12-01', 'USD'));
			const typed: Record<string, string> = {
				share_fundamentals: '70',
				share_futureYou: '',
				share_fun: '30',
				...wrong
			};
			const vm = await failed({ ...fields, ...typed });
			expect(Object.fromEntries(vm.shares.map((s) => ['share_' + s.key, s.value]))).toEqual({
				share_fundamentals: '70',
				share_futureYou: '',
				share_fun: typed.share_fun
			});
			expect(vm.salary).toBe(typed.net_salary ?? fields.net_salary);
		});

		it('does not turn an untouched currency into a change after an error', async () => {
			stored(budget('2026-12-01', 'GBP'));
			const vm = await failed({ ...fields, share_fun: '10' });
			expect([vm.currency, vm.storedCurrency]).toEqual(['USD', 'USD']);
		});

		/** What the form shown in `vm` would post. */
		const resubmit = (vm: Awaited<ReturnType<typeof load>>) => ({
			month: vm.monthQuery,
			snapshot_id: vm.snapshotID,
			net_salary: vm.salary,
			...Object.fromEntries(vm.shares.map((s) => ['share_' + s.key, s.value])),
			currency_stored: vm.storedCurrency,
			currency: vm.currency
		});
		const kept = (vm: Awaited<ReturnType<typeof load>>) => [
			vm.snapshotID,
			vm.salary,
			vm.shares.map((s) => s.value),
			vm.currency,
			vm.storedCurrency,
			vm.currencies.slice(0, 1).map((o) => o.value)
		];
		const typedShares = ['50', '30', '20'];

		it('does not overwrite a budget made while the form was open', async () => {
			stored(null);
			const open = await load();
			expect([open.snapshotID, open.currency]).toEqual(['', 'USD']);
			// The phone makes the month's budget.
			stored(budget('2026-12-01', 'EUR'));
			const typed = { ...resubmit(open), ...fields, snapshot_id: '' };
			const vm = await failed(typed);
			expect(writes()).toEqual([]);
			expect(vm.error).toBe(CHANGED);
			expect(kept(vm)).toEqual([ID, '2500', typedShares, 'EUR', 'EUR', ['EUR']]);

			await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual([['PATCH', sent]]);
		});

		it.each([
			['a budget appeared', budget('2026-12-01', 'EUR'), [], '', ID, 'EUR'],
			['the budget is gone', null, all, ID, '', 'BRL'],
			['its currency changed', budget('2026-12-01', 'GBP'), [], ID, ID, 'GBP']
		])('writes nothing when %s', async (_, own, every, shownID, freshID, fresh) => {
			stored(own, every);
			// Untouched: the fresh currency is selected.
			let vm = await failed({ ...fields, snapshot_id: shownID });
			expect(vm.error).toBe(CHANGED);
			expect(kept(vm)).toEqual([freshID, '2500', typedShares, fresh, fresh, [fresh]]);
			// Chosen by the user: kept.
			vm = await failed({ ...fields, snapshot_id: shownID, currency: 'CHF' });
			expect([vm.snapshotID, vm.currency, vm.storedCurrency]).toEqual([freshID, 'CHF', fresh]);
			expect(writes()).toEqual([]);
		});

		it('sends a currency kept from before the budget changed elsewhere', async () => {
			stored(budget('2026-12-01', 'GBP'));
			const vm = await failed({ ...fields, currency: 'CHF' });
			await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual([['PATCH', { ...sent, currencyCode: 'CHF' }]]);
		});

		const down = () =>
			apiJSON.mockImplementation((_, method) =>
				method === 'GET' ? Promise.reject(new Error('down')) : save()
			);

		it.each([
			['update', ID],
			['save', '']
		])('writes nothing when it cannot look the budget up before %s', async (verb, id) => {
			down();
			const vm = await failed({ ...fields, snapshot_id: id, currency: 'EUR' });
			expect(writes()).toEqual([]);
			expect(vm.error).toBe(`Could not ${verb} salary and targets.`);
			expect(kept(vm)).toEqual([id, '2500', typedShares, 'EUR', 'USD', ['USD']]);
		});

		it('keeps what the form showed when a validation error cannot look anything up', async () => {
			// The retry must not POST over the budget the form was showing.
			down();
			const vm = await failed({ ...fields, share_fun: '10', share_travel: '5' });
			expect(vm.error).toBe('Pillar splits should add up to 100%.');
			expect(kept(vm)).toEqual([ID, '2500', ['50', '30', '10', '5'], 'USD', 'USD', ['USD']]);

			stored(budget('2026-12-01', 'USD'));
			await expect(post({ ...resubmit(vm), share_fun: '20' })).rejects.toMatchObject({
				status: 303
			});
			expect(writes()).toStrictEqual([['PATCH', sent]]);
		});

		it.each(['USD', 'EUR'])(
			'can be sent again after the write fails, with %s',
			async (currency) => {
				stored(budget('2026-12-01', 'USD'));
				save = () => Promise.reject(new Error('down'));
				const vm = await failed({ ...fields, currency });
				expect(vm.error).toBe('Could not update salary and targets.');
				expect(kept(vm)).toEqual([ID, '2500', typedShares, currency, 'USD', ['USD']]);

				save = () => Promise.resolve({});
				apiJSON.mockClear();
				await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
				expect(writes()).toStrictEqual([
					['PATCH', currency === 'USD' ? sent : { ...sent, currencyCode: currency }]
				]);
			}
		);

		it.each([
			CHANGED,
			'Could not save salary and targets.',
			'Could not update salary and targets.'
		])('has pt-PT for “%s”', (message) => {
			expect(translateLabel('pt-PT', message)).not.toBe(message);
		});
	});
});
