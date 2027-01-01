import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { apiJSON } from '#lib/server/api.js';
import { aiConsentReturnPath, hasAIConsent } from '#lib/features/dashboard/ai-consent.server.js';
import { formValue } from '#lib/form-value.js';

// POST /assistant/conversations (handlers.AssistantCreateConversation): the
// "New conversation" / "New chat" forms and the suggestion chips (seed) post
// here natively. It is a page action rather than a +server.ts so the
// consent page renders inside the shell, as in Go.

// The address only takes posts; opened directly, it leads to the assistant.
export const load: PageServerLoad = (event) => {
	if (event.request.method === 'GET') redirect(303, '/assistant');
	return {};
};

export const actions: Actions = {
	default: async (event) => {
		if (!(await hasAIConsent(event))) {
			// RenderAIConsentRequired: a form post gets the full consent page.
			return { aiConsentRequired: true as const, next: aiConsentReturnPath(event) };
		}
		let id = '';
		try {
			const created = await apiJSON<{ id: string }>(
				event,
				'POST',
				'/v1/ai/assistant/conversations',
				{ title: 'New conversation' }
			);
			id = created?.id ?? '';
		} catch (err) {
			console.warn('assistant create conversation failed', err);
		}
		if (!id) redirect(303, '/assistant');
		let target = '/assistant?conversation=' + encodeURIComponent(id);
		const form = await event.request.formData().catch(() => new FormData());
		const seed = formValue(form, 'seed').trim();
		if (seed) target += '&seed=' + encodeURIComponent(seed);
		redirect(303, target);
	}
};
