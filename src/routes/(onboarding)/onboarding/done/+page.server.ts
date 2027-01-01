import type { PageServerLoad } from './$types';
import { resultVM } from '#lib/features/auth-onboarding/onboarding/result.server.js';

// Open to everyone signed in, so it finishes nothing: that is for the buttons and the steps before.
export const load: PageServerLoad = (event) => resultVM(event);
