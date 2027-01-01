import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const src = readFileSync(new URL('./LandingPage.svelte', import.meta.url), 'utf8');
const ibkr = src.slice(src.indexOf('id="ibkr"'), src.indexOf('id="eu-tax"')).replace(/\s+/g, ' ');

test('the IBKR section describes screenshot import, not the retired token flow', () => {
	expect(ibkr).not.toContain('reportingintegration');
	expect(ibkr).not.toContain('query ID');
	expect(ibkr).not.toContain('Settings → Integrations');
	expect(ibkr).toContain('Statement import with full trade history is coming next.');
	expect(ibkr).toContain('choose Import from broker, then IBKR, then Screenshots.');
});

test('the Pro plan does not sell the retired broker sync', () => {
	expect(src).not.toContain('Broker sync');
});

// The readings come from news headlines, once a day.
test('sentiment is not sold as live or social', () => {
	expect(src).not.toMatch(/live (social|ticker) sentiment/i);
	expect(src).toContain('News sentiment on the tickers you track');
});
