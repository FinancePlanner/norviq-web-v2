import { describe, expect, it, vi } from 'vitest';
import { assetLinks, assetLinksResponse, parseFingerprints } from './seo.server.js';
import { GET } from '../../../../routes/.well-known/assetlinks.json/+server.js';

const A = 'AA:'.repeat(31) + 'AA';
const B = 'BB:'.repeat(31) + 'BB';

vi.mock('$app/env/private', async (importOriginal) => ({
	...(await importOriginal<object>()),
	ANDROID_RELEASE_CERT_SHA256: `${'aa:'.repeat(31)}aa, nope`,
	ANDROID_BETA_CERT_SHA256: '',
	ANDROID_DEBUG_CERT_SHA256: 'BB:'.repeat(31) + 'BB'
}));

const statement = (packageName: string, fingerprints: string[]) => ({
	relation: ['delegate_permission/common.handle_all_urls'],
	target: {
		namespace: 'android_app',
		package_name: packageName,
		sha256_cert_fingerprints: fingerprints
	}
});

describe('assetlinks.json', () => {
	it('keeps well-formed fingerprints, upper-cased, and drops the rest', () => {
		expect(parseFingerprints(` ${A} , ${B.toLowerCase()} ,nope`)).toEqual([A, B]);
		expect(parseFingerprints('')).toEqual([]);
		expect(parseFingerprints(`${A}:AA`)).toEqual([]);
	});

	it('lists one statement per package that has fingerprints', () => {
		expect(assetLinks({ release: [A, B], beta: [B], debug: [] })).toEqual([
			statement('org.norviq.app', [A, B]),
			statement('org.norviq.app.beta', [B])
		]);
		expect(assetLinks({ release: [], beta: [], debug: [A] })).toEqual([
			statement('org.norviq.app.debug', [A])
		]);
	});

	it('answers 200 JSON, cacheable for an hour', async () => {
		const res = assetLinksResponse({ release: [A], beta: [], debug: [] });
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('application/json');
		expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
		expect(await res.json()).toEqual([statement('org.norviq.app', [A])]);
	});

	it('is a valid empty list until fingerprints are filled in', async () => {
		const res = assetLinksResponse({ release: [], beta: [], debug: [] });
		expect(await res.text()).toBe('[]');
	});

	it('serves the Worker vars on the route, without a redirect', async () => {
		const res = await GET({} as Parameters<typeof GET>[0]);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual([
			statement('org.norviq.app', [A]),
			statement('org.norviq.app.debug', [B])
		]);
	});
});
