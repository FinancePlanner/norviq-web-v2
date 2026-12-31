// Sending a form that shows the answer beside itself, and not at the top of the page.
import type { SubmitFunction } from '$app/forms';
import { submitPlan } from './plan-form.js';

/** What an action returned. */
export type Answer = Record<string, unknown>;

interface Steps {
	/** It worked. The page has not loaded the new plan yet. */
	answered?: (answer: Answer) => void;
	/** It worked, and the page shows it. The place to move the focus: SvelteKit just took it away. */
	settled?: (answer: Answer) => void;
	/** It did not work, and the page shows the plan again if the answer asked for that. */
	refused?: () => void;
}

export interface Sender {
	readonly busy: boolean;
	/** The English sentence of the last refusal, or ''. */
	readonly problem: string;
	clear(): void;
	submit(steps?: Steps): SubmitFunction;
}

/**
 * `onanswer` tells the page which answer is shown here. `lost` is the sentence for when no answer
 * came back.
 */
export function createSender(
	onanswer: (answer: object) => void,
	lost = 'Something went wrong. Load the page again to see what was saved.'
): Sender {
	let busy = $state(false);
	let problem = $state('');

	const submit =
		(steps: Steps = {}): SubmitFunction =>
		async (input) => {
			if (busy) return input.cancel();
			busy = true;
			problem = '';
			const after = await submitPlan(input);
			return async (options) => {
				const { result } = options;
				try {
					if ((result.type === 'success' || result.type === 'failure') && result.data)
						onanswer(result.data);
					if (result.type === 'success') steps.answered?.(result.data ?? {});
					if (result.type === 'failure') problem = String(result.data?.problem ?? '');
					// SvelteKit would show its error page, and what was typed would be gone.
					if (result.type === 'error') problem = lost;
					await after?.({
						...options,
						update: async (how) => {
							if (result.type !== 'error')
								await options.update({ ...how, reset: false, navigate: false });
						}
					});
				} finally {
					busy = false;
				}
				if (result.type === 'success') steps.settled?.(result.data ?? {});
				if (result.type === 'failure') steps.refused?.();
			};
		};

	return {
		get busy() {
			return busy;
		},
		get problem() {
			return problem;
		},
		clear() {
			problem = '';
		},
		submit
	};
}
