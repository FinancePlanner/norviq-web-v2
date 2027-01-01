import type { SubmitFunction } from '$app/forms';
import { withSpinner } from '#lib/components/norviq/form-loading.js';

/** use:enhance for a form of the plan: a refusal can also ask for the new figures. */
export const submitPlan: SubmitFunction = withSpinner(() => async ({ result, update }) => {
	const reload = result.type === 'failure' && result.data?.reload === true;
	await update({ refreshAll: result.type === 'success' || reload });
});
