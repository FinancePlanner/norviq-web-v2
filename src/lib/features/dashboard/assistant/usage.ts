import type { UsageViewModel } from './types.js';

/** The month's usage again, after a turn. Null on a failure: keep what is shown. */
export async function fetchUsage(request: typeof fetch): Promise<UsageViewModel | null> {
	try {
		const res = await request('/assistant/usage', { headers: { Accept: 'application/json' } });
		return res.ok ? await res.json<UsageViewModel>() : null;
	} catch {
		return null;
	}
}
