import { config } from '#lib/server/env.js';
import { DEFAULT_MCP_ENDPOINT } from './connect.js';

/** The MCP address clients connect to: MCP_PUBLIC_URL + /mcp, else production's. */
export function mcpEndpoint(): string {
	const url = config().mcpPublicURL;
	return url ? url.replace(/\/+$/, '') + '/mcp' : DEFAULT_MCP_ENDPOINT;
}
