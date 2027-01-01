import type { Actions, PageServerLoad } from './$types';
import {
	deletePlanItem,
	expenseDeleteTarget,
	loadPlanItemFormVM,
	submitPlanItem
} from '#lib/features/money/expenses/forms.server.js';

// GET /expenses/plan-item/{id} (edit form fragment), PUT → ?/update,
// DELETE → ?/delete (Go: hx-put / hx-delete).
export const load: PageServerLoad = async (event) => ({
	vm: await loadPlanItemFormVM(event, event.url.searchParams.get('month'), event.params.id),
	backURL: expenseDeleteTarget(event.url)
});

export const actions: Actions = {
	update: (event) => submitPlanItem(event, event.params.id.trim()),
	delete: (event) => deletePlanItem(event, event.params.id.trim())
};
