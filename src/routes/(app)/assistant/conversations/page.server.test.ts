import { describe, expect, it } from 'vitest';
import { load } from './+page.server';

const run = async (method: string) => {
	try {
		return await load({ request: new Request('http://test.local', { method }) } as never);
	} catch (thrown) {
		return thrown;
	}
};

describe('/assistant/conversations', () => {
	it('leads to the assistant when it is opened directly', async () => {
		expect(await run('GET')).toMatchObject({ status: 303, location: '/assistant' });
	});

	it('still renders after a post', async () => {
		expect(await run('POST')).toEqual({});
	});
});
