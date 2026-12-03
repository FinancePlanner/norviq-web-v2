import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'norviq.focus.dismissed';

function memoryStorage(): Storage {
	const m = new Map<string, string>();
	return {
		get length() {
			return m.size;
		},
		clear: () => m.clear(),
		getItem: (k) => m.get(k) ?? null,
		key: (i) => [...m.keys()][i] ?? null,
		removeItem: (k) => void m.delete(k),
		setItem: (k, v) => void m.set(k, String(v))
	};
}

describe('focus dismissals', () => {
	beforeEach(() => {
		// Fresh module per test so the in-memory fallback does not leak.
		vi.resetModules();
		vi.stubGlobal('localStorage', memoryStorage());
	});
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('reads back a dismissed key', async () => {
		const { dismissFocus, readDismissed } = await import('./focus-dismissals.js');
		dismissFocus('budget:2026-11:near');
		expect(readDismissed().has('budget:2026-11:near')).toBe(true);
	});

	it('keeps the newest 50 of 60 dismissals', async () => {
		const { dismissFocus, readDismissed } = await import('./focus-dismissals.js');
		for (let i = 0; i < 60; i++) dismissFocus(`k${i}`);
		const got = readDismissed();
		expect(got.size).toBe(50);
		expect(got.has('k9')).toBe(false);
		expect(got.has('k10')).toBe(true);
		expect(got.has('k59')).toBe(true);
		expect(JSON.parse(localStorage.getItem(KEY) ?? '[]')).toHaveLength(50);
	});

	it('survives a throwing localStorage', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('denied');
			},
			setItem: () => {
				throw new Error('denied');
			}
		});
		const { dismissFocus, readDismissed } = await import('./focus-dismissals.js');
		expect(() => dismissFocus('k')).not.toThrow();
		expect(readDismissed().has('k')).toBe(true);
	});

	it('keeps a dismissal when only setItem throws', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => JSON.stringify(['old']),
			setItem: () => {
				throw new Error('quota');
			}
		});
		const { dismissFocus, readDismissed } = await import('./focus-dismissals.js');
		dismissFocus('k');
		const got = readDismissed();
		expect(got.has('k')).toBe(true);
		expect(got.has('old')).toBe(true);
	});

	it('reads a corrupt stored value as empty', async () => {
		localStorage.setItem(KEY, '{');
		const { readDismissed } = await import('./focus-dismissals.js');
		expect(readDismissed().size).toBe(0);
	});
});
