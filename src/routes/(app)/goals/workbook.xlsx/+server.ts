import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { signInAgain, WORKBOOK_TYPE } from '#lib/features/dashboard/goals/plan.server.js';
import { apiFetch } from '#lib/server/api.js';

// GET /goals/workbook.xlsx: the plan as a spreadsheet, in the language of the page. When there is
// no file, the goals page says so.
export const GET: RequestHandler = async (event) => {
	const file = await apiFetch(event, 'GET', '/v1/financial-goals/plan/workbook', null, {
		query: { lang: event.locals.locale },
		headers: { accept: WORKBOOK_TYPE }
	}).catch(() => null);
	// Not back to this address: the reader would stay on the sign-in page.
	if (file?.status === 401) signInAgain(event, '/goals');
	if (file?.status !== 200 || !file.headers.get('Content-Type')?.startsWith(WORKBOOK_TYPE)) {
		await file?.body?.cancel();
		redirect(303, '/goals?problem=download');
	}
	return new Response(file.body, {
		headers: {
			'Content-Type': WORKBOOK_TYPE,
			'Content-Disposition':
				file.headers.get('Content-Disposition') ?? 'attachment; filename="norviq-goals.xlsx"',
			'Cache-Control': 'private, no-store'
		}
	});
};
