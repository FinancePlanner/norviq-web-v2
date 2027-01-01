import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON } from '#lib/server/api.js';
import type { components } from '#lib/api/schema.js';
import { PILLARS, amountsOf } from './budget.js';
import { monthBudget, partsOf } from './budget.server.js';
import { MINOR_UNITS, fetchStocks } from '#lib/features/portfolio/holdings/holdings.server.js';
import { firstStepPath, type NextThing } from './flow.js';
import { CALL_TIMEOUT_MS, chosenGoal, pageSetAside } from './onboarding.server.js';

interface Holdings {
	count: number;
	/** Null unless every price and currency is known, and the currency is the same. */
	paid: { cost: number; currency: string } | null;
}
interface SplitPay {
	pay: number;
	currency: string;
	fundamentals: number;
	futureYou: number;
	fun: number;
	/** The budget has parts besides these three. */
	others: boolean;
}
/** The last page. Figures are null when there are none that are certain. */
export interface ResultVM {
	kind: 'holdings' | 'budget' | '';
	holdings: Holdings | null;
	budget: SplitPay | null;
	/** What may come next. */
	next: NextThing[];
	/** A page set aside at sign-in follows, not Today. */
	waits: boolean;
}

const warned = (what: string, err: unknown) =>
	console.warn(`onboarding: read the ${what} for the result`, err);

type Summary = components['schemas']['PortfolioSummaryResponse'];

/** A currency that amounts can be shown in: "GBp" is a hundredth of one. */
const isWhole = (code: string) => /^[A-Z]{3}$/.test(code) && !(code in MINOR_UNITS);
const symbolOf = ({ symbol }: { symbol: string }) => symbol.trim().toUpperCase();

/**
 * 'none' without holdings. What was paid is price by price: the sum in the summary was converted at
 * today's rate. The summary only tells the currency of a holding that is stored without one.
 */
async function ownHoldings(event: RequestEvent): Promise<Holdings | 'none'> {
	const signal = AbortSignal.timeout(CALL_TIMEOUT_MS);
	const [stocks, summary] = await Promise.all([
		// The default portfolio, which is where an import goes.
		fetchStocks(event, undefined, signal),
		apiJSON<Partial<Summary>>(event, 'GET', '/v1/portfolio/summary', undefined, { signal }).catch(
			(err: unknown) => {
				warned('currencies', err);
				return null;
			}
		)
	]);
	if (stocks.length === 0) return 'none';
	const listed = (summary?.allocation ?? []).filter(
		({ symbol, value }) => !(symbol === 'CASH' && value === summary?.cashBalance)
	);
	const currencies = new Set<string>();
	let cost = 0;
	for (const stock of stocks) {
		const stored = stock.currency?.trim();
		const own = stored
			? [stored]
			: listed.filter((one) => symbolOf(one) === symbolOf(stock)).map(({ currency }) => currency);
		if (own.length !== 1 || !(stock.buyPrice > 0)) return { count: stocks.length, paid: null };
		currencies.add(own[0]);
		cost += stock.shares * stock.buyPrice;
	}
	const [currency] = currencies;
	const certain = currencies.size === 1 && isWhole(currency) && cost > 0;
	return { count: stocks.length, paid: certain ? { cost, currency } : null };
}

async function splitPay(event: RequestEvent): Promise<SplitPay | 'none' | null> {
	const { budget } = await monthBudget(event);
	if (!budget) return 'none';
	const { netSalary: pay, currencyCode: currency } = budget;
	if (!(pay > 0) || !currency) return null;
	const { shares, others } = partsOf(budget);
	// 0.29 * 100 is a little less than the 29 that was typed.
	const percents = PILLARS.map((pillar) => Number((shares[pillar] * 100).toPrecision(12)));
	const [fundamentals, futureYou, fun] = amountsOf(pay, percents, currency) as number[];
	return { pay, currency, fundamentals, futureYou, fun, others };
}

function nextThings(kind: ResultVM['kind'], goal: string | undefined): NextThing[] {
	const path = firstStepPath(goal);
	if (kind === 'budget' || (!kind && path === '/onboarding/budget')) return ['goal', 'holding'];
	const goalFirst = goal === 'build_wealth' || (!kind && path === '/goals/setup');
	return goalFirst ? ['goal', 'budget'] : ['budget', 'goal'];
}

export async function resultVM(event: RequestEvent): Promise<ResultVM> {
	const from = event.url.searchParams.get('from');
	const [goal, holdings, budget] = await Promise.all([
		chosenGoal(event),
		from !== 'holdings'
			? ('none' as const)
			: ownHoldings(event).catch((err: unknown) => {
					warned('holdings', err);
					return null;
				}),
		from !== 'budget'
			? ('none' as const)
			: splitPay(event).catch((err: unknown) => {
					warned('budget', err);
					return 'unread' as const;
				})
	]);
	const waits = pageSetAside(event) !== '';
	if (holdings !== 'none')
		return { kind: 'holdings', holdings, budget: null, next: nextThings('holdings', goal), waits };
	if (budget !== 'none' && budget !== 'unread')
		return { kind: 'budget', holdings: null, budget, next: nextThings('budget', goal), waits };
	// An address can be typed, so what could not be read is not claimed. It is not offered either.
	const next = nextThings(budget === 'unread' ? 'budget' : '', goal);
	return { kind: '', holdings: null, budget: null, next, waits };
}
