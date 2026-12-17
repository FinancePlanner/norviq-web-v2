import type { PageServerLoad } from './$types';
import { config } from '#lib/server/env.js';
import { mcpEndpoint } from '#lib/features/settings-admin/api-access/endpoint.server.js';

// GET /mcp: public guide to connecting an AI assistant over MCP.
export const load: PageServerLoad = ({ url }) => ({
	endpoint: mcpEndpoint(),
	publicBase: config().publicBaseURL,
	path: url.pathname
});
