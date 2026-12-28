import type { Actions, PageServerLoad } from './$types';
import { expenseDeleteTarget } from '#lib/features/money/expenses/forms.server.js';
import {
	loadEditExpenseFormVM,
	submitEditExpense
} from '#lib/features/money/expenses/edit.server.js';

// /expenses/{id}/edit?on=<its day>&month=&pillar=: month and pillar say which
// page to go back to, as for DELETE /expenses/{id}.
export const load: PageServerLoad = async (event) => ({
	vm: await loadEditExpenseFormVM(event),
	backURL: expenseDeleteTarget(event.url)
});

export const actions: Actions = { default: submitEditExpense };
