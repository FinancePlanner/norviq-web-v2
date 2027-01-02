// Loading and saving the money plan. The texts are English sentences, which the
// page translates.
import { error, fail, redirect, type Actions, type RequestEvent } from '@sveltejs/kit';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { formValue } from '#lib/form-value.js';
import { translate } from '#lib/i18n/index.js';
import { currencyOptions } from '#lib/features/money/expenses/currencies.server.js';
import {
	goalFields,
	newGoal,
	noteGuidedAction,
	parseBoundedFloat,
	parseUUID,
	readableReason,
	validISODate
} from './form.server.js';
import { fraction, fullNote, GOAL_TEXT, MAX_NAME, parkedNote, upgradeNote } from './goal-form.js';
import { MAX_AMOUNT } from './plan-state.js';
import { goalUpdate, settingsInput } from './plan-input.js';
import type {
	MoneyPlan,
	MoneyPlanCloseMonthInput,
	MoneyPlanClosedMonth,
	MoneyPlanSettingsInput,
	YearlyCostInput
} from './plan-types.js';
import type {
	GoalContribution,
	GoalPlan,
	GoalPlanInput,
	PlanningGoalContributionInput,
	PlanningGoalOverview,
	PlanningGoalProgress,
	PlanningGoalSuggestion,
	PlanningGoalWhatIfRequest,
	PlanningGoalWhatIfResponse,
	PortfolioListSummary
} from './types.js';
import { atGoalLimit } from './view.js';

export const PLAN_TEXT = {
	planChanged: GOAL_TEXT.planChanged,
	sessionExpired: 'Your session expired. Sign in and try again.',
	orderSaved: 'The order is saved.',
	orderInvalid: 'Choose how the goals share the money.',
	orderFailed: 'Could not save the order. Try again.',
	numbersSaved: 'Your numbers are saved.',
	numbersInvalid: 'Could not read your numbers. Enter them again.',
	numbersFailed: 'Could not save your numbers. Try again.',
	incomeConfirmed: 'Your income is confirmed.',
	incomeInvalid: 'Enter your monthly income.',
	incomeFailed: 'Could not save your income. Try again.',
	trySaved: 'Your changes are saved.',
	tryInvalid: 'Check the amounts and the date.',
	tryGoalFailed: 'Could not save the goal. Try again.',
	tryFailed: 'Could not save your changes. Try again.',
	tryHalfSaved: 'The goal is saved. The monthly amount is not. Try again.',
	tryHalfUnsure:
		'The goal is saved. Could not check that the monthly amount is too. It is safe to try again.',
	parked: 'The goal is parked.',
	activated: 'The goal is active again.',
	goalInvalid: 'Choose a goal.',
	statusFailed: 'Could not change the goal. Try again.',
	costSaved: 'The yearly cost is saved.',
	costInvalid: 'Give the cost a name, an amount and a month.',
	costFailed: 'Could not save the yearly cost. Try again.',
	costUnknown: 'Could not check that the cost is saved. Look at the list before you try again.',
	costRemoved: 'The yearly cost is removed.',
	costMissing: 'Choose a yearly cost.',
	costRemoveFailed: 'Could not remove the yearly cost. Try again.',
	closed: 'The month is closed.',
	closeInvalid: 'Enter the amount you put aside.',
	closeFailed: 'Could not close the month. Try again.',
	closeUnknown:
		'Could not check that the month is closed. Look at the new figures before you try again.',
	mailed: 'Sent to your email address.',
	mailUnconfirmed: 'Confirm your email address first, then try again.',
	mailTooSoon: 'You asked for this file a moment ago. Try again in a minute.',
	mailLimit: 'You have asked for this file five times today. Try again tomorrow, or download it.',
	mailFailed: 'Could not send the file. Try again later, or download it.',
	mailUnknown: 'Could not check that the file is sent. Look at your email before you try again.',
	downloadFailed: 'Could not get the file. Try again in a minute.',
	balanceSaved: 'The balance is saved.',
	balanceInvalid: 'Enter what you still owe.',
	balanceFailed: 'Could not save the balance. Try again.',
	datePassed: "This goal's date has passed. Choose a new date first.",
	debtTarget: 'A debt has no target amount to change',
	logFailed: 'Could not log the money. Try again.',
	contributionInvalid: 'Enter a valid monthly contribution',
	returnInvalid: 'Enter a valid annual return',
	returnTooFar: 'Choose a return at most one point away from the one of this goal.',
	whatIfFailed: 'Could not calculate the scenario.',
	accepted: 'Review draft created. No budget or portfolio changes were applied.',
	acceptPro: 'This adjustment is part of Pro.',
	acceptGone: 'This adjustment is no longer open.',
	acceptFailed: 'Could not prepare the adjustment draft.',
	acceptUnknown:
		'Could not check that the draft is prepared. Try again only if the adjustment is still in the list.',
	previewInvalid: 'Could not read the changes.',
	previewTooLarge: 'Too many changes at once.',
	previewFailed: 'Could not work out the new figures. Try again.'
} as const;

const NOTICES = new Set<string>([
	GOAL_TEXT.saved,
	GOAL_TEXT.savedParked,
	PLAN_TEXT.numbersSaved,
	PLAN_TEXT.accepted
]);

/** What another page did, from the address. Anybody can write one, so only our own sentences. */
export function shownNotice(query: URLSearchParams): string {
	const notice = query.get('notice') ?? '';
	const limit = /\d+/.exec(notice);
	const isOurs = NOTICES.has(notice) || (limit && notice === parkedNote(Number(limit[0])));
	return isOurs ? notice : '';
}

/** What did not work before the page was asked for, from the address. */
export const shownProblem = (query: URLSearchParams): string =>
	query.get('problem') === 'download' ? PLAN_TEXT.downloadFailed : '';

export const WORKBOOK_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Nothing of the plan changes here, so a 409 does not mean that it did. */
function mailProblem(err: unknown): PlanProblem {
	// Without an answer of the API itself the mail may be on its way.
	if (!isAPIError(err) || err.status === 502 || err.status === 504)
		return { status: 502, problem: PLAN_TEXT.mailUnknown };
	if (err.status === 401) return { status: 401, problem: PLAN_TEXT.sessionExpired };
	if (err.status === 409)
		return {
			status: 409,
			problem: err.reason.startsWith('Confirm your email')
				? PLAN_TEXT.mailUnconfirmed
				: PLAN_TEXT.mailTooSoon
		};
	if (err.status === 429) return { status: 429, problem: PLAN_TEXT.mailLimit };
	return { status: 502, problem: PLAN_TEXT.mailFailed };
}

export interface PlanProblem {
	status: number;
	problem: string;
	reload?: true;
}

/** The currency the reader was shown is no longer the plan's. */
class PlanChangedError extends Error {}

/** The free limit in a refusal that asks for Pro, null when it is not there. */
function limitOf({ body }: { body?: unknown }): number | null {
	const limit = (body as { limit?: unknown } | null | undefined)?.limit;
	return Number.isInteger(limit) && Number(limit) > 0 ? Number(limit) : null;
}

export function planProblem(err: unknown, fallback: string): PlanProblem {
	const changed = { status: 409, problem: PLAN_TEXT.planChanged, reload: true } as const;
	if (err instanceof PlanChangedError) return changed;
	if (!isAPIError(err)) return { status: 502, problem: fallback };
	if (err.status === 401) return { status: 401, problem: PLAN_TEXT.sessionExpired };
	if (err.code === 'upgrade_required') return { status: 403, problem: upgradeNote(limitOf(err)) };
	if (err.status === 409) return changed;
	const status = err.status >= 400 && err.status < 500 ? err.status : 502;
	return { status, problem: readableReason(err) ?? fallback };
}

const answer = ({ status, ...data }: PlanProblem) => fail(status, data);
/** The page showed another goal than the one that is stored now. */
const goalChanged = () => answer({ status: 409, problem: GOAL_TEXT.changed, reload: true });
const refuse = (err: unknown, fallback: string) => answer(planProblem(err, fallback));
/** Without an answer a change may be saved: says so, and asks for what is stored now. */
const orUnsure = (problem: PlanProblem, unsure: string): PlanProblem =>
	problem.status === 502 ? { status: 502, problem: unsure, reload: true } : problem;
/** For a change that can be sent twice. */
const refuseChange = (err: unknown, fallback: string, unsure: string = GOAL_TEXT.changeUnsure) =>
	answer(orUnsure(planProblem(err, fallback), unsure));
const invalid = (problem: string) => answer({ status: 400, problem });

export function loadPlan(event: RequestEvent): Promise<MoneyPlan> {
	return apiJSON<MoneyPlan>(event, 'GET', '/v1/financial-goals/plan');
}

/** For a part of a page that works without it: null when it does not load. */
const orNull = <T>(event: RequestEvent, loading: Promise<T>): Promise<T | null> =>
	loading.catch((err: unknown) => {
		if (isAPIError(err) && err.status === 401) signInAgain(event);
		return null;
	});

/** For a page that works without the plan: null when it does not load. */
export const planOrNull = (event: RequestEvent): Promise<MoneyPlan | null> =>
	orNull(event, loadPlan(event));

// What the API takes for a plan, and can count a goal in: the euro and the reference rates of the
// ECB.
const PLAN_CURRENCIES =
	'EUR USD JPY CZK DKK GBP HUF PLN RON SEK CHF ISK NOK TRY AUD BRL CAD CNY HKD IDR ILS INR KRW MXN MYR NZD PHP SGD THB ZAR'.split(
		' '
	);

/** The choice for a plan and its goals. Their own come first, also when they are other ones. */
export const planCurrencies = (event: RequestEvent, ...own: string[]) =>
	currencyOptions(event.locals.locale, ...own).filter(
		({ value }) => own.includes(value) || PLAN_CURRENCIES.includes(value)
	);

const goalPath = (id: string) => `/v1/financial-goals/${encodeURIComponent(id)}`;

/** Also for a goal of someone else: the API makes no difference. */
export const noSuchGoal = (event: RequestEvent): never =>
	error(404, translate(event.locals.locale, 'This goal does not exist.'));

/** Null when it does not load. Without such a goal it ends in the page of a 404. */
export async function goalOrNull(event: RequestEvent, id: string): Promise<GoalPlan | null> {
	const goal = await orNull(
		event,
		apiJSON<GoalPlan>(event, 'GET', goalPath(id)).catch((err: unknown) => {
			if (isAPIError(err) && err.status === 404) return 'missing' as const;
			throw err;
		})
	);
	return goal === 'missing' ? noSuchGoal(event) : goal;
}

/** How a goal is doing. Null when it does not load. */
export const progressOrNull = (event: RequestEvent, id: string) =>
	orNull(event, apiJSON<PlanningGoalProgress>(event, 'GET', `${goalPath(id)}/progress`));

/** Null when they do not load. */
export const suggestionsOrNull = (event: RequestEvent, id: string) =>
	orNull(event, apiJSON<PlanningGoalSuggestion[]>(event, 'GET', `${goalPath(id)}/suggestions`));

/** The money logged to a goal. Null when it does not load. */
export const loggedOrNull = (event: RequestEvent, id: string) =>
	orNull(event, apiJSON<GoalContribution[]>(event, 'GET', `${goalPath(id)}/contributions`));

/** All goals. Null when they do not load. */
export const goalsOrNull = (event: RequestEvent): Promise<GoalPlan[] | null> =>
	orNull(
		event,
		apiJSON<GoalPlan[] | null>(event, 'GET', '/v1/financial-goals').then((goals) => goals ?? [])
	);

/** Null when it does not load. */
export function overviewOrNull(event: RequestEvent): Promise<PlanningGoalOverview | null> {
	return apiJSON<PlanningGoalOverview>(event, 'GET', '/v1/financial-goals/overview').catch(
		() => null
	);
}

/** Null when they do not load. */
export function portfoliosOrNull(event: RequestEvent): Promise<PortfolioListSummary[] | null> {
	return apiJSON<PortfolioListSummary[]>(event, 'GET', '/v1/portfolio/lists').then(
		// The ids of a goal's portfolios are compared with these.
		(lists) => (lists ?? []).map(({ id, name }) => ({ id: id.toLowerCase(), name })),
		() => null
	);
}

/** The free limit when there is no room for another active goal, else null: also when unknown. */
export const fullLimit = (overview: PlanningGoalOverview | null): number | null =>
	overview && atGoalLimit(overview) ? (overview.activeGoalLimit ?? null) : null;

/** The API refused the session: signs out and comes back here, or to `next`, after signing in. */
export function signInAgain(
	event: RequestEvent,
	next = event.url.pathname + event.url.search
): never {
	const { session } = event.locals;
	if (session.mayBeSuperseded) session.signOutForRequest();
	else session.destroy();
	redirect(303, '/login?next=' + encodeURIComponent(next));
}

/**
 * Puts `change` on a freshly read plan, so what was saved elsewhere survives. Before the first save
 * nothing is stored in a currency, and the server decides whether it takes this one.
 */
export async function saveSettings(
	event: RequestEvent,
	shownCurrency: string,
	change: Partial<MoneyPlanSettingsInput>
): Promise<MoneyPlan> {
	const plan = await loadPlan(event);
	if (plan.isSetUp && plan.currency !== shownCurrency) throw new PlanChangedError();
	return apiJSON<MoneyPlan>(event, 'PUT', '/v1/financial-goals/plan/settings', {
		...settingsInput(plan, change),
		currency: shownCurrency
	});
}

async function updateGoal(
	event: RequestEvent,
	goal: GoalPlan,
	change: Partial<GoalPlanInput>
): Promise<void> {
	await apiJSON(event, 'PUT', goalPath(goal.id), goalUpdate(goal, change));
}

/** Saves the goal of a GoalForm. */
export async function createGoal(event: RequestEvent) {
	const form = await event.request.formData();
	const read = goalFields(form);
	if ('problem' in read) return invalid(read.problem);
	const parked = formValue(form, 'status') === 'paused';
	const input = newGoal(read.fields, parked ? 'paused' : 'active');
	let id: string;
	try {
		({ id } = await apiJSON<GoalPlan>(event, 'POST', '/v1/financial-goals', input));
	} catch (err) {
		if (isAPIError(err) && err.code === 'upgrade_required')
			return answer({ status: 403, problem: fullNote(limitOf(err)) });
		const { status, problem } = planProblem(err, GOAL_TEXT.failed);
		// Without an answer the goal may be saved, and a second try would add it twice.
		return answer({ status, problem: status === 502 ? GOAL_TEXT.unknown : problem });
	}
	await noteGuidedAction(event, 'set_goal');
	const { name } = input;
	if (!parked) return { done: GOAL_TEXT.saved, id, name };
	const limit = fullLimit(await overviewOrNull(event));
	return { done: limit === null ? GOAL_TEXT.savedParked : parkedNote(limit), id, name };
}

/**
 * Saves a goal that is there, on top of what is stored now. `change` answers with the whole input,
 * or with a refusal. `missing` is the answer for a goal that is not there.
 */
async function resaveGoal<R>(
	event: RequestEvent,
	id: string,
	change: (goal: GoalPlan) => GoalPlanInput | { refused: R },
	missing?: PlanProblem
) {
	let sent = false;
	try {
		const input = change(await apiJSON<GoalPlan>(event, 'GET', goalPath(id)));
		if ('refused' in input) return input.refused;
		sent = true;
		await apiJSON(event, 'PUT', goalPath(id), input);
	} catch (err) {
		if (missing && isAPIError(err) && err.status === 404) return answer(missing);
		const problem = planProblem(err, GOAL_TEXT.failed);
		return answer(sent ? orUnsure(problem, GOAL_TEXT.unsure) : problem);
	}
	return { done: GOAL_TEXT.saved };
}

/** Saves the GoalForm of a goal that is there. */
export async function saveGoal(event: RequestEvent, id: string) {
	const form = await event.request.formData();
	const read = goalFields(form, true);
	if ('problem' in read) return invalid(read.problem);
	return resaveGoal(event, id, (goal) => {
		// An old page must not turn it back. A form that is sent again after a lost answer finds the
		// kind and the currency it asked for.
		const kind = goal.kind ?? 'invest';
		if (kind !== formValue(form, 'startedAs') && kind !== read.fields.kind)
			return { refused: goalChanged() };
		const { baseCurrency } = goal;
		if (baseCurrency !== formValue(form, 'startedIn') && baseCurrency !== read.fields.baseCurrency)
			return { refused: goalChanged() };
		const input = goalUpdate(goal, read.fields);
		// The server would choose a portfolio itself.
		return input.kind === 'invest' && input.portfolioAllocations.length === 0
			? { refused: invalid(GOAL_TEXT.portfolio) }
			: input;
	});
}

/** An invested goal is savings after all, or it is by now and the amount is corrected. */
export async function toSavings(event: RequestEvent) {
	const form = await event.request.formData();
	const id = parseUUID(formValue(form, 'goalId'));
	const startingCapital = amount(form.get('startingCapital'));
	const targetDate = form.get('targetDate') ?? undefined;
	if (!id) return invalid(PLAN_TEXT.goalInvalid);
	if (startingCapital === null) return invalid(GOAL_TEXT.saving);
	if (targetDate !== undefined && !validISODate(targetDate)) return invalid(GOAL_TEXT.date);
	const change = (goal: GoalPlan) => {
		const kind = goal.kind ?? 'invest';
		// What a form that is sent again after a lost answer finds.
		const isDone = kind === 'savings' && Math.abs(goal.startingCapital - startingCapital) < 0.005;
		if (
			kind === 'debt' ||
			(kind !== formValue(form, 'startedAs') && !isDone) ||
			goal.baseCurrency !== formValue(form, 'startedIn')
		)
			return { refused: goalChanged() };
		return goalUpdate(goal, {
			kind: 'savings',
			startingCapital,
			targetDate,
			// One that is savings already may pay interest.
			expectedAnnualReturn: kind === 'savings' ? undefined : 0
		});
	};
	return resaveGoal(event, id, change, {
		status: 404,
		problem: GOAL_TEXT.removed,
		reload: true
	});
}

/** The server takes a goal only with a date after now, both read in UTC. */
const datePassed = (goal: GoalPlan) => !(Date.parse(goal.targetDate) > Date.now());

const amount = (value: FormDataEntryValue | null) => parseBoundedFloat(value, 0, MAX_AMOUNT);
const positive = (value: FormDataEntryValue | null) => {
	const parsed = amount(value);
	return parsed === null || parsed === 0 ? null : parsed;
};
const currencyField = (form: FormData) => {
	const value = formValue(form, 'currency');
	return /^[A-Z]{3}$/.test(value) ? value : null;
};

/**
 * Saves the numbers of the set-up. A field that is not sent stays as it is stored, and an empty one
 * is cleared. An income is confirmed with it.
 */
export async function saveNumbers(event: RequestEvent) {
	const form = await event.request.formData();
	const currency = currencyField(form);
	const change: Partial<MoneyPlanSettingsInput> = {};
	for (const name of ['guess', 'monthlyIncome', 'monthlySpending'] as const) {
		if (!form.has(name)) continue;
		const value = amount(form.get(name));
		if (value === null && formValue(form, name) !== '') return invalid(PLAN_TEXT.numbersInvalid);
		change[name] = value;
	}
	if (!currency) return invalid(PLAN_TEXT.numbersInvalid);
	if (typeof change.monthlyIncome === 'number') change.confirmIncome = true;
	try {
		const plan = await saveSettings(event, currency, change);
		return { done: PLAN_TEXT.numbersSaved, plan };
	} catch (err) {
		const problem = planProblem(err, PLAN_TEXT.numbersFailed);
		if (problem.status === 409) return answer({ ...problem, problem: GOAL_TEXT.ownCurrency });
		return answer(orUnsure(problem, GOAL_TEXT.numbersUnsure));
	}
}

/** Records money that was put into a goal, or paid on top of a debt's smallest payment. */
export async function logMoney(event: RequestEvent, id: string) {
	const form = await event.request.formData();
	const value = positive(form.get('amount'));
	const occurredAt = form.get('occurredAt');
	const note = formValue(form, 'note').trim();
	if (value === null) return invalid(GOAL_TEXT.logAmount);
	if (!validISODate(occurredAt)) return invalid(GOAL_TEXT.date);
	const input: PlanningGoalContributionInput = { amount: value, occurredAt, ...(note && { note }) };
	let sent = false;
	try {
		const goal = await apiJSON<GoalPlan>(event, 'GET', goalPath(id));
		if (goal.baseCurrency !== formValue(form, 'currency')) return goalChanged();
		sent = true;
		await apiJSON(event, 'POST', `${goalPath(id)}/contributions`, input);
	} catch (err) {
		const problem = planProblem(err, PLAN_TEXT.logFailed);
		// Without an answer it may be logged, and a second try would count it twice.
		return answer(sent ? orUnsure(problem, GOAL_TEXT.logUnknown) : problem);
	}
	return { done: GOAL_TEXT.logged };
}

/** Works out an invested goal with another amount a month and another return. Saves nothing. */
export async function whatIf(event: RequestEvent, id: string) {
	const form = await event.request.formData();
	const monthlyContribution = amount(form.get('monthlyContribution'));
	if (monthlyContribution === null) return invalid(PLAN_TEXT.contributionInvalid);
	const annualReturn = parseBoundedFloat(form.get('expectedAnnualReturn'), -50, 50);
	if (annualReturn === null) return invalid(PLAN_TEXT.returnInvalid);
	const input: PlanningGoalWhatIfRequest = {
		monthlyContribution,
		expectedAnnualReturn: fraction(annualReturn)
	};
	try {
		const path = `${goalPath(id)}/what-if`;
		return { whatIf: await apiJSON<PlanningGoalWhatIfResponse>(event, 'POST', path, input) };
	} catch (err) {
		// The only one of the two that the server limits further.
		const tooFar = isAPIError(err) && err.status === 400;
		return refuse(err, tooFar ? PLAN_TEXT.returnTooFar : PLAN_TEXT.whatIfFailed);
	}
}

/** Prepares the draft of a suggestion, and comes back to the goal. */
export async function acceptSuggestion(event: RequestEvent, id: string) {
	const form = await event.request.formData();
	const suggestion = parseUUID(formValue(form, 'suggestionId'));
	if (!suggestion) return invalid(PLAN_TEXT.acceptFailed);
	try {
		await apiJSON(event, 'POST', `${goalPath(id)}/suggestions/${suggestion}/accept`, {});
	} catch (err) {
		if (isAPIError(err) && err.code === 'upgrade_required')
			return answer({ status: 403, problem: PLAN_TEXT.acceptPro });
		if (isAPIError(err) && (err.status === 404 || err.status === 409))
			return answer({ status: 409, problem: PLAN_TEXT.acceptGone, reload: true });
		// One that was accepted is not in the list any more.
		return refuseChange(err, PLAN_TEXT.acceptFailed, PLAN_TEXT.acceptUnknown);
	}
	redirect(303, `/goals/${id}?${new URLSearchParams({ notice: PLAN_TEXT.accepted }).toString()}`);
}

const checked = (form: FormData, name: string) => ['on', 'true'].includes(formValue(form, name));

export const planActions = {
	order: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const currency = currencyField(form);
		const fundingOrder = formValue(form, 'fundingOrder');
		if (!currency || (fundingOrder !== 'nearest_first' && fundingOrder !== 'side_by_side'))
			return invalid(PLAN_TEXT.orderInvalid);
		try {
			await saveSettings(event, currency, { fundingOrder });
		} catch (err) {
			return refuseChange(err, PLAN_TEXT.orderFailed);
		}
		return { done: PLAN_TEXT.orderSaved };
	},

	confirmIncome: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const currency = currencyField(form);
		const monthlyIncome = amount(form.get('monthlyIncome'));
		if (!currency || monthlyIncome === null) return invalid(PLAN_TEXT.incomeInvalid);
		try {
			await saveSettings(event, currency, { monthlyIncome, confirmIncome: true });
		} catch (err) {
			return refuseChange(err, PLAN_TEXT.incomeFailed);
		}
		return { done: PLAN_TEXT.incomeConfirmed };
	},

	// The goal first, then the monthly amount. An empty field was not touched.
	saveTry: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const currency = currencyField(form);
		const [extra, goalId, target, date] = [
			'extraPerMonth',
			'goalId',
			'targetAmount',
			'targetDate'
		].map((name) => formValue(form, name));
		const extraPerMonth = amount(extra);
		const id = parseUUID(goalId);
		const targetAmount = positive(target);
		const change: Partial<GoalPlanInput> = {};
		if (targetAmount !== null) change.targetAmount = targetAmount;
		if (validISODate(date)) change.targetDate = date;
		const changesGoal = target !== '' || date !== '';
		if (
			!currency ||
			(extra !== '' && extraPerMonth === null) ||
			(target !== '' && targetAmount === null) ||
			(date !== '' && !validISODate(date)) ||
			(changesGoal && !id) ||
			(!changesGoal && extra === '')
		)
			return invalid(PLAN_TEXT.tryInvalid);
		if (changesGoal && id) {
			try {
				const goal = await apiJSON<GoalPlan>(event, 'GET', goalPath(id));
				if (goal.baseCurrency !== formValue(form, 'startedIn')) return goalChanged();
				if (goal.kind === 'debt' && change.targetAmount !== undefined)
					return answer({ status: 422, problem: PLAN_TEXT.debtTarget });
				// A date the reader chose is for the server to judge.
				if (change.targetDate === undefined && datePassed(goal))
					return answer({ status: 422, problem: PLAN_TEXT.datePassed });
				await updateGoal(event, goal, change);
			} catch (err) {
				return refuseChange(err, PLAN_TEXT.tryGoalFailed);
			}
		}
		if (extraPerMonth !== null) {
			try {
				await saveSettings(event, currency, { extraPerMonth });
			} catch (err) {
				if (!changesGoal) return refuseChange(err, PLAN_TEXT.tryFailed);
				const problem = orUnsure(planProblem(err, PLAN_TEXT.tryFailed), PLAN_TEXT.tryHalfUnsure);
				return answer(
					problem.status === 401 || problem.status === 502
						? problem
						: { ...problem, problem: PLAN_TEXT.tryHalfSaved, reload: true }
				);
			}
		}
		return { done: PLAN_TEXT.trySaved };
	},

	status: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const id = parseUUID(formValue(form, 'goalId'));
		const status = formValue(form, 'status');
		if (!id || (status !== 'active' && status !== 'paused')) return invalid(PLAN_TEXT.goalInvalid);
		try {
			await apiJSON(event, 'PATCH', '/v1/financial-goals/bulk', { goalIds: [id], status });
		} catch (err) {
			return refuseChange(err, PLAN_TEXT.statusFailed, GOAL_TEXT.statusUnsure);
		}
		return { done: status === 'paused' ? PLAN_TEXT.parked : PLAN_TEXT.activated };
	},

	saveCost: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const rawID = formValue(form, 'id');
		const id = parseUUID(rawID);
		const name = formValue(form, 'name').trim();
		const value = positive(form.get('amount'));
		const currency = currencyField(form);
		const month = Number(formValue(form, 'month'));
		if (
			(rawID !== '' && !id) ||
			name === '' ||
			Array.from(name).length > MAX_NAME ||
			value === null ||
			!currency ||
			!Number.isInteger(month) ||
			month < 1 ||
			month > 12
		)
			return invalid(PLAN_TEXT.costInvalid);
		const cost: YearlyCostInput = { name, amount: value, currency, month };
		try {
			await apiJSON(
				event,
				id ? 'PUT' : 'POST',
				id ? `/v1/yearly-costs/${id}` : '/v1/yearly-costs',
				cost
			);
		} catch (err) {
			const problem = planProblem(err, PLAN_TEXT.costFailed);
			// Without an answer a new cost may be saved, and a second try would add it twice.
			return answer(orUnsure(problem, id ? GOAL_TEXT.changeUnsure : PLAN_TEXT.costUnknown));
		}
		return { done: PLAN_TEXT.costSaved };
	},

	deleteCost: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const id = parseUUID(formValue(form, 'id'));
		if (!id) return invalid(PLAN_TEXT.costMissing);
		try {
			await apiJSON(event, 'DELETE', `/v1/yearly-costs/${id}`);
		} catch (err) {
			// Removed elsewhere already is what was asked for.
			if (!(isAPIError(err) && err.status === 404))
				return refuseChange(err, PLAN_TEXT.costRemoveFailed);
		}
		return { done: PLAN_TEXT.costRemoved };
	},

	closeMonth: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const month = formValue(form, 'month');
		const value = amount(form.get('amount'));
		const currency = currencyField(form);
		if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || value === null || !currency)
			return invalid(PLAN_TEXT.closeInvalid);
		const input: MoneyPlanCloseMonthInput = {
			transfersDone: checked(form, 'transfersDone'),
			spendingNormal: checked(form, 'spendingNormal'),
			yearlyCostsKnown: checked(form, 'yearlyCostsKnown'),
			amount: value,
			currency
		};
		let closed: MoneyPlanClosedMonth;
		try {
			closed = await apiJSON<MoneyPlanClosedMonth>(
				event,
				'POST',
				`/v1/financial-goals/plan/months/${month}/close`,
				input
			);
		} catch (err) {
			const problem = planProblem(err, PLAN_TEXT.closeFailed);
			// Every 409 means reload, and its reason says what happened.
			if (problem.status === 409)
				return answer({ ...problem, problem: readableReason(err) ?? problem.problem });
			// Without an answer the month may be closed all the same.
			return answer(orUnsure(problem, PLAN_TEXT.closeUnknown));
		}
		// The month is closed: a list that fails must not say otherwise.
		const goals = await apiJSON<GoalPlan[]>(event, 'GET', '/v1/financial-goals').catch(() => []);
		const debts = (goals ?? []).flatMap((goal) =>
			goal.kind === 'debt' && goal.status === 'active' && typeof goal.debtBalance === 'number'
				? [{ id: goal.id, name: goal.name, balance: goal.debtBalance, currency: goal.baseCurrency }]
				: []
		);
		return { done: PLAN_TEXT.closed, closed, debts };
	},

	emailWorkbook: async (event: RequestEvent) => {
		try {
			await apiJSON(event, 'POST', '/v1/financial-goals/plan/workbook/email', undefined, {
				query: { lang: event.locals.locale }
			});
		} catch (err) {
			return answer(mailProblem(err));
		}
		return { done: PLAN_TEXT.mailed };
	},

	correctBalance: async (event: RequestEvent) => {
		const form = await event.request.formData();
		const id = parseUUID(formValue(form, 'goalId'));
		const balance = amount(form.get('balance'));
		const shown = amount(form.get('shown'));
		if (!id || balance === null || shown === null) return invalid(PLAN_TEXT.balanceInvalid);
		// The estimate sent back would count as a correction.
		if (Math.round(balance * 100) === Math.round(shown * 100))
			return { done: PLAN_TEXT.balanceSaved };
		try {
			const goal = await apiJSON<GoalPlan>(event, 'GET', goalPath(id));
			if (goal.kind !== 'debt') return invalid(PLAN_TEXT.balanceInvalid);
			if (datePassed(goal)) return answer({ status: 422, problem: PLAN_TEXT.datePassed });
			await updateGoal(event, goal, { debtBalance: balance });
		} catch (err) {
			return refuseChange(err, PLAN_TEXT.balanceFailed);
		}
		return { done: PLAN_TEXT.balanceSaved };
	}
} satisfies Actions;
