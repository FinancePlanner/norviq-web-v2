import type { RequestEvent } from '@sveltejs/kit';
import { apiJSON } from '#lib/server/api.js';
import type { components } from '#lib/api/schema.js';
import { monthBudget, partsOf } from './budget.server.js';
import { firstStepPath, type NextThing } from './flow.js';
import { CALL_TIMEOUT_MS, chosenGoal, pageSetAside } from './onboarding.server.js';

interface PaidHoldings {
	cost: number;
	currency: string;
	count: number;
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
	holdings: PaidHoldings | null;
	budget: SplitPay | null;
	/** What may come next. */
	next: NextThing[];
	/** A page set aside at sign-in follows, not Today. */
	waits: boolean;
}

// What the API leaves out of the sums is not in its schema yet.
type Summary = components['schemas']['PortfolioSummaryResponse'] & {
	unpriced?: string[];
	fxMissing?: string[];
};

/** 'none' without holdings, null when there is no sum that is certain. */
async function paidHoldings(event: RequestEvent): Promise<PaidHoldings | 'none' | null> {
	const language = event.request.headers.get('accept-language');
	const summary = await apiJSON<Summary>(event, 'GET', '/v1/portfolio/summary', undefined, {
		headers: language ? { 'Accept-Language': language } : {},
		signal: AbortSignal.timeout(CALL_TIMEOUT_MS)
	});
	const { baseCurrency, totalCost, cashBalance } = summary;
	const rows = summary.allocation.filter(
		({ symbol, value }) => !(symbol === 'CASH' && value === cashBalance)
	);
	if (summary.unpriced?.length || summary.fxMissing?.length) return null;
	if (rows.length === 0) return 'none';
	// A cost in another currency was converted at today's rate, and nobody paid that. "GBp" is not
	// "GBP" either.
	if (!(totalCost > 0) || rows.some(({ currency }) => currency !== baseCurrency)) return null;
	return { cost: totalCost, currency: baseCurrency, count: rows.length };
}

async function splitPay(event: RequestEvent): Promise<SplitPay | 'none' | null> {
	const { budget } = await monthBudget(event);
	if (!budget) return 'none';
	const { netSalary: pay, currencyCode: currency } = budget;
	if (!(pay > 0) || !currency) return null;
	const { shares, others } = partsOf(budget);
	return {
		pay,
		currency,
		fundamentals: pay * shares.fundamentals,
		futureYou: pay * shares.futureYou,
		fun: pay * shares.fun,
		others
	};
}

const warned = (what: string, err: unknown) =>
	console.warn(`onboarding: read the ${what} for the result`, err);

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
			: paidHoldings(event).catch((err: unknown) => {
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
