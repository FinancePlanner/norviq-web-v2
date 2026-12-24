import type { RequestHandler } from '@sveltejs/kit';
import { assetLinksResponse } from '#lib/features/public/seo/seo.server.js';
import { config } from '#lib/server/env.js';

// GET /.well-known/assetlinks.json — Android App Links verification.
export const GET: RequestHandler = () => assetLinksResponse(config().androidCertSHA256);
