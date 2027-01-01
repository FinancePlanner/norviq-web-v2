import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { photo, pickPhoto } from './__fixtures__/photo.js';
import QuickExpenseModal from './expenses/QuickExpenseModal.svelte';
import RecordExpensePanel from './expenses/panels/RecordExpensePanel.svelte';
import type { MonthBudget } from './expenses/types.js';
import type { RecordExpenseFormVM } from './expenses/vm.js';

// An expense is saved in the budget of its own month. It is January 2027, the open
// page shows January, and the receipts are mostly of December.

type Save = (input: { formElement: HTMLFormElement; cancel: () => void }) => unknown;
/** The forms that were sent, by either way of saving. */
const sent = vi.hoisted((): FormData[] => []);
vi.mock('$app/forms', () => ({
	enhance: (form: HTMLFormElement, save: Save) => {
		form.addEventListener('submit', (e) => {
			e.preventDefault();
			let cancelled = false;
			save({ formElement: form, cancel: () => (cancelled = true) });
			if (!cancelled) sent.push(new FormData(form));
		});
	}
}));
vi.mock('$app/navigation', () => ({
	goto: () => Promise.resolve(),
	refreshAll: () => Promise.resolve(),
	beforeNavigate: () => {}
}));
vi.mock('$app/state', () => ({
	page: { data: { locale: 'en', features: {}, billingUnknown: true } }
}));

const vm: RecordExpenseFormVM = {
	monthQuery: '2027-01',
	title: '',
	amount: '',
	pillar: 'fundamentals',
	categories: [],
	selectedCategory: '',
	notes: '',
	splitMode: 'personal',
	userSharePercent: '100',
	hasPartner: false,
	error: ''
};

/** Each month's budget currency; null stands for a lookup that fails. */
let budgets: Record<string, string | null>;
/** The months looked up. */
let asked: string[];
/** The bodies of the "yes" answers. */
let changed: unknown[];
let scanned: Record<string, unknown>;
/** Holds the answers of the lookups back until it is resolved. */
let hold: Promise<void> | undefined;
let saveBudget: () => Promise<Response>;

function budgetOf(month: string): MonthBudget | null {
	const currency = budgets[month];
	return currency ? { month, currency } : null;
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-05T12:00:00Z') });
	budgets = { '2027-01': 'EUR', '2026-12': 'USD' };
	asked = [];
	sent.length = 0;
	changed = [];
	hold = undefined;
	saveBudget = () => Promise.resolve(new Response(null, { status: 204 }));
	scanned = { source: 'qr', total: 40, currency: 'EUR', date: '2026-12-28', taxId: '500000001' };
	vi.stubGlobal(
		'BarcodeDetector',
		class {
			detect = () => Promise.resolve([{ rawValue: 'A:500000001*O:40.00' }]);
		}
	);
	vi.stubGlobal('fetch', async (input: string, init?: RequestInit) => {
		const { pathname, searchParams } = new URL(input, 'http://norviq.test');
		if (pathname === '/expenses/receipt/parse-qr')
			return Response.json({ recognized: true, draft: scanned });
		if (pathname === '/dashboard/quick-expense' && init?.body instanceof FormData) {
			sent.push(init.body);
			return Response.json({ error: 'Stub.' });
		}
		if (pathname !== '/expenses/budget-currency') throw new Error(`unexpected request: ${input}`);
		if (init?.method === 'POST') {
			changed.push(init.body);
			return saveBudget();
		}
		const month = searchParams.get('month') ?? '';
		asked.push(month);
		await hold;
		return Response.json(budgetOf(month));
	});
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const forms = [
	['Record spend', () => render(RecordExpensePanel, { vm })],
	['Quick Add', () => render(QuickExpenseModal, { open: true })]
] as const;

const field = (name: string) => page.getByLabelText(name, { exact: true });
const amount = () => (field('Amount').element() as HTMLInputElement).value;
const question = page.getByText('Is your budget in EUR?');
const button = (name: string) => page.getByRole('button', { name, exact: true });
const wait = (ms: number) =>
	new Promise((resolve) => {
		setTimeout(resolve, ms);
	});

async function scan() {
	await expect.element(button('Scan receipt photo')).toBeEnabled();
	pickPhoto(await photo());
}
const filled = async (total: number) => {
	await expect.poll(() => Number(amount())).toBe(total);
};
const inUSD = 'This receipt is in EUR. Enter the amount in USD.';
const inEUR = 'This receipt is in EUR. Enter the amount in EUR.';

describe.each(forms)('a receipt of another month, in %s', (_, open) => {
	it('asks about the budget of the receipt’s month, and Yes changes that one', async () => {
		open();
		await scan();
		await expect.element(question).toBeVisible();
		expect(amount()).toBe('');
		expect(asked).toEqual(['2026-12']);
		await button('Yes').click();
		await filled(40);
		expect(changed).toEqual(['{"month":"2026-12","currency":"EUR"}']);
	});

	it('does not ask when only the open month’s budget is in another currency', async () => {
		budgets = { '2027-01': 'USD', '2026-12': 'EUR' };
		open();
		await scan();
		await filled(40);
		await expect.element(question).not.toBeInTheDocument();
		expect(asked).toEqual(['2026-12']);
	});

	it('goes by a date that was typed first, because the expense keeps it', async () => {
		open();
		await field('Date').fill('2027-01-03');
		await scan();
		await filled(40);
		expect(asked).toEqual(['2027-01']);
	});

	it('goes by today for a receipt without a date', async () => {
		scanned.date = null;
		open();
		await scan();
		await filled(40);
		expect(asked).toEqual(['2027-01']);
	});

	// The date input cannot hold it, so the expense would be saved without a date.
	it('goes by today for a receipt with a date that does not exist', async () => {
		scanned.date = '2026-02-29';
		open();
		await scan();
		await filled(40);
		await expect.element(field('Date')).toHaveValue('2027-01-05');
		expect(asked).toEqual(['2027-01']);
	});

	it('warns about an amount typed for the last receipt when the next one is in another month', async () => {
		open();
		await scan();
		await button('No').click();
		await field('Amount').fill('45');
		await expect.element(page.getByText(inUSD)).toBeVisible();
		scanned = { ...scanned, date: '2027-01-03' };
		await scan();
		await expect.element(field('Date')).toHaveValue('2027-01-03');
		await expect.element(page.getByText(inEUR)).toBeVisible();
		expect(Number(amount())).toBe(45);
	});

	it('looks nothing up before a scan', async () => {
		open();
		await expect.element(button('Scan receipt photo')).toBeEnabled();
		await field('Date').fill('2026-12-01');
		await wait(600);
		expect(asked).toEqual([]);
	});

	it('looks nothing up for a receipt that names no currency, nor when its date moves', async () => {
		scanned.currency = null;
		open();
		await scan();
		await filled(40);
		await field('Date').fill('2027-01-03');
		await wait(600);
		expect(Number(amount())).toBe(40);
		expect(asked).toEqual([]);
	});

	it('leaves the amount open for a receipt with a misread year, until the year is right', async () => {
		scanned.date = '0202-12-28';
		open();
		await scan();
		await expect.element(field('Date')).toHaveValue('0202-12-28');
		await wait(600);
		expect(amount()).toBe('');
		await expect.element(page.getByText('This receipt is in EUR')).not.toBeInTheDocument();
		expect(asked).toEqual([]);
		await field('Date').fill('2027-01-03');
		await filled(40);
	});
});

describe.each(forms)('a date changed after the scan, in %s', (_, open) => {
	async function scannedInJanuary() {
		scanned.date = '2027-01-03';
		open();
		await scan();
		await filled(40);
		asked = [];
	}

	it('takes the total back at once, and compares with the new month', async () => {
		await scannedInJanuary();
		await field('Date').fill('2026-12-28');
		// Before the lookup, so the form cannot be saved with it.
		await expect.poll(amount, { timeout: 300 }).toBe('');
		await expect.element(question).toBeVisible();
		await button('No').click();
		await expect.element(page.getByText(inUSD)).toBeVisible();
		expect(asked).toEqual(['2026-12']);

		await field('Date').fill('2027-01-03');
		await filled(40);
		await expect.element(page.getByText('This receipt is in EUR')).not.toBeInTheDocument();
	});

	it('looks nothing up for another day of the same month', async () => {
		await scannedInJanuary();
		await field('Date').fill('2027-01-20');
		await wait(600);
		expect(Number(amount())).toBe(40);
		expect(asked).toEqual([]);
	});

	it('looks nothing up, and says nothing, for a year that is half typed', async () => {
		await scannedInJanuary();
		await field('Amount').fill('35');
		for (const typed of ['0002-12-28', '0020-12-28', '0202-12-28']) {
			await field('Date').fill(typed);
			await wait(500);
			await expect.element(page.getByText('This receipt is in EUR')).not.toBeInTheDocument();
		}
		expect(asked).toEqual([]);
		await field('Date').fill('2026-12-28');
		await expect.element(question).toBeVisible();
		expect(asked).toEqual(['2026-12']);
	});

	it('does not give the total back while the year is half typed', async () => {
		await scannedInJanuary();
		await field('Date').fill('0202-01-03');
		await wait(600);
		expect(amount()).toBe('');
		await field('Date').fill('2027-01-03');
		await filled(40);
	});

	it('keeps an amount the user typed, and says what it has to be in', async () => {
		budgets['2026-12'] = 'GBP';
		await scannedInJanuary();
		await field('Amount').fill('35');
		await field('Date').fill('2026-12-28');
		await expect
			.element(page.getByText('This receipt is in EUR. Enter the amount in GBP.'))
			.toBeVisible();
		expect(amount()).toBe('35');
		// Typed for pounds: it is not the receipt's 40 euros.
		await field('Date').fill('2027-01-03');
		await expect.element(page.getByText(inEUR)).toBeVisible();
		expect(amount()).toBe('35');
	});

	it('says nothing about a typed amount when the currency stays the same', async () => {
		budgets['2026-12'] = 'EUR';
		await scannedInJanuary();
		await field('Amount').fill('35');
		await field('Date').fill('2026-12-28');
		await expect.poll(() => asked).toEqual(['2026-12']);
		await wait(50);
		expect(amount()).toBe('35');
		await expect.element(page.getByText('This receipt is in EUR')).not.toBeInTheDocument();
	});

	it('leaves the amount to the user when the new month cannot be looked up', async () => {
		budgets['2026-12'] = null;
		await scannedInJanuary();
		await field('Date').fill('2026-12-28');
		await expect.element(page.getByText('We couldn’t check your budget’s currency')).toBeVisible();
		expect(amount()).toBe('');
	});

	it('drops an answer for a month that was left meanwhile', async () => {
		await scannedInJanuary();
		const held = Promise.withResolvers<void>();
		hold = held.promise;
		await field('Date').fill('2026-12-28');
		await expect.poll(() => asked).toEqual(['2026-12']);
		await field('Date').fill('2027-01-03');
		held.resolve();
		await filled(40);
		await expect.element(question).not.toBeInTheDocument();
		expect(asked).toEqual(['2026-12', '2027-01']);
	});

	it('withdraws an open question about the month that was left', async () => {
		open();
		await scan();
		await expect.element(question).toBeVisible();
		const held = Promise.withResolvers<void>();
		hold = held.promise;
		await field('Date').fill('2027-01-03');
		await expect.element(question).not.toBeInTheDocument();
		held.resolve();
		await filled(40);
	});

	it('compares again when the date changes while a Yes is being saved', async () => {
		budgets['2027-01'] = 'GBP';
		const answer = Promise.withResolvers<Response>();
		saveBudget = () => answer.promise;
		open();
		await scan();
		await button('Yes').click();
		await field('Date').fill('2027-01-03');
		answer.resolve(new Response(null, { status: 204 }));
		await expect
			.element(page.getByText('This receipt is in EUR. Enter the amount in GBP.'))
			.toBeVisible();
		expect(amount()).toBe('');
		expect(changed).toEqual(['{"month":"2026-12","currency":"EUR"}']);
	});

	it('compares again when the date changes while a scan looks its month up', async () => {
		const held = Promise.withResolvers<void>();
		hold = held.promise;
		open();
		await scan();
		await expect.poll(() => asked).toEqual(['2026-12']);
		await field('Date').fill('2027-01-03');
		held.resolve();
		await filled(40);
		await expect.element(question).not.toBeInTheDocument();
		expect(asked).toEqual(['2026-12', '2027-01']);
	});
});

describe.each(forms)('saving while the new month is looked up, in %s', (_, open) => {
	const saveButton = () => button('Save expense').element() as HTMLButtonElement;
	const reading = () => page.getByRole('status').getByText('Reading…');
	let release: () => void;

	/** The lookups from here on wait for `release`. */
	function holdLookups() {
		const held = Promise.withResolvers<void>();
		hold = held.promise;
		release = held.resolve;
	}
	/** Every way to save: the button, by key or by script, and Enter in a field. */
	async function trySaving() {
		saveButton().focus();
		await userEvent.keyboard('{Enter}');
		expect(document.activeElement).toBe(saveButton());
		saveButton().click();
		(field('Title').element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
	}
	async function isHeld() {
		await expect.element(reading()).toBeVisible();
		expect(saveButton().ariaDisabled).toBe('true');
		expect(saveButton().disabled).toBe(false);
		await trySaving();
		expect(sent).toHaveLength(0);
	}
	async function isFree() {
		await expect.element(reading()).not.toBeInTheDocument();
		expect(saveButton().ariaDisabled).not.toBe('true');
		saveButton().click();
		await expect.poll(() => sent.length).toBe(1);
	}

	it('holds an amount typed for the other currency until the form can warn', async () => {
		open();
		await scan();
		await button('No').click();
		await field('Amount').fill('45');
		holdLookups();
		await field('Date').fill('2027-01-03');
		await isHeld();
		release();
		await expect.element(page.getByText(inEUR)).toBeVisible();
		await isFree();
		expect(Number(sent[0].get('amount'))).toBe(45);
	});

	it('holds a total that was typed again after it disappeared', async () => {
		scanned.date = '2027-01-03';
		open();
		await scan();
		await filled(40);
		holdLookups();
		await field('Date').fill('2026-12-28');
		await expect.poll(amount).toBe('');
		await field('Amount').fill('40');
		await isHeld();
		release();
		await expect.element(question).toBeVisible();
		await isFree();
	});

	it('holds quietly while the amount is empty', async () => {
		scanned.date = '2027-01-03';
		open();
		await scan();
		await filled(40);
		holdLookups();
		await field('Date').fill('2026-12-28');
		await expect.poll(amount).toBe('');
		await isHeld();
	});

	it('is free again after a failed lookup', async () => {
		budgets['2027-01'] = null;
		open();
		await scan();
		await expect.element(question).toBeVisible();
		await field('Amount').fill('45');
		holdLookups();
		await field('Date').fill('2027-01-03');
		await isHeld();
		release();
		await expect.element(page.getByText('We couldn’t check your budget’s currency')).toBeVisible();
		await isFree();
	});

	it('is free again after another scan', async () => {
		open();
		await scan();
		await expect.element(question).toBeVisible();
		holdLookups();
		await field('Date').fill('2027-01-03');
		await isHeld();
		scanned = { ...scanned, currency: null, total: 7 };
		await scan();
		await filled(7);
		await isFree();
	});

	it('holds as well while a Yes is being saved for the month that was left', async () => {
		const answer = Promise.withResolvers<Response>();
		saveBudget = () => answer.promise;
		open();
		await scan();
		await field('Amount').fill('45');
		await button('Yes').click();
		await field('Date').fill('2027-01-03');
		await isHeld();
		answer.resolve(new Response(null, { status: 204 }));
		await isFree();
		expect(sent[0].get('occurred_on')).toBe('2027-01-03');
	});

	it('leaves the focus where the user went while a Yes was saved', async () => {
		const answer = Promise.withResolvers<Response>();
		saveBudget = () => answer.promise;
		open();
		await scan();
		await button('Yes').click();
		(field('Date').element() as HTMLElement).focus();
		answer.resolve(new Response(null, { status: 204 }));
		await filled(40);
		await wait(50);
		expect(document.activeElement).toBe(field('Date').element());
	});
});

it('Quick Add asks nothing when the date is emptied, and cannot be saved', async () => {
	scanned.date = '2027-01-03';
	render(QuickExpenseModal, { open: true });
	await scan();
	await filled(40);
	asked = [];
	await field('Date').fill('');
	await expect.poll(amount).toBe('');
	await wait(600);
	expect(asked).toEqual([]);
	await expect.element(page.getByText('Reading…')).not.toBeInTheDocument();
	await field('Date').fill('2027-01-03');
	await filled(40);
});

it('Record spend goes by the open month when the date is emptied', async () => {
	render(RecordExpensePanel, { vm });
	await scan();
	await expect.element(question).toBeVisible();
	await field('Date').fill('');
	await filled(40);
	expect(asked).toEqual(['2026-12', '2027-01']);
});
