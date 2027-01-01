// Small helpers of the goals that no plan is needed for.
import { formatFloat } from '#lib/format.js';
import type { PlanningGoalOverview, PlanningGoalTrajectoryPoint } from './types.js';

export function percent(value: number): string {
	return `${formatFloat(value * 100, 0)}%`;
}

/** The points of a line in a chart of 1000 by 280, for values from 0 to `maximum`. */
export function linePoints(values: number[], maximum: number): string {
	const span = Math.max(1, values.length - 1);
	return values
		.map((value, i) => {
			const y = 270 - (Math.max(0, value) / maximum) * 260;
			return `${formatFloat((i / span) * 1000, 1)},${formatFloat(y, 1)}`;
		})
		.join(' ');
}

/** At most 25 of the points, the first and the last one among them. */
export function sampled(all: PlanningGoalTrajectoryPoint[]): PlanningGoalTrajectoryPoint[] {
	if (all.length <= 24) return all;
	const step = Math.ceil(all.length / 24);
	const result: PlanningGoalTrajectoryPoint[] = [];
	for (let index = 0; index < all.length; index += step) result.push(all[index]);
	if (result[result.length - 1].date !== all[all.length - 1].date) result.push(all[all.length - 1]);
	return result;
}

/** The free-tier limit check used by the "New goal" button and the notice. */
export function atGoalLimit(value: PlanningGoalOverview): boolean {
	return (
		!value.isPro &&
		value.activeGoalLimit !== null &&
		value.activeGoalLimit !== undefined &&
		value.activeGoalCount >= value.activeGoalLimit
	);
}
