import type { RequestHandler } from './$types';
import { serveComparisonImage } from '#lib/features/public/comparison/comparison.server.js';

export const GET: RequestHandler = (event) => serveComparisonImage(event, 'preview');
