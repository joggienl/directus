import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { REDACTED_TEXT } from '@directus/utils';
import express from 'express';
import { afterEach, expect, test, vi } from 'vitest';
import { resetEnv, setEnv } from '../test-utils/env.js';
import { createExpressLogger } from './index.js';

vi.mock('@directus/env', async () => {
	const { mockUseEnv } = await import('../test-utils/env.js');
	return mockUseEnv({ LOG_LEVEL: 'info', WEBSOCKETS_LOGS_ENABLED: false });
});

afterEach(() => {
	resetEnv();
	vi.restoreAllMocks();
});

test.each(['raw', 'pretty'])('Redacts HTTP logs in %s mode without changing the response', async (style) => {
	setEnv({ LOG_STYLE: style });

	const app = express();
	const authorization = 'Bearer fixture-authorization';
	const cookie = 'request-cookie=fixture-request-cookie';
	const setCookie = 'response-cookie=fixture-response-cookie';
	const accessToken = 'fixture-query-token';
	const route = '/test';
	const query = `access_token=${accessToken}&limit=1`;
	const redactedUrl = `${route}?access_token=${REDACTED_TEXT}&limit=1`;

	app.use(createExpressLogger());

	app.get(route, (req, res) => {
		req.log.info('Handling request');
		res.setHeader('Set-Cookie', setCookie).setHeader('X-Test', 'visible').sendStatus(200);
	});

	const server = app.listen(0, '127.0.0.1');

	try {
		await once(server, 'listening');

		const { port } = server.address() as AddressInfo;
		const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		const response = await fetch(`http://127.0.0.1:${port}${route}?${query}`, {
			headers: { authorization, cookie, 'x-test': 'visible' },
		});

		await response.text();

		expect(response.status).toBe(200);
		expect(response.headers.getSetCookie()).toEqual([setCookie]);
		expect(response.headers.get('x-test')).toBe('visible');

		const output = write.mock.calls.map(([chunk]) => String(chunk)).join('');

		expect(output).toContain('Handling request');
		expect(output).toContain(redactedUrl);
		expect(output).not.toContain(accessToken);
		expect(output).not.toContain(authorization);
		expect(output).not.toContain(cookie);
		expect(output).not.toContain(setCookie);

		if (style === 'raw') {
			const logs = output
				.trim()
				.split('\n')
				.map((line) => JSON.parse(line));

			const requestLog = logs.find(({ msg }) => msg === 'Handling request');

			const responseLog = logs.find(({ res }) => res);

			expect(requestLog).toMatchObject({
				req: {
					url: redactedUrl,
					headers: { authorization: REDACTED_TEXT, cookie: REDACTED_TEXT, 'x-test': 'visible' },
					query: { access_token: REDACTED_TEXT, limit: '1' },
				},
			});

			expect(responseLog).toMatchObject({
				res: { statusCode: 200, headers: { 'set-cookie': REDACTED_TEXT, 'x-test': 'visible' } },
			});
		} else {
			expect(output).toContain(`GET ${redactedUrl}`);
		}
	} finally {
		await new Promise<void>((resolve) => server.close(() => resolve()));
	}
});
