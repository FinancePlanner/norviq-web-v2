// Per-device "not now" dismissals for Today's focus items. A dismissal is the
// item's key, which embeds the data it was about, so it ends when the data changes.

const STORAGE_KEY = 'norviq.focus.dismissed';
const MAX_KEPT = 50;

// Fallback for sessions where localStorage is unavailable or throws.
let memory: string[] = [];

function stored(): string[] {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (raw === null) return [];
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((k): k is string => typeof k === 'string');
	} catch {
		return [];
	}
}

// Storage plus the session fallback, so a dismissal survives a failed write.
function load(): string[] {
	const fromStorage = stored();
	return [...fromStorage, ...memory.filter((k) => !fromStorage.includes(k))];
}

export function readDismissed(): Set<string> {
	return new Set(load());
}

export function dismissFocus(key: string): void {
	const next = [...load().filter((k) => k !== key), key].slice(-MAX_KEPT);
	memory = next;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {
		// memory already holds it for this session
	}
}
