import { describe, expect, test } from 'vitest';
import {
	API_ACCESS_SCOPES,
	ASSISTANT_EXAMPLES,
	DEFAULT_MCP_ENDPOINT,
	MUSE_SAFETY_LINE,
	buildConnectPanel,
	museMessage
} from './connect.js';

const realishToken = 'nvq_pat_abcdefghijklmnopqrstuvwxyz012345';

describe('museMessage', () => {
	const message = museMessage(DEFAULT_MCP_ENDPOINT);

	test('names Norviq and the server address, and sends the key to the secure prompt', () => {
		expect(message).toContain('named Norviq');
		expect(message).toContain('https://mcp.norviq.org/mcp');
		expect(message).toContain('streamable HTTP');
		expect(message).toContain('"Authorization: Bearer <key>"');
		expect(message).toContain('secure credential prompt');
	});

	test('never holds a token or the token prefix', () => {
		expect(message).not.toContain('nvq_pat_');
	});

	test('is the LuminaVault wording with only the name and address changed', () => {
		expect(museMessage('https://example.test/mcp')).toBe(
			'Create a custom connector named Norviq. It is a remote MCP server using streamable HTTP at https://example.test/mcp. ' +
				'It needs the header "Authorization: Bearer <key>". ' +
				'Ask me for the key through your secure credential prompt, not in this chat. ' +
				'Then list its tools to check that it works.'
		);
	});
});

test('the safety line points at the secure credential prompt', () => {
	expect(MUSE_SAFETY_LINE).toBe(
		"Paste your key only into your assistant's secure credential prompt, never into a chat."
	);
});

describe('buildConnectPanel Muse tab', () => {
	// The token exists on the render right after creation; the Muse tab must not carry it.
	const panel = buildConnectPanel(DEFAULT_MCP_ENDPOINT, realishToken, 'muse', 'tok-1', 0);
	const muse = panel.clients.find((c) => c.id === 'muse');

	test('is a tab labelled Muse, active when chosen at creation', () => {
		expect(muse?.label).toBe('Muse');
		expect(panel.activeClient).toBe('muse');
		expect(muse?.isActive).toBe(true);
		expect(muse?.museMessage).toBe(museMessage(DEFAULT_MCP_ENDPOINT));
	});

	test('never inlines the new token, even right after creation', () => {
		for (const value of Object.values(muse ?? {})) {
			if (typeof value !== 'string') continue;
			expect(value).not.toContain(realishToken);
			expect(value).not.toContain('nvq_pat_');
		}
	});

	test('only the Muse tab carries the Muse message', () => {
		const others = panel.clients.filter((c) => c.id !== 'muse');
		expect(others.every((c) => c.museMessage === '')).toBe(true);
	});

	test('Claude Code stays the default tab', () => {
		expect(buildConnectPanel(DEFAULT_MCP_ENDPOINT, '', '', '', 0).activeClient).toBe('claude-code');
	});
});

describe('ASSISTANT_EXAMPLES', () => {
	const defaultScopes = API_ACCESS_SCOPES.filter((s) => s.checked).map((s) => s.value);

	test('offers two or three questions', () => {
		expect(ASSISTANT_EXAMPLES.length).toBeGreaterThanOrEqual(2);
		expect(ASSISTANT_EXAMPLES.length).toBeLessThanOrEqual(3);
	});

	test.each(ASSISTANT_EXAMPLES)(
		'"$question" works on a token with the default ticks',
		(example) => {
			expect(defaultScopes).toContain(example.scope);
		}
	);

	test('avoids budget and goal tools, which check the wrong scopes', () => {
		for (const example of ASSISTANT_EXAMPLES) {
			expect(example.tool).not.toMatch(/budget|goal/);
		}
	});
});
