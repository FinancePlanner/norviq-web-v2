// A month's spending means the same on every page: of an expense or a plan item that
// is shared, the person's own share counts.

/** What a report says of a month or a year. Not every answer knows the person's share. */
interface Amounts {
	planned: number;
	actual: number;
	pillarPlans?: Record<string, number>;
	pillarActuals?: Record<string, number>;
	myPlanned?: number | null;
	myActual?: number | null;
	myPillarPlans?: Record<string, number>;
	myPillarActuals?: Record<string, number>;
}

const knowsShare = (row: Amounts) =>
	row.myPlanned != null &&
	row.myActual != null &&
	(!row.pillarPlans || !!row.myPillarPlans) &&
	(!row.pillarActuals || !!row.myPillarActuals);

/**
 * The rows with the person's share as what was planned and spent. When one of them
 * does not know it they all stay in full: what is compared counts the same way.
 */
export function ownShare<A extends Amounts, B extends Amounts = A>(
	rows: A[],
	more: B[] = []
): [A[], B[]] {
	if (!rows.every(knowsShare) || !more.every(knowsShare)) return [rows, more];
	const own = <R extends Amounts>(row: R): R => ({
		...row,
		planned: row.myPlanned,
		actual: row.myActual,
		pillarPlans: row.myPillarPlans,
		pillarActuals: row.myPillarActuals
	});
	return [rows.map(own), more.map(own)];
}

/** The months of a reports answer, and the latest of them, counted the same way. */
export function ownMonths<R extends Amounts>(reports: {
	monthlySummaries?: R[] | null;
	latestMonthSummary?: R | null;
}): { months: R[]; latest: R | undefined } {
	const latest = reports.latestMonthSummary;
	const [months, [last]] = ownShare(reports.monthlySummaries ?? [], latest ? [latest] : []);
	return { months, latest: last };
}
