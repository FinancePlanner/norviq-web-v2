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
	submitPlanItem,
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
	const CHANGED = 'This month’s budget was changed elsewhere. Check the values, then save again.';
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
			salary_stored: '2000.00',
			share_fundamentals: '50',
			share_futureYou: '30',
			share_fun: '20',
			stored_share_fundamentals: '50',
			stored_share_futureYou: '30',
			stored_share_fun: '20',
			currency_stored: 'USD',
			currency: 'USD'
		};
		const sent = {
			monthStart: '2026-12-01',
			netSalary: 2500,
			targetShares: { fundamentals: 0.5, futureYou: 0.3, fun: 0.2 }
		};
		const noBudget = {
			...fields,
			snapshot_id: '',
			salary_stored: '',
			stored_share_fundamentals: '',
			stored_share_futureYou: '',
			stored_share_fun: ''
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
			await expect(post({ ...noBudget, currency })).rejects.toMatchObject({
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
			salary_stored: vm.storedSalary ?? '',
			...Object.fromEntries(vm.shares.map((s) => ['share_' + s.key, s.value])),
			...Object.fromEntries(
				vm.shares.filter((s) => s.stored !== null).map((s) => ['stored_share_' + s.key, s.stored!])
			),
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
			const typed = { ...resubmit(open), ...noBudget };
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
			const shown = shownID ? fields : noBudget;
			let vm = await failed(shown);
			expect(vm.error).toBe(CHANGED);
			// A budget that is gone has no shares, and none was touched.
			const shares = own ? typedShares : ['', '', ''];
			expect(kept(vm)).toEqual([freshID, '2500', shares, fresh, fresh, [fresh]]);
			// Chosen by the user: kept.
			vm = await failed({ ...shown, currency: 'CHF' });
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
			await expect(
				post({ ...resubmit(vm), share_fun: '20', share_travel: '' })
			).rejects.toMatchObject({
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

		/** The month's budget as another device left it. */
		const now = (netSalary: number, currencyCode = 'USD', more: object = {}) =>
			stored({ ...budget('2026-12-01', currencyCode), netSalary, ...more });
		const patched = (netSalary: number) => [['PATCH', { ...sent, netSalary }]];

		it('fills the form with the salary it will compare', async () => {
			now(3000);
			const vm = await load();
			expect([vm.salary, vm.storedSalary]).toEqual(['3000.00', '3000.00']);
		});

		it.each([
			['the salary and the currency', 'EUR'],
			['only the salary', 'USD']
		])('does not put an untouched salary back after %s changed elsewhere', async (_, code) => {
			now(1800, code);
			const vm = await failed({ ...fields, net_salary: '3000', salary_stored: '3000.00' });
			expect(writes()).toEqual([]);
			expect([vm.error, vm.salary, vm.storedSalary, vm.currency]).toEqual([
				CHANGED,
				'1800.00',
				'1800.00',
				code
			]);
			await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual(patched(1800));
		});

		it('keeps a typed salary when the salary changed elsewhere', async () => {
			now(1800);
			const vm = await failed(fields);
			expect(writes()).toEqual([]);
			expect([vm.error, vm.salary, vm.storedSalary]).toEqual([CHANGED, '2500', '1800.00']);
			await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual(patched(2500));
		});

		it.each(['2000', '2000.00', '2000,00'])(
			'takes %s for the untouched 2000.00',
			async (net_salary) => {
				now(1800);
				expect((await failed({ ...fields, net_salary })).salary).toBe('1800.00');
			}
		);

		it('compares what the form can show of a salary with more decimals', async () => {
			now(2000.004);
			await expect(post(fields)).rejects.toMatchObject({ status: 303 });
		});

		it('keeps a typed salary when a budget appears', async () => {
			now(1800);
			const vm = await failed(noBudget);
			expect([vm.salary, vm.storedSalary, vm.snapshotID]).toEqual(['2500', '1800.00', ID]);
			await expect(post(resubmit(vm))).rejects.toMatchObject({ status: 303 });
			expect(writes()).toStrictEqual(patched(2500));
		});

		it.each([
			['empties an untouched salary', '2000', ''],
			['keeps a typed salary', '2500', '2500']
		])('%s when the budget is gone', async (_, net_salary, salary) => {
			// What it counted in is gone too: the currency now is the latest budget's.
			stored(null, all);
			const vm = await failed({ ...fields, net_salary });
			expect([vm.error, vm.salary, vm.storedSalary, vm.currency]).toEqual([
				CHANGED,
				salary,
				'',
				'BRL'
			]);
			expect(writes()).toEqual([]);
		});

		it('keeps the salary shown before for an error of another kind', async () => {
			now(1800);
			const vm = await failed({ ...fields, share_fun: '10' });
			expect([vm.salary, vm.storedSalary]).toEqual(['2500', '2000.00']);
		});

		describe('a form from before the deploy, which does not say what salary it showed', () => {
			const old = preShares({ ...fields });
			delete old.salary_stored;
			/** What that page posts after `vm`: it renders no field for the salary shown. */
			const again = (vm: Awaited<ReturnType<typeof load>>) => {
				const shown = preShares(resubmit(vm));
				delete shown.salary_stored;
				return shown;
			};

			it('is answered once, then saves', async () => {
				now(1800);
				const vm = await failed(old);
				expect(writes()).toEqual([]);
				expect([vm.error, vm.salary, vm.storedSalary]).toEqual([CHANGED, '1800.00', '1800.00']);
				await expect(post(again(vm))).rejects.toMatchObject({ status: 303 });
				expect(writes()).toStrictEqual(patched(1800));
			});

			it('saves an amount typed after that answer, also after a validation error', async () => {
				now(2000);
				let vm = await failed(old);
				vm = await failed({ ...again(vm), net_salary: '2700', share_fun: '10' });
				await expect(post({ ...again(vm), share_fun: '20' })).rejects.toMatchObject({
					status: 303
				});
				expect(writes()).toStrictEqual(patched(2700));
			});
		});

		it('counts a save whose answer was lost as saved', async () => {
			now(2500, 'EUR');
			await expect(post({ ...fields, currency: 'EUR' })).rejects.toMatchObject({ status: 303 });
			expect(writes()).toEqual([]);
		});

		it.each([
			['other shares', { fundamentals: 0.6, futureYou: 0.2, fun: 0.2 }],
			['one more share', { fundamentals: 0.5, futureYou: 0.3, fun: 0.2, travel: 0.1 }]
		])('does not count it as saved when the server has %s', async (_, targetShares) => {
			now(2500, 'USD', { targetShares });
			expect((await failed(fields)).error).toBe(CHANGED);
			expect(writes()).toEqual([]);
		});

		it('does not count it as saved when only the currency differs', async () => {
			now(2500, 'EUR');
			expect((await failed(fields)).error).toBe(CHANGED);
			expect(writes()).toEqual([]);
		});

		/** What a page from before the stored shares posts. */
		const preShares = (values: Record<string, string>): Record<string, string> =>
			Object.fromEntries(Object.entries(values).filter(([k]) => !k.startsWith('stored_share_')));

		describe('pillar shares', () => {
			const has = (targetShares: Record<string, number>) => now(2000, 'USD', { targetShares });
			const thirds = { fundamentals: 0.333, futureYou: 0.333, fun: 0.334 };
			const travel = { fundamentals: 0.5, futureYou: 0.25, fun: 0.15, Side_trips: 0.1 };
			const rows = (vm: Awaited<ReturnType<typeof load>>) => vm.shares.map((s) => [s.key, s.value]);
			const sentShares = () => writes().map(([, body]) => (body as typeof sent).targetShares);
			/** The form as loaded, with the salary typed anew and some shares changed. */
			const open = async (typed: Record<string, string> = {}) => ({
				...resubmit(await load()),
				net_salary: '2500',
				...typed
			});
			const saves = (values: Record<string, string>) =>
				expect(post(values)).rejects.toMatchObject({ status: 303 });

			it('shows every pillar of the server, under its key and with its decimals', async () => {
				has({ fundamentals: 0.333, futureYou: 0.2, fun: 1 / 3, Side_trips: 0.1337 });
				const vm = await load();
				expect(rows(vm)).toEqual([
					['fundamentals', '33.3'],
					['futureYou', '20'],
					['fun', '33.3333333333'],
					['Side_trips', '13.37']
				]);
				expect(vm.shares.map((s) => s.stored)).toEqual(vm.shares.map((s) => s.value));
			});

			it('keeps the server’s spelling of a built-in pillar', async () => {
				has({ Fundamentals: 0.5, future_you: 0.3, fun: 0.2 });
				const filled = await open();
				expect(rows(await load())).toEqual([
					['Fundamentals', '50'],
					['future_you', '30'],
					['fun', '20']
				]);
				await saves(filled);
				expect(sentShares()).toStrictEqual([{ Fundamentals: 0.5, future_you: 0.3, fun: 0.2 }]);
			});

			it.each([
				['a custom pillar', travel],
				['decimals', thirds],
				['thirds', { fundamentals: 1 / 3, futureYou: 1 / 3, fun: 1 / 3 }],
				['a share of zero', { fundamentals: 0.7, futureYou: 0.3, fun: 0 }]
			])('sends the server’s exact values for an untouched form with %s', async (_, shares) => {
				has(shares);
				await saves(await open());
				expect(sentShares()).toStrictEqual([shares]);
			});

			it('sends a typed share as typed, a custom one too', async () => {
				has(travel);
				await saves(await open({ share_fun: '12,5', share_Side_trips: '12.5' }));
				expect(sentShares()).toStrictEqual([
					{ fundamentals: 0.5, futureYou: 0.25, fun: 0.125, Side_trips: 0.125 }
				]);
			});

			it('counts a custom share in the 100%', async () => {
				has(travel);
				// The built-in shares alone make 100: only the custom one is over.
				const vm = await failed(await open({ share_fundamentals: '60' }));
				expect(vm.error).toBe('Pillar splits should add up to 100%.');
				expect(writes()).toEqual([]);
			});

			it.each(['fun', 'Side_trips'])('leaves %s out when its field is emptied', async (key) => {
				has({ fundamentals: 0.6, futureYou: 0.4, [key]: 0.1 });
				await saves(await open({ ['share_' + key]: '', share_futureYou: '40' }));
				expect(sentShares()).toStrictEqual([{ fundamentals: 0.6, futureYou: 0.4 }]);
			});

			it('takes all of the server’s shares when none was touched', async () => {
				has(travel);
				const filled = await open();
				has({ ...thirds, Pets: 0 });
				const vm = await failed(filled);
				expect(writes()).toEqual([]);
				expect(vm.error).toBe(CHANGED);
				expect(rows(vm)).toEqual([
					['fundamentals', '33.3'],
					['futureYou', '33.3'],
					['fun', '33.4'],
					['Pets', '0']
				]);
				await saves(resubmit(vm));
				expect(sentShares()).toStrictEqual([{ ...thirds, Pets: 0 }]);
			});

			it('keeps all of the user’s shares when one was touched, and adds a new pillar', async () => {
				has(travel);
				const filled = await open({ share_fun: '14', share_fundamentals: '51' });
				has({ fundamentals: 0.4, futureYou: 0.4, fun: 0.15, Side_trips: 0.05, Pets: 0.1 });
				const vm = await failed(filled);
				expect(writes()).toEqual([]);
				expect(rows(vm)).toEqual([
					['fundamentals', '51'],
					['futureYou', '25'],
					['fun', '14'],
					['Pets', '10'],
					['Side_trips', '10']
				]);
				expect(vm.shares.map((s) => s.stored)).toEqual(['40', '40', '15', '10', '5']);
				await saves({ ...resubmit(vm), share_fundamentals: '41' });
				expect(sentShares()).toStrictEqual([
					{ fundamentals: 0.41, futureYou: 0.25, fun: 0.14, Pets: 0.1, Side_trips: 0.1 }
				]);
			});

			it('gives an untouched empty built-in the share it has on the server now', async () => {
				has({ fundamentals: 0.6, futureYou: 0.4 });
				const filled = await open({ share_fundamentals: '55', share_futureYou: '45' });
				has({ fundamentals: 0.6, futureYou: 0.3, fun: 0.1 });
				expect(rows(await failed(filled))).toEqual([
					['fundamentals', '55'],
					['futureYou', '45'],
					['fun', '10']
				]);
			});

			it('drops a pillar removed elsewhere when no share was touched', async () => {
				has(travel);
				const filled = await open();
				has(thirds);
				expect(rows(await failed(filled)).map(([k]) => k)).toEqual([
					'fundamentals',
					'futureYou',
					'fun'
				]);
			});

			it('does not compare shares for a page that posts none, and saves its custom one', async () => {
				has(travel);
				const filled = preShares(await open());
				has({ ...travel, fun: 0.05, fundamentals: 0.6 });
				await saves(filled);
				expect(sentShares()).toStrictEqual([travel]);
			});

			it('keeps that page’s shares in an answer, and adds a new pillar', async () => {
				has(travel);
				const filled = preShares(await open());
				now(1800, 'USD', { targetShares: { ...travel, fun: 0.05, Pets: 0.1 } });
				const vm = await failed({ ...filled, net_salary: '2000' });
				expect(rows(vm)).toEqual([
					['fundamentals', '50'],
					['futureYou', '25'],
					['fun', '15'],
					['Pets', '10'],
					['Side_trips', '10']
				]);
			});

			it('tells that page once about a pillar it did not show, then saves', async () => {
				has(travel);
				const filled = preShares(await open());
				has({ ...travel, Pets: 0 });
				const vm = await failed(filled);
				expect(writes()).toEqual([]);
				expect(vm.error).toBe(CHANGED);
				expect(rows(vm)).toContainEqual(['Pets', '0']);
				await saves(preShares(resubmit(vm)));
				expect(sentShares()).toStrictEqual([{ ...travel, Pets: 0 }]);
			});

			it.each(['0', '0,0', '0.00'])('saves a typed %s as a share of zero', async (zero) => {
				has(travel);
				await saves(await open({ share_fun: zero, share_fundamentals: '65' }));
				expect(sentShares()).toStrictEqual([
					{ fundamentals: 0.65, futureYou: 0.25, fun: 0, Side_trips: 0.1 }
				]);
			});

			it.each(['-5', 'abc', '0x10', 'Infinity'])('refuses %s as a share', async (wrong) => {
				has(travel);
				const vm = await failed(await open({ share_fun: wrong }));
				expect(vm.error).toBe('Enter valid percentage splits for each pillar.');
			});

			it('reads a key posted twice only once', async () => {
				has(travel);
				const fd = form(await open({ share_fundamentals: '32.5', share_fun: '' }));
				fd.append('share_fundamentals', '32.5');
				await submitSalary(event('en', new Request('http://x', { method: 'POST', body: fd })));
				expect(writes()).toEqual([]);
			});

			it('leaves a blank key out, of the sum too', async () => {
				has(travel);
				const vm = await failed(await open({ share_fun: '', 'share_ ': '15' }));
				expect(vm.error).toBe('Pillar splits should add up to 100%.');
				expect(rows(vm).map(([k]) => k)).not.toContain(' ');
			});

			it('sends every share it counted, also one named __proto__', async () => {
				has(travel);
				await saves(await open({ share_fun: '', share___proto__: '15' }));
				const [shares] = sentShares();
				expect(Object.entries(shares).reduce((sum, [, v]) => sum + v, 0)).toBeCloseTo(1);
			});

			it.each([
				['a form', (values: Record<string, string>) => values],
				['a page that posts no stored shares', preShares]
			])('neither shows nor saves a blank-named share, for %s', async (_, as) => {
				has({ ...travel, ' ': 0.2 });
				const vm = await load();
				expect(vm.shares.map((s) => s.key)).toEqual([
					'fundamentals',
					'futureYou',
					'fun',
					'Side_trips'
				]);
				await saves(as(await open()));
				expect(sentShares()).toStrictEqual([travel]);
			});

			it('counts a lost answer with a custom pillar as saved', async () => {
				has(travel);
				const filled = await open();
				now(2500, 'USD', { targetShares: travel });
				await saves(filled);
				expect(writes()).toEqual([]);
			});

			it.each([
				['another custom share', { ...travel, Side_trips: 0.2 }],
				['a share of zero that is not sent', { ...travel, Pets: 0 }]
			])('does not count %s as saved', async (_, targetShares) => {
				has(travel);
				const filled = await open();
				now(2500, 'USD', { targetShares });
				expect((await failed(filled)).error).toBe(CHANGED);
			});

			it('keeps what the form showed through an error of another kind', async () => {
				has(travel);
				const vm = await failed(await open({ share_Side_trips: '20' }));
				expect(vm.shares.map((s) => [s.key, s.value, s.stored])).toEqual([
					['fundamentals', '50', '50'],
					['futureYou', '25', '25'],
					['fun', '15', '15'],
					['Side_trips', '20', '10']
				]);
			});
		});

		it.each([
			CHANGED,
			'Could not save salary and targets.',
			'Could not update salary and targets.'
		])('has pt-PT for “%s”', (message) => {
			expect(translateLabel('pt-PT', message)).not.toBe(message);
		});
	});
});

describe('adding a plan item to a month without a known budget', () => {
	const item = { month: '2026-12', title: 'Gym', planned_amount: '30', pillar: 'fun' };
	const add = () =>
		submitPlanItem(
			{
				request: new Request('http://x', { method: 'POST', body: form(item) })
			} as Parameters<typeof submitPlanItem>[0],
			''
		);

	it('writes nothing over the budget when the lookup fails', async () => {
		apiJSON.mockImplementation((_, method, path) =>
			method === 'GET' && path === '/v1/budget/snapshots'
				? Promise.reject(new Error('down'))
				: Promise.resolve([])
		);
		const answer = await add();
		expect(answer).toMatchObject({
			status: 400,
			data: {
				vm: {
					error: 'Could not save plan item.',
					title: 'Gym',
					plannedAmount: '30',
					pillar: 'fun'
				}
			}
		});
		expect(apiJSON.mock.calls.filter(([, method]) => method !== 'GET')).toEqual([]);
	});
});

describe('editing a plan item', () => {
	const ITEM = '11111111-1111-4111-8111-111111111111';
	const MONTH = '22222222-2222-4222-8222-222222222222';
	// What the form never shows, and the backend clears when it is not sent.
	const hidden = {
		categoryId: '33333333-3333-4333-8333-333333333333',
		thresholdOverride: 12.5,
		allocationKind: 'investmentContribution',
		reallocationEligible: true,
		destinationFinancialGoalId: '44444444-4444-4444-8444-444444444444',
		destinationPortfolioListId: '55555555-5555-4555-8555-555555555555'
	};
	const fixed = {
		id: ITEM,
		snapshotId: MONTH,
		title: 'Index fund',
		plannedAmount: 200,
		pillar: 'futureYou',
		splitMode: 'shared',
		userSharePercent: 60,
		targetType: 'fixed',
		...hidden
	};
	// A third of 1,000: the form shows 333.33.
	const percentage = {
		...fixed,
		plannedAmount: 1000 / 3,
		targetType: 'percentageIncome',
		incomePercentage: 100 / 3
	};
	const shown = {
		month: '2026-12',
		title: 'Index fund',
		planned_amount: '200.00',
		pillar: 'futureYou',
		split_mode: 'shared',
		user_share_percent: '60'
	};

	const backend = (item: object | null, netSalary: number | null = 1000) =>
		apiJSON.mockImplementation((_, method, path) => {
			if (method !== 'GET') return Promise.resolve({});
			if (path === '/v1/budget/items')
				return item ? Promise.resolve([item]) : Promise.reject(new Error('down'));
			if (path === '/v1/budget/snapshots')
				return netSalary === null
					? Promise.reject(new Error('down'))
					: Promise.resolve([
							// Another month with another salary, first in the list.
							{ id: '66666666-6666-4666-8666-666666666666', netSalary: 5000 },
							{ id: MONTH, netSalary }
						]);
			return Promise.resolve([]);
		});
	const edit = (fields: Record<string, string> = {}, isWholeForm = false) =>
		submitPlanItem(
			{
				request: new Request('http://x', {
					method: 'POST',
					body: form(isWholeForm ? fields : { ...shown, ...fields })
				})
			} as Parameters<typeof submitPlanItem>[0],
			ITEM
		);
	const saved = async (fields?: Record<string, string>, isWholeForm?: boolean) => {
		await expect(edit(fields, isWholeForm)).rejects.toMatchObject({ status: 303 });
		const writes = apiJSON.mock.calls.filter(([, method]) => method !== 'GET');
		expect(writes.map(([, method, path]) => [method, path])).toEqual([
			['PATCH', `/v1/budget/items/${ITEM}`]
		]);
		// As it travels: a field without a value is left out.
		return JSON.parse(JSON.stringify(writes[0][3]));
	};

	it('sends back every field the form does not show', async () => {
		backend(fixed);
		const { id: _, ...stored } = fixed;
		expect(await saved({ title: 'World fund', planned_amount: '250' })).toEqual({
			...stored,
			title: 'World fund',
			plannedAmount: 250
		});
	});

	it('leaves out what the item does not have', async () => {
		backend({ ...fixed, categoryId: null, destinationPortfolioListId: undefined });
		const body = await saved();
		expect(body).not.toHaveProperty('categoryId');
		expect(body).not.toHaveProperty('destinationPortfolioListId');
		expect(body.destinationFinancialGoalId).toBe(hidden.destinationFinancialGoalId);
	});

	it('keeps the share when the form has none that can be read', async () => {
		backend(fixed);
		expect(await saved({ user_share_percent: '' })).toMatchObject({ userSharePercent: 60 });
	});

	// The form has no split fields while no partner is saved, or could be loaded.
	it('keeps a shared item shared when the form has no split', async () => {
		backend(fixed);
		const { split_mode: _, user_share_percent: __, ...unsplit } = shown;
		expect(await saved(unsplit, true)).toMatchObject({
			splitMode: 'shared',
			userSharePercent: 60
		});
	});

	it('makes it personal when the form says so', async () => {
		backend(fixed);
		expect(await saved({ split_mode: 'personal' })).toMatchObject({ splitMode: 'personal' });
	});

	it('keeps a percentage of income when only the name changes', async () => {
		backend(percentage);
		expect(await saved({ title: 'World fund', planned_amount: '333.33' })).toMatchObject({
			title: 'World fund',
			plannedAmount: 1000 / 3,
			targetType: 'percentageIncome',
			incomePercentage: 100 / 3
		});
	});

	// The backend works the amount out again from the percentage, and would
	// ignore the one the person typed.
	it('makes it a fixed amount when another amount is typed', async () => {
		backend(percentage);
		const body = await saved({ planned_amount: '400' });
		expect(body).toMatchObject({ plannedAmount: 400, targetType: 'fixed', ...hidden });
		expect(body).not.toHaveProperty('incomePercentage');
	});

	it('makes it a fixed amount when the salary changed since', async () => {
		backend(percentage, 2000);
		expect(await saved({ planned_amount: '333.33' })).toMatchObject({
			plannedAmount: 1000 / 3,
			targetType: 'fixed'
		});
	});

	it.each([
		['the item cannot be read', null, 1000, 'Could not update plan item.'],
		['the salary cannot be read', percentage, null, 'Could not update plan item.'],
		['the item is gone', { ...fixed, id: MONTH }, 1000, 'Plan item not found.']
	])('writes nothing when %s', async (_, item, netSalary, error) => {
		backend(item, netSalary);
		expect(await edit({ title: 'World fund' })).toMatchObject({
			status: 400,
			data: { vm: { error, title: 'World fund' } }
		});
		expect(apiJSON.mock.calls.filter(([, method]) => method !== 'GET')).toEqual([]);
	});
});
