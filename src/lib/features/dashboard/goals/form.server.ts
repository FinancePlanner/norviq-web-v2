// Server-side helpers for the /goals handlers: the parts of
// norviq-web internal/handlers/goal_planning.go that are not HTTP plumbing,
// plus the small shared helpers it borrows from other handler files
// (parseBoundedFloat and formChoice from scenarios.go /
// portfolio_workspace.go, portfolioAPIErrorMessage, session.NoteGuidedAction).
import { redirect } from '@sveltejs/kit';
import { isAPIError } from '#lib/server/api.js';
import { fraction, GOAL_TEXT } from './goal-form.js';
import { notAsked } from './plan-input.js';
import type { GoalKind, GoalStatus } from './plan-types.js';
import type { GoalPlanInput } from './types.js';
import { formValue } from '#lib/form-value.js';

/** strconv.ParseFloat(strings.TrimSpace(v)) + the [min, max] bounds check. */
export function parseBoundedFloat(
	value: FormDataEntryValue | null,
	minimum: number,
	maximum: number
): number | null {
	const text = typeof value === 'string' ? value.trim() : '';
	if (text === '' || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) return null;
	const parsed = Number(text);
	if (Number.isNaN(parsed) || parsed < minimum || parsed > maximum) return null;
	return parsed;
}

/** formChoice: the value when allowed, else the first allowed value. */
export function formChoice(value: FormDataEntryValue | null, ...allowed: string[]): string {
	return typeof value === 'string' && allowed.includes(value) ? value : allowed[0];
}

/** uuid.Parse(...).String(): canonical lower-case form, or null. */
export function parseUUID(raw: string | null | undefined): string | null {
	let text = (raw ?? '').trim();
	if (text.length === 45 && text.toLowerCase().startsWith('urn:uuid:')) text = text.slice(9);
	else if (text.length === 38 && text.startsWith('{') && text.endsWith('}'))
		text = text.slice(1, -1);
	let hex: string;
	if (text.length === 36) {
		if (!/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(text))
			return null;
		hex = text.replaceAll('-', '');
	} else if (text.length === 32 && /^[0-9a-fA-F]{32}$/.test(text)) {
		hex = text;
	} else {
		return null;
	}
	hex = hex.toLowerCase();
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** time.Parse("2006-01-02", value) succeeds. */
export function validISODate(value: FormDataEntryValue | null): value is string {
	if (typeof value !== 'string') return false;
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	if (!m) return false;
	const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
	if (mo < 1 || mo > 12 || d < 1) return false;
	const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
	return d <= days;
}

// net/http StatusText for the codes the backend actually returns.
const STATUS_TEXT: Record<number, string> = {
	400: 'Bad Request',
	401: 'Unauthorized',
	402: 'Payment Required',
	403: 'Forbidden',
	404: 'Not Found',
	405: 'Method Not Allowed',
	409: 'Conflict',
	410: 'Gone',
	413: 'Request Entity Too Large',
	415: 'Unsupported Media Type',
	422: 'Unprocessable Entity',
	429: 'Too Many Requests',
	500: 'Internal Server Error',
	501: 'Not Implemented',
	502: 'Bad Gateway',
	503: 'Service Unavailable',
	504: 'Gateway Timeout'
};

/**
 * portfolioAPIErrorMessage: the backend's reason (or the HTTP status text when
 * it gave none), unless that is just "Internal Server Error".
 */
export function portfolioAPIErrorMessage(err: unknown, fallback: string): string {
	if (!err) return fallback;
	let message = '';
	if (isAPIError(err)) message = (err.reason || STATUS_TEXT[err.status] || '').trim();
	else if (err instanceof Error) message = err.message.trim();
	if (message !== '' && message !== STATUS_TEXT[500]) return message;
	return fallback;
}

/**
 * The backend reasons a reader may see, each with a Portuguese translation.
 * Anything else, such as a decoding error, stays out of the page.
 */
export const SHOWN_REASONS = [
	'Goal name is required',
	'Base currency must be a 3-letter code',
	'Goal amounts or rates are out of range',
	'Target date must be in the future',
	'Create a portfolio before creating a financial goal',
	'Portfolio not found',
	'Portfolio allocation percentages must be greater than 0 and at most 100',
	'Expected return must remain within one percentage point of the selected risk profile',
	'Active goal allocations for a portfolio cannot exceed 100%',
	'Bulk activation would allocate more than 100% of a portfolio',
	'Financial goal not found',
	'A debt cannot become another kind of goal, or the other way round',
	'Only an invested goal can use a portfolio',
	'A savings rate must be between 0% and 10%',
	'A debt needs a yearly rate and a minimum payment',
	"A debt's rate, minimum payment or balance is out of range",
	'A yearly cost needs a name of at most 80 characters',
	'The name of a yearly cost has a character that is not allowed',
	'The amount of a yearly cost is out of range',
	'The month of a yearly cost must be between 1 and 12',
	'You can have at most 100 yearly costs',
	'Yearly cost not found',
	'This currency is not supported',
	'An amount of the plan is out of range',
	'Send the monthly income you confirm',
	'A debt has no target amount to change',
	'The target amount is out of range',
	'Save the settings of the plan before you close a month.',
	'A goal was deleted in the meantime. Load the plan again.',
	GOAL_TEXT.logDay,
	'The amount is out of range'
];

/** Reasons with a value in them, written as their keys in pt-PT-patterns.json. */
export const SHOWN_PATTERNS = [
	'%@ is closed already, with the amount you confirmed then. Load the plan again.',
	'%@ has not started yet. Close it from its first day on.',
	'The plan is on %@ now. Load it again.',
	'The plan is now in %@. Load it again before closing the month.',
	"This goal already has history in %@, so its currency can't change. Create a new goal for another currency."
];

// A value is a month or a currency code.
const shownPatterns = SHOWN_PATTERNS.map(
	(text) =>
		new RegExp(
			`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('%@', '(\\d{4}-\\d{2}|[A-Z]{3})')}$`
		)
);

/** The backend's reason when it is one of those above, else null. */
export function readableReason(err: unknown): string | null {
	if (!isAPIError(err) || ![400, 404, 409, 422].includes(err.status)) return null;
	const reason = (err.reason ?? '').trim();
	return SHOWN_REASONS.includes(reason) || shownPatterns.some((p) => p.test(reason))
		? reason
		: null;
}

/** redirectFinancialGoals: 303 to /goals?notice=…|error=… */
export function redirectFinancialGoals(notice: string, errorMessage: string): never {
	const query = new URLSearchParams();
	if (errorMessage) query.set('error', errorMessage);
	if (notice) query.set('notice', notice);
	const encoded = query.toString();
	redirect(303, '/goals' + (encoded ? '?' + encoded : ''));
}

export { noteGuidedAction } from '../../auth-onboarding/guided-start/guided.server.js';

const GOAL_TYPES = [
	'custom',
	'emergency_fund',
	'financial_independence',
	'retirement',
	'home_purchase',
	'education',
	'investment_target'
];

const MAX_AMOUNT = 1_000_000_000_000;

type Problem = { problem: string };
type Shown = 'kind' | 'name' | 'baseCurrency' | 'targetDate';
type Changes = Partial<GoalPlanInput> & Pick<GoalPlanInput, Shown>;
type GoalFields = Changes & Pick<GoalPlanInput, 'goalType' | 'targetAmount' | 'startingCapital'>;

/** What a goal form shows, ready to send, or the sentence about a field that is wrong. */
export function goalFields(form: FormData): { fields: GoalFields } | Problem;
/** Of a goal that is there. What the form does not show, or was not changed, is undefined. */
export function goalFields(form: FormData, change: true): { fields: Changes } | Problem;
export function goalFields(form: FormData, change = false): { fields: Changes } | Problem {
	const kind = formChoice(form.get('kind'), 'savings', 'invest', 'debt') as GoalKind;
	const number = (name: string, minimum = 0, maximum = MAX_AMOUNT) =>
		parseBoundedFloat(form.get(name), minimum, maximum);
	const no = (problem: string) => ({ problem });

	const name = formValue(form, 'name').trim();
	if (name === '') return no(GOAL_TEXT.name);
	// What a debt started at stays. Its balance is here only when it was corrected.
	const corrects = change && kind === 'debt';
	const targetAmount = corrects ? undefined : number('targetAmount');
	if (targetAmount === null || targetAmount === 0)
		return no(kind === 'debt' ? GOAL_TEXT.balance : GOAL_TEXT.price);
	const debtBalance = corrects && form.has('debtBalance') ? number('debtBalance') : undefined;
	if (debtBalance === null) return no(GOAL_TEXT.balance);
	const baseCurrency = formValue(form, 'baseCurrency');
	if (!/^[A-Z]{3}$/.test(baseCurrency)) return no(GOAL_TEXT.currency);
	const targetDate = form.get('targetDate');
	if (!validISODate(targetDate)) return no(GOAL_TEXT.date);
	const shown = {
		kind,
		name,
		goalType: change ? undefined : formChoice(form.get('goalType'), ...GOAL_TYPES),
		targetAmount,
		baseCurrency,
		targetDate
	};

	if (kind === 'debt') {
		const rate = number('interest', 0, 100);
		if (rate === null) return no(GOAL_TEXT.debtRate);
		const debtMinimumPayment = number('debtMinimumPayment');
		if (debtMinimumPayment === null) return no(GOAL_TEXT.minimum);
		return {
			fields: {
				...shown,
				startingCapital: change ? undefined : 0,
				debtAnnualRate: fraction(rate),
				debtMinimumPayment,
				debtBalance
			}
		};
	}
	const startingCapital = number('startingCapital');
	if (kind === 'savings') {
		if (startingCapital === null) return no(GOAL_TEXT.saving);
		const rate = formValue(form, 'interest').trim() === '' ? 0 : number('interest', 0, 10);
		if (rate === null) return no(GOAL_TEXT.savingsRate);
		return { fields: { ...shown, startingCapital, expectedAnnualReturn: fraction(rate) } };
	}
	const portfolio = formValue(form, 'portfolioId');
	let portfolioAllocations: GoalPlanInput['portfolioAllocations'] | undefined;
	// A goal that is there keeps its portfolios without another choice.
	if (!change || portfolio !== '') {
		const portfolioListId = parseUUID(portfolio);
		if (!portfolioListId) return no(GOAL_TEXT.portfolio);
		const allocationPercentage = number('allocationPercentage', 0, 100);
		if (!allocationPercentage) return no(GOAL_TEXT.share);
		portfolioAllocations = [{ id: crypto.randomUUID(), portfolioListId, allocationPercentage }];
	}
	const monthlyContribution = number('monthlyContribution');
	if (monthlyContribution === null) return no(GOAL_TEXT.monthly);
	if (startingCapital === null) return no(GOAL_TEXT.saving);
	return {
		fields: {
			...shown,
			startingCapital,
			portfolioAllocations,
			riskProfile: formChoice(form.get('riskProfile'), 'moderate', 'conservative', 'aggressive'),
			monthlyContribution
		}
	};
}

/** A new goal: what the form shows, and the values it does not ask for. */
export const newGoal = (fields: GoalFields, status: GoalStatus): GoalPlanInput => ({
	...notAsked(fields.kind ?? 'savings'),
	riskProfile: 'moderate',
	portfolioAllocations: [],
	expenseCategoryLinks: [],
	...fields,
	status
});
