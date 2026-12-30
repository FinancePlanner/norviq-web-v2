import type { RequestHandler } from './$types';
import { cadenceShareImage } from '#lib/features/cadence/share/image.server.js';

// GET /cadence/share/stocks/{symbol}.png?shape=&lang=: one stock's reading.
export const GET: RequestHandler = (event) =>
	cadenceShareImage(event, `/v1/cadence/share/stocks/${encodeURIComponent(event.params.symbol)}`);
