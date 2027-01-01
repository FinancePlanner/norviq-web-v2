import { afterEach, expect, it, vi } from 'vitest';
import { openTranscript, panels } from './panels.svelte.js';

afterEach(() => vi.restoreAllMocks());

it('shows the transcript that was asked for last', async () => {
	const answers: Record<string, (res: Response) => void> = {};
	vi.spyOn(window, 'fetch').mockImplementation(
		(url) =>
			new Promise((resolve) => {
				answers[(url as string).split('date=')[1]] = resolve;
			})
	);
	const transcript = (date: string) =>
		Response.json({ symbol: 'NVDA', date, quarter: '', content: date, error: '' });
	const older = openTranscript('NVDA', '2026-05-28');
	const newer = openTranscript('NVDA', '2026-08-27');
	answers['2026-08-27'](transcript('2026-08-27'));
	await newer;
	answers['2026-05-28'](transcript('2026-05-28'));
	await older;
	expect(panels.transcript?.date).toBe('2026-08-27');

	// Nothing of the last one stands there while the next is on its way.
	void openTranscript('NVDA', '2026-11-19');
	expect(panels.transcript).toBeNull();
});
