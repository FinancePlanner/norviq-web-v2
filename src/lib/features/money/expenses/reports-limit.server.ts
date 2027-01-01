import { isAPIError } from '#lib/server/api.js';
import { addMonths, monthLabel } from './month.js';

/**
 * Whether a read of reports was refused because the plan's reports of this month are
 * used up. The same code without a limit, or for another feature, is a part of a plan
 * the person does not have.
 */
export function reportsUsedUp(err: unknown): boolean {
	if (!isAPIError(err) || err.status !== 403) return false;
	const body = err.body as { code?: string; feature?: string; limit?: number } | null;
	return (
		body?.code === 'upgrade_required' && body.feature === 'report_generations' && body.limit != null
	);
}

/** The month they start again: the next one in UTC, which is how the backend counts them. */
export function reportsBack(now = new Date()): string {
	return monthLabel(addMonths({ year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }, 1));
}
