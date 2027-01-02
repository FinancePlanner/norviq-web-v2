import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import '#lib/i18n/register-pt-PT.ts';
import { LANG_COOKIE, resolveRequestLanguage, translate, translator } from '#lib/i18n/index.ts';
import { Session } from '#lib/server/session.js';
import { config } from '#lib/server/env.js';
import { usesDisplayFace, withDisplayFacePreload } from '#lib/design/display-face.js';
import { apiJSON, isAPIError } from '#lib/server/api.js';
import { resume, postAuthRedirect } from '#lib/server/onboarding.js';
import { error, redirect } from '@sveltejs/kit';

type AuthResponse = {
	token: string;
	refreshToken: string;
	expiresIn: number;
	refreshExpiresIn: number;
	userId: string;
	username: string;
	email: string;
};

// Port of middleware.refreshTokenIfNeeded: refresh when the access token is
// within 60s of expiry.
//
// Refresh tokens are single-use, so of two overlapping requests one gets a 401
// while the other stores new tokens. A failed refresh therefore never writes the
// session cookie: this response may land last and undo the winner's.
//
// False when the access token has expired and the backend gave no verdict on the
// refresh token (unreachable, timed out, 5xx, 429): still signed in, but no token to use.
async function refreshIfNeeded(event: Parameters<Handle>[0]['event']): Promise<boolean> {
	const auth = event.locals.session.auth;
	if (!auth) return true;
	const now = Math.floor(Date.now() / 1000);
	if (!auth.tokenExpiresAt || now < auth.tokenExpiresAt - 60) return true;
	if (!auth.refreshToken) {
		event.locals.session.destroy();
		return true;
	}
	try {
		const resp = await apiJSON<AuthResponse>(
			event,
			'POST',
			'/v1/auth/refresh',
			{
				refreshToken: auth.refreshToken
			},
			{ auth: 'none', signal: AbortSignal.timeout(10_000) }
		);
		await event.locals.session.saveAuth(resp);
	} catch (err) {
		console.error('refresh session token', err);
		// Read the clock again: the refresh may have outlived the token.
		const expired = Date.now() / 1000 >= auth.tokenExpiresAt;
		if (expired && isAPIError(err) && err.unauthorized) {
			// Route guards send the reader to /login, as RequireAuth did.
			event.locals.session.signOutForRequest();
			return true;
		}
		event.locals.session.keepWithoutSaving();
		return !expired;
	}
	return true;
}

// Staging preview wall: the preview Worker is on a public workers.dev URL, so
// PREVIEW_BASIC_AUTH ("user:pass") keeps strangers out. Unset in production.
function previewAuthorized(header: string | null, expected: string): boolean {
	if (!expected) return true;
	if (!header?.startsWith('Basic ')) return false;
	try {
		return atob(header.slice(6)) === expected;
	} catch {
		return false;
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	const cfg = config();
	if (!previewAuthorized(event.request.headers.get('authorization'), cfg.previewBasicAuth)) {
		return new Response('Authentication required', {
			status: 401,
			headers: { 'WWW-Authenticate': 'Basic realm="Norviq staging", charset="UTF-8"' }
		});
	}
	const locale = resolveRequestLanguage(
		event.cookies.get(LANG_COOKIE),
		event.request.headers.get('accept-language')
	);
	event.locals.locale = locale;
	event.locals.t = translator(locale);
	event.locals.session = await Session.load(event.cookies, {
		secret: cfg.sessionSecret,
		secure: cfg.cookieSecure,
		idleMinutes: cfg.sessionIdleMinutes
	});
	const usable = await refreshIfNeeded(event);
	await event.locals.session.touch();

	// Route-group guards, mirroring the chi groups in norviq-web server.go:
	//   (guest)      RedirectIfAuthenticated
	//   (onboarding) RequireAuth
	//   (app)        RequireAuth + RequireOnboardingComplete
	// Done here rather than in layout loads so form actions and +server
	// endpoints inside a group are guarded too.
	const group = event.route.id ?? '';
	if (!usable) {
		// Pages that need the token cannot work: say so rather than ask to sign in.
		if (/^\/(\(app\)|\(onboarding\)|api\/)/.test(group))
			error(503, 'Norviq is unavailable right now. Try again shortly.');
		// The rest renders as signed out: public pages, sign-in (the token may be dead
		// after all) and /logout, which clears the cookie either way.
		event.locals.session.signOutForRequest();
	}
	const authed = event.locals.session.isAuthenticated;
	if (group.startsWith('/(app)') || group.startsWith('/(onboarding)')) {
		if (!authed) {
			// Back to a file would only save it, and the reader would stay on the sign-in page.
			const next =
				group === '/(app)/goals/workbook.xlsx' ? '/goals' : event.url.pathname + event.url.search;
			redirect(303, '/login?next=' + encodeURIComponent(next));
		}
		if (group.startsWith('/(app)')) {
			const path = await resume(event);
			if (path) redirect(303, path);
		}
	} else if (group.startsWith('/(guest)') && authed && event.request.method === 'GET') {
		redirect(303, await postAuthRedirect(event));
	}

	// Brygada 1918 (the display face) is preloaded only where it is above the fold.
	const displayFace = usesDisplayFace(event.route.id);
	const response = await resolve(event, {
		// locals.locale, not the request's: a page whose language comes from its
		// URL (/brief/{date}/{slot}?lang=pt-PT) sets it in its load.
		transformPageChunk: ({ html }) => {
			const page = html
				.replace('%lang%', event.locals.locale)
				.replace('%skip%', translate(event.locals.locale, 'Skip to content'));
			return displayFace ? withDisplayFacePreload(page) : page;
		}
	});
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	if (!response.headers.has('X-Frame-Options')) response.headers.set('X-Frame-Options', 'DENY');
	return response;
};

export const handleError: HandleServerError = (input) => {
	if (input.kind === 'unknown') console.error(input.event.url.pathname, input.error);
};
