import type { SubmitFunction } from '$app/forms';
import { withSpinner } from '#lib/components/norviq/form-loading.js';

/** withSpinner() stops the pointer while a form is on its way. This stops the keyboard too. */
export function sendOnce(
	after?: Exclude<Awaited<ReturnType<SubmitFunction>>, void>
): SubmitFunction {
	const send = withSpinner(after && (() => after));
	return (input) =>
		input.formElement.classList.contains('htmx-request') ? input.cancel() : send(input);
}
