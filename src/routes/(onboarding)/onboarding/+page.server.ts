import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { onboardingPath } from '#lib/features/auth-onboarding/onboarding/onboarding.server.js';

// GET /onboarding has no page: it sends each reader to where they are.
export const load: PageServerLoad = async (event) => redirect(303, await onboardingPath(event));
