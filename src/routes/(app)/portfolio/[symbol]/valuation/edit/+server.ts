import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Feature, isPro } from '#lib/billing.js';
import { requireFeature } from '#lib/server/guards.js';
import { loadBillingContext } from '#lib/server/app-context.js';
import { loadValuationForm, saveValuation } from '#lib/features/stock/fragments.server.js';
import type { ValuationResult } from '#lib/features/stock/detail.js';

// GET /portfolio/{symbol}/valuation/edit — StockValuationForm
// (r.With(requireValuationCases), then its own isPro check).
export const GET: RequestHandler = async (event) => {
	await requireFeature(event, Feature.ValuationCases, 'Valuation cases');
	if (!isPro(await loadBillingContext(event)))
		return new Response('Pro subscription required', { status: 402 });
	if (event.params.symbol.trim() === '')
		return new Response('Valuation unavailable', { status: 400 });
	const vm = await loadValuationForm(event, event.params.symbol);
	const result: ValuationResult = vm
		? { panel: 'form', vm }
		: {
				panel: 'error',
				message: 'Your stored valuation could not be read. Try again in a moment.'
			};
	return Response.json(result);
};

// POST — StockValuationSave, with the same checks; not at /portfolio/{symbol}/valuation,
// where the tab is. A fetch from the dialog gets JSON (the htmx swap / HX-Redirect);
// a plain form post gets the 303 Go sent without HX-Request.
export const POST: RequestHandler = async (event) => {
	await requireFeature(event, Feature.ValuationCases, 'Valuation cases');
	if (!isPro(await loadBillingContext(event)))
		return new Response('Pro subscription required', { status: 402 });
	let form: FormData;
	try {
		form = await event.request.formData();
	} catch {
		return new Response('Invalid form', { status: 400 });
	}
	if (event.params.symbol.trim() === '')
		return new Response('Valuation unavailable', { status: 400 });
	const result = await saveValuation(event, event.params.symbol, form);
	const wantsJSON = (event.request.headers.get('accept') ?? '').includes('application/json');
	if (!wantsJSON && 'redirect' in result) redirect(303, result.redirect);
	return Response.json(result);
};
